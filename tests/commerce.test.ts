import { describe, expect, it } from 'vitest';
import {
  buildSeedInventory,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_SHIPPING_ZONES,
} from '../src/data/seedData.ts';
import {
  calculateGrandTotalPkr,
  calculateShippingQuote,
  computeTrackingHash,
  escapeCsvCell,
  evaluateCoupon,
  normalizePakistanMobile,
  priceCartFromCatalog,
  validateStatusTransition,
} from '../src/lib/commerceLogic.ts';

describe('AUREMIST Perfumery Commerce & Security Engine', () => {
  const inventoryMap = Object.fromEntries(buildSeedInventory().map((i) => [i.variantId, i.stock]));

  it('validates and normalizes Pakistan mobile numbers accurately', () => {
    expect(normalizePakistanMobile('0321 577 2078')).toBe('+923215772078');
    expect(normalizePakistanMobile('+92-300-1234567')).toBe('+923001234567');
    expect(normalizePakistanMobile('923451234567')).toBe('+923451234567');
    expect(normalizePakistanMobile('12345')).toBeNull();
    expect(normalizePakistanMobile('+14155551212')).toBeNull();
  });

  it('prices cart authoritatively from catalog and blocks out-of-stock variants', () => {
    const res = priceCartFromCatalog(
      [
        { productId: 'prod-oud-velour', variantId: 'var-oud-velour-100', quantity: 1 }, // sale price 22900
        { productId: 'prod-santal-ivoire', variantId: 'var-santal-ivoire-100', quantity: 1 }, // stock 0
      ],
      SEED_PRODUCTS,
      inventoryMap,
    );
    expect(res.items).toHaveLength(1);
    expect(res.subtotalPkr).toBe(22900);
    expect(res.errors.some((e) => e.toLowerCase().includes('out of stock'))).toBe(true);
  });

  it('calculates valid percentage coupons with caps and rejects expired coupons', () => {
    const priced = priceCartFromCatalog(
      [{ productId: 'prod-oud-velour', variantId: 'var-oud-velour-100', quantity: 2 }],
      SEED_PRODUCTS,
      inventoryMap,
    );
    const validCoupon = SEED_COUPONS.find((c) => c.code === 'AUREMIST10')!;
    const ok = evaluateCoupon(validCoupon, priced.items, SEED_PRODUCTS, new Date('2026-11-26'));
    expect(ok.valid).toBe(true);
    expect(ok.discountPkr).toBe(3000); // 10% of 45,800 = 4,580 capped at 3,000

    const expiredCoupon = SEED_COUPONS.find((c) => c.code === 'EXPIRED2025')!;
    const expired = evaluateCoupon(
      expiredCoupon,
      priced.items,
      SEED_PRODUCTS,
      new Date('2026-11-26'),
    );
    expect(expired.valid).toBe(false);
    expect(expired.message).toContain('expired');
  });

  it('rejects unsupported delivery zones/excluded areas and enforces COD availability', () => {
    const supported = calculateShippingQuote(
      SEED_SHIPPING_ZONES,
      'Sindh',
      'Karachi',
      'DHA Phase 6',
      10000,
    );
    expect(supported.supported).toBe(true);
    expect(supported.feePkr).toBe(250);
    expect(supported.codAvailable).toBe(true);

    const freeThreshold = calculateShippingQuote(
      SEED_SHIPPING_ZONES,
      'Sindh',
      'Karachi',
      'Clifton',
      16000,
    );
    expect(freeThreshold.feePkr).toBe(0);

    const excluded = calculateShippingQuote(
      SEED_SHIPPING_ZONES,
      'Sindh',
      'Karachi',
      'Cantonment Restricted Sector',
      10000,
    );
    expect(excluded.supported).toBe(false);

    const prepaidOnly = calculateShippingQuote(
      SEED_SHIPPING_ZONES,
      'Balochistan',
      'Quetta',
      'Jinnah Town',
      10000,
    );
    expect(prepaidOnly.supported).toBe(true);
    expect(prepaidOnly.codAvailable).toBe(false);
  });

  it('computes exact integer Grand Total = Subtotal - Discount + Delivery Fee', () => {
    expect(calculateGrandTotalPkr(22900, 2290, 250)).toBe(20860);
  });

  it('blocks dispatching unverified Easypaisa/JazzCash orders and permits verified dispatch', () => {
    const blocked = validateStatusTransition({
      currentStatus: 'Packed',
      nextStatus: 'Ready to Dispatch',
      paymentMethod: 'OTHER_MANUAL',
      paymentStatus: 'AWAITING_VERIFICATION',
    });
    expect(blocked.allowed).toBe(false);

    const allowed = validateStatusTransition({
      currentStatus: 'Packed',
      nextStatus: 'Ready to Dispatch',
      paymentMethod: 'OTHER_MANUAL',
      paymentStatus: 'VERIFIED_PAID',
    });
    expect(allowed.allowed).toBe(true);
  });

  it('neutralizes CSV spreadsheet formula injection characters', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@evil')).toBe("'@evil");
  });

  it('produces deterministic SHA-256 tracking hashes requiring both order number and secret factor', async () => {
    const h1 = await computeTrackingHash('AUR-2026-ABC123', '+923001234567');
    const h2 = await computeTrackingHash('aur-2026-abc123', '+923001234567');
    const h3 = await computeTrackingHash('AUR-2026-ABC123', '+923009999999');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });
});
