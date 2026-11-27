import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const PROJECT_ID = firebaseConfig.projectId;
const PRIMARY_OWNER_EMAIL = (process.env.ADMIN_EMAIL || 'mallasaivardan@gmail.com').toLowerCase();
const MAX_PROOF_SIZE_MB = Math.min(Math.max(Number(process.env.MAX_PROOF_SIZE_MB || 5), 1), 15);
const MAX_PROOF_BYTES = MAX_PROOF_SIZE_MB * 1024 * 1024;

// Store private payment proofs outside public/ so static servers can never expose them
const PRIVATE_PROOFS_DIR = path.resolve(
  process.cwd(),
  process.env.PAYMENT_PROOFS_DIR || '.private/payment-proofs',
);
const PROOF_INDEX_FILE = path.resolve(PRIVATE_PROOFS_DIR, '_index.json');

fs.mkdirSync(PRIVATE_PROOFS_DIR, { recursive: true });

interface ProofMeta {
  proofId: string;
  filename: string;
  mimeType: 'image/jpeg' | 'image/png';
  originalName: string;
  sizeBytes: number;
  uploadTokenHash: string;
  createdAt: string;
}

function loadProofIndex(): Record<string, ProofMeta> {
  try {
    if (!fs.existsSync(PROOF_INDEX_FILE)) return {};
    const raw = fs.readFileSync(PROOF_INDEX_FILE, 'utf8');
    return JSON.parse(raw) as Record<string, ProofMeta>;
  } catch {
    return {};
  }
}

function saveProofIndex(index: Record<string, ProofMeta>) {
  fs.writeFileSync(PROOF_INDEX_FILE, JSON.stringify(index, null, 2), 'utf8');
}

function detectImageMagicBytes(buf: Buffer): { ext: string; mimeType: 'image/jpeg' | 'image/png' } | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mimeType: 'image/png' };
  }
  return null;
}

// Simple fixed-window in-memory rate limiter
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = hits.get(ip);
    if (!record || now > record.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (record.count >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
    }
    record.count += 1;
    next();
  };
}

// Cryptographic Firebase ID token verifier (requires zero IAM credentials)
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

async function verifyAdminBearer(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    const verified = payload.email_verified === true;
    if (!verified || email !== PRIMARY_OWNER_EMAIL) {
      return res.status(403).json({ error: 'Administrator authorization required.' });
    }
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PROOF_BYTES,
    files: 1,
  },
});

const OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: 'AUREMIST Perfumery API',
    version: '1.0.0',
    description:
      'REST API for private payment proof storage, admin retrieval, health verification, and SEO crawl documents for AUREMIST Perfumery (VIRELEO).',
  },
  paths: {
    '/api/v1/health': {
      get: { summary: 'Service health check', responses: { '200': { description: 'Healthy' } } },
    },
    '/api/v1/payment-proofs': {
      post: {
        summary: 'Upload private Easypaisa/JazzCash payment screenshot (JPG/PNG)',
        responses: {
          '201': { description: 'Payment proof stored privately' },
          '400': { description: 'Invalid file type or size' },
        },
      },
    },
    '/api/v1/payment-proofs/{proofId}': {
      delete: {
        summary: 'Clean up orphaned payment proof when order submission fails',
        responses: { '200': { description: 'Deleted' }, '403': { description: 'Invalid upload token' } },
      },
    },
    '/api/v1/admin/payment-proofs/{proofId}': {
      get: {
        summary: 'Retrieve private payment proof image (Admin Bearer token required)',
        responses: {
          '200': { description: 'Binary image stream' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden' },
        },
      },
    },
  },
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  const uploadLimiter = createRateLimiter(20, 10 * 60 * 1000);
  const adminLimiter = createRateLimiter(120, 5 * 60 * 1000);

  // Health & OpenAPI
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'auremist-perfumery',
      maxProofSizeMb: MAX_PROOF_SIZE_MB,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/openapi.json', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });

  // Upload private Easypaisa/JazzCash payment proof (validates real magic bytes)
  app.post('/api/v1/payment-proofs', uploadLimiter, (req, res) => {
    upload.single('proof')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            error: `Payment screenshot exceeds the ${MAX_PROOF_SIZE_MB} MB maximum file size.`,
          });
        }
        return res.status(400).json({ error: 'Upload failed. Please attach a valid JPG or PNG image.' });
      }
      if (err) {
        return res.status(400).json({ error: 'Could not process uploaded file.' });
      }

      const file = req.file;
      if (!file || !file.buffer) {
        return res.status(400).json({ error: 'Payment screenshot file is required.' });
      }

      const detected = detectImageMagicBytes(file.buffer);
      if (!detected) {
        return res.status(400).json({
          error: 'Invalid file format. Only authentic JPG, JPEG, or PNG images are accepted.',
        });
      }

      const proofId = `prf_${crypto.randomBytes(16).toString('hex')}`;
      const uploadToken = crypto.randomBytes(24).toString('hex');
      const uploadTokenHash = crypto.createHash('sha256').update(uploadToken).digest('hex');
      const safeFilename = `${proofId}${detected.ext}`;
      const targetPath = path.resolve(PRIVATE_PROOFS_DIR, safeFilename);

      // Path confinement check
      if (!targetPath.startsWith(PRIVATE_PROOFS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload destination.' });
      }

      fs.writeFileSync(targetPath, file.buffer, { mode: 0o600 });

      const cleanOriginal = path.basename(file.originalname || 'payment-proof').slice(0, 120);
      const index = loadProofIndex();
      index[proofId] = {
        proofId,
        filename: safeFilename,
        mimeType: detected.mimeType,
        originalName: cleanOriginal,
        sizeBytes: file.size,
        uploadTokenHash,
        createdAt: new Date().toISOString(),
      };
      saveProofIndex(index);

      return res.status(201).json({
        proofId,
        uploadToken,
        originalName: cleanOriginal,
        mimeType: detected.mimeType,
        sizeBytes: file.size,
      });
    });
  });

  // Orphaned upload cleanup (requires matching uploadToken returned to the uploader)
  app.delete('/api/v1/payment-proofs/:proofId', uploadLimiter, (req, res) => {
    const proofId = String(req.params.proofId || '');
    if (!/^prf_[a-f0-9]{32}$/.test(proofId)) {
      return res.status(400).json({ error: 'Invalid payment proof identifier.' });
    }
    const token = String(req.headers['x-upload-token'] || '');
    const index = loadProofIndex();
    const meta = index[proofId];
    if (!meta) {
      return res.status(404).json({ error: 'Payment proof not found.' });
    }
    const candidateHash = crypto.createHash('sha256').update(token).digest('hex');
    if (
      candidateHash.length !== meta.uploadTokenHash.length ||
      !crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(meta.uploadTokenHash))
    ) {
      return res.status(403).json({ error: 'Invalid cleanup authorization token.' });
    }

    const filePath = path.resolve(PRIVATE_PROOFS_DIR, meta.filename);
    if (filePath.startsWith(PRIVATE_PROOFS_DIR + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    delete index[proofId];
    saveProofIndex(index);
    return res.json({ deleted: true });
  });

  // Protected admin-only payment proof retrieval
  app.get('/api/v1/admin/payment-proofs/:proofId', adminLimiter, verifyAdminBearer, (req, res) => {
    const proofId = String(req.params.proofId || '');
    if (!/^prf_[a-f0-9]{32}$/.test(proofId)) {
      return res.status(400).json({ error: 'Invalid payment proof identifier.' });
    }
    const index = loadProofIndex();
    const meta = index[proofId];
    if (!meta) {
      return res.status(404).json({ error: 'Payment proof file not found.' });
    }
    const filePath = path.resolve(PRIVATE_PROOFS_DIR, meta.filename);
    if (!filePath.startsWith(PRIVATE_PROOFS_DIR + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Payment proof file missing from storage.' });
    }
    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Content-Disposition', `inline; filename="${meta.proofId}${path.extname(meta.filename)}"`);
    fs.createReadStream(filePath).pipe(res);
  });

  // SEO robots.txt & sitemap.xml (never exposing private admin or customer order routes)
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /order-confirmation',
        'Disallow: /track-order',
        'Disallow: /api/',
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const publicPaths = [
      '/',
      '/shop',
      '/collections/oud',
      '/collections/floral',
      '/collections/woody',
      '/collections/fresh',
      '/collections/men',
      '/collections/women',
      '/collections/unisex',
      '/collections/best-sellers',
      '/collections/gifts',
      '/about',
      '/contact',
      '/faq',
      '/shipping-delivery',
      '/returns-refunds',
      '/privacy-policy',
      '/terms-and-conditions',
    ];
    const urls = publicPaths
      .map((p) => `<url><loc>${origin.replace(/\/$/, '')}${p}</loc></url>`)
      .join('');
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  });

  // Mount Vite middleware in development or serve built dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AUREMIST Perfumery server listening on http://localhost:${PORT} (0.0.0.0:${PORT})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AUREMIST server:', err);
  process.exit(1);
});
