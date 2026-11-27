# AUREMIST Perfumery — VIRELEO Full-Stack E-Commerce Platform

Luxury perfume retail storefront and operations console tailored for Pakistan (PKR), supporting Cash on Delivery, Easypaisa, and JazzCash with private payment screenshot verification.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Router, Recharts, Lucide Icons.
- **Backend (`server.ts`)**: Express server serving private payment proof uploads (`POST /api/v1/payment-proofs` with magic-byte JPG/PNG verification and size limits), authenticated admin-only proof retrieval (`GET /api/v1/admin/payment-proofs/:proofId` verified via Firebase JWKS JWT verification), orphan upload cleanup (`DELETE /api/v1/payment-proofs/:proofId`), OpenAPI 3.0.3 spec (`/api/v1/openapi.json`), `robots.txt`, and `sitemap.xml`.
- **Database & Auth**: Firebase Firestore (with hardened `firestore.rules` and `firebase-blueprint.json`) + Google Sign-In via Firebase Auth for store administrators.

## Key Security Controls

1. **Price & Inventory Integrity**: `/products` is strictly admin-only write; variant stock lives in `/inventory/{variantId}` with atomic transaction decrements (`stock >= 0`) and automatic restoration on cancellation.
2. **PII Isolation & Private Order Tracking**: `/orders/{orderId}` is strictly admin-only read. Customer tracking uses non-listable `/orderTracking/{sha256Hash}` documents keyed by `orderNumber + mobile` or `orderNumber + accessToken`.
3. **Private Payment Proofs**: Uploaded screenshots are stored outside `public/` under `.private/payment-proofs/` and streamed only after verifying an admin's Firebase ID token.
4. **Unverified Prepaid Dispatch Lock**: Enforced in both application logic (`src/lib/commerceLogic.ts`) and `firestore.rules` so Easypaisa/JazzCash orders cannot enter dispatch statuses until marked `VERIFIED_PAID`.

## Commands

- `npm run dev` — Start Express + Vite full-stack server on port 3000
- `npm run build` — Build production storefront bundle
- `npm run lint` — TypeScript type check (`tsc --noEmit`)
- `npm test` — Run automated Vitest commerce & security suite
