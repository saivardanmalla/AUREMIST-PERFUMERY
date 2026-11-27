import type {
  CartItem,
  Coupon,
  FulfilmentStatus,
  OrderItemSnapshot,
  PaymentMethod,
  PaymentStatus,
  Product,
  ShippingZone,
} from '../types/commerce.ts';

/**
 * Format integer PKR amount with tabular-friendly comma grouping.
 */
export function formatPkr(amountPkr: number): string {
  const safe = Number.isFinite(amountPkr) ? Math.round(amountPkr) : 0;
  return `PKR ${safe.toLocaleString('en-PK')}`;
}

/**
 * Validate and normalize Pakistan mobile numbers.
 * Accepts: 03XXXXXXXXX, +923XXXXXXXXX, 923XXXXXXXXX, with optional spaces/dashes.
 * Returns canonical +923XXXXXXXXX or null if invalid.
 */
export function normalizePakistanMobile(input: string): string | null {
  const cleaned = input.replace(/[\s\-()]/g, '');
  if (/^03[0-9]{9}$/.test(cleaned)) {
    return `+92${cleaned.slice(1)}`;
  }
  if (/^\+923[0-9]{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^923[0-9]{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

export function getEffectiveUnitPrice(pricePkr: number, salePricePkr?: number | null): number {
  if (typeof salePricePkr === 'number' && salePricePkr > 0 && salePricePkr < pricePkr) {
    return Math.round(salePricePkr);
  }
  return Math.round(pricePkr);
}

export interface PricedCartResult {
  items: OrderItemSnapshot[];
  subtotalPkr: number;
  errors: string[];
}

/**
 * Recalculates cart items strictly from authoritative catalogue and inventory records.
 */
export function priceCartFromCatalog(
  cartItems: CartItem[],
  products: Product[],
  inventoryMap: Record<string, number>,
): PricedCartResult {
  const items: OrderItemSnapshot[] = [];
  const errors: string[] = [];
  let subtotalPkr = 0;

  for (const entry of cartItems) {
    if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) {
      errors.push('Invalid item quantity in bag.');
      continue;
    }
    const product = products.find((p) => p.id === entry.productId && p.isActive);
    if (!product) {
      errors.push(`A product in your bag is no longer available.`);
      continue;
    }
    const variant = product.variants.find((v) => v.id === entry.variantId);
    if (!variant) {
      errors.push(`Selected bottle size for ${product.name} is unavailable.`);
      continue;
    }
    const liveStock =
      typeof inventoryMap[variant.id] === 'number' ? inventoryMap[variant.id] : variant.stock;

    if (liveStock <= 0) {
      errors.push(`${product.name} (${variant.sizeLabel}) is currently out of stock.`);
      continue;
    }
    if (entry.quantity > liveStock) {
      errors.push(
        `Only ${liveStock} unit(s) available for ${product.name} (${variant.sizeLabel}).`,
      );
      continue;
    }

    const unitPricePkr = getEffectiveUnitPrice(variant.pricePkr, variant.salePricePkr);
    const lineTotalPkr = unitPricePkr * entry.quantity;
    subtotalPkr += lineTotalPkr;

    items.push({
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      variantId: variant.id,
      sku: variant.sku,
      sizeLabel: variant.sizeLabel,
      unitPricePkr,
      quantity: entry.quantity,
      lineTotalPkr,
      imageUrl: product.images[0] || '',
    });
  }

  return { items, subtotalPkr, errors };
}

export interface CouponValidationResult {
  valid: boolean;
  discountPkr: number;
  message: string;
  eligibleSubtotalPkr: number;
}

/**
 * Evaluates coupon rules using integer arithmetic against eligible item subtotals.
 * Never discounts delivery fees.
 */
export function evaluateCoupon(
  coupon: Coupon | null | undefined,
  pricedItems: OrderItemSnapshot[],
  products: Product[],
  now: Date = new Date(),
): CouponValidationResult {
  if (!coupon) {
    return { valid: false, discountPkr: 0, message: 'Coupon code not found.', eligibleSubtotalPkr: 0 };
  }
  if (!coupon.isActive) {
    return { valid: false, discountPkr: 0, message: 'This coupon is currently inactive.', eligibleSubtotalPkr: 0 };
  }
  if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now.getTime()) {
    return { valid: false, discountPkr: 0, message: 'This coupon is not active yet.', eligibleSubtotalPkr: 0 };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < now.getTime()) {
    return { valid: false, discountPkr: 0, message: 'This coupon has expired.', eligibleSubtotalPkr: 0 };
  }
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discountPkr: 0, message: 'This coupon has reached its usage limit.', eligibleSubtotalPkr: 0 };
  }

  // Calculate eligible subtotal based on restricted categories if configured
  let eligibleSubtotalPkr = 0;
  const hasRestriction = Array.isArray(coupon.restrictedCategorySlugs) && coupon.restrictedCategorySlugs.length > 0;

  for (const item of pricedItems) {
    if (!hasRestriction) {
      eligibleSubtotalPkr += item.lineTotalPkr;
    } else {
      const prod = products.find((p) => p.id === item.productId);
      const matches = prod?.categorySlugs.some((slug) =>
        coupon.restrictedCategorySlugs.includes(slug),
      );
      if (matches) {
        eligibleSubtotalPkr += item.lineTotalPkr;
      }
    }
  }

  if (eligibleSubtotalPkr <= 0) {
    return {
      valid: false,
      discountPkr: 0,
      message: 'No items in your bag are eligible for this coupon.',
      eligibleSubtotalPkr: 0,
    };
  }

  if (eligibleSubtotalPkr < coupon.minOrderPkr) {
    return {
      valid: false,
      discountPkr: 0,
      message: `Minimum eligible order of ${formatPkr(coupon.minOrderPkr)} required.`,
      eligibleSubtotalPkr,
    };
  }

  let discountPkr = 0;
  if (coupon.discountType === 'PERCENTAGE') {
    discountPkr = Math.floor((eligibleSubtotalPkr * coupon.discountValue) / 100);
    if (coupon.maxDiscountPkr > 0 && discountPkr > coupon.maxDiscountPkr) {
      discountPkr = coupon.maxDiscountPkr;
    }
  } else {
    discountPkr = Math.min(coupon.discountValue, eligibleSubtotalPkr);
  }

  discountPkr = Math.max(0, Math.min(discountPkr, eligibleSubtotalPkr));

  return {
    valid: true,
    discountPkr,
    message: `Coupon ${coupon.code} applied — saving ${formatPkr(discountPkr)}.`,
    eligibleSubtotalPkr,
  };
}

export interface ShippingQuoteResult {
  supported: boolean;
  zone: ShippingZone | null;
  feePkr: number;
  codAvailable: boolean;
  estimatedDelivery: string;
  reason?: string;
}

/**
 * Matches a province, city, and optional area against active shipping zones.
 */
export function calculateShippingQuote(
  zones: ShippingZone[],
  province: string,
  city: string,
  area: string,
  subtotalAfterDiscountPkr: number,
): ShippingQuoteResult {
  const normProvince = province.trim().toLowerCase();
  const normCity = city.trim().toLowerCase();
  const normArea = area.trim().toLowerCase();

  const matchingZone = zones.find(
    (z) =>
      z.isActive &&
      z.province.trim().toLowerCase() === normProvince &&
      z.cities.some((c) => c.trim().toLowerCase() === normCity),
  );

  if (!matchingZone) {
    return {
      supported: false,
      zone: null,
      feePkr: 0,
      codAvailable: false,
      estimatedDelivery: '',
      reason: 'Delivery is not currently supported for the selected city or region.',
    };
  }

  if (
    normArea &&
    matchingZone.excludedAreas.some((ex) => normArea.includes(ex.trim().toLowerCase()))
  ) {
    return {
      supported: false,
      zone: matchingZone,
      feePkr: 0,
      codAvailable: false,
      estimatedDelivery: '',
      reason: `The entered area (${area}) is currently outside our delivery coverage for ${city}.`,
    };
  }

  const qualifiesFree =
    matchingZone.freeThresholdPkr > 0 &&
    subtotalAfterDiscountPkr >= matchingZone.freeThresholdPkr;

  return {
    supported: true,
    zone: matchingZone,
    feePkr: qualifiesFree ? 0 : matchingZone.feePkr,
    codAvailable: matchingZone.codAvailable,
    estimatedDelivery: `${matchingZone.deliveryWindow} (${matchingZone.dispatchEstimate})`,
  };
}

export function calculateGrandTotalPkr(
  subtotalPkr: number,
  discountPkr: number,
  shippingFeePkr: number,
): number {
  const safeSub = Math.max(0, Math.round(subtotalPkr));
  const safeDisc = Math.max(0, Math.min(safeSub, Math.round(discountPkr)));
  const safeShip = Math.max(0, Math.round(shippingFeePkr));
  return safeSub - safeDisc + safeShip;
}

export const DISPATCH_OR_BEYOND_STATUSES: FulfilmentStatus[] = [
  'Ready to Dispatch',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const PERMITTED_FULFILMENT_TRANSITIONS: Record<FulfilmentStatus, FulfilmentStatus[]> = {
  'Order Received': ['Confirmed', 'Processing', 'Cancelled'],
  'Payment Pending Verification': ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Cancelled'],
  Processing: ['Packed', 'Ready to Dispatch', 'Cancelled'],
  Packed: ['Ready to Dispatch', 'Cancelled'],
  'Ready to Dispatch': ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered', 'Delivery Failed', 'Returned'],
  'Out for Delivery': ['Delivered', 'Delivery Failed', 'Returned'],
  Delivered: ['Returned'],
  'Delivery Failed': ['Out for Delivery', 'Returned', 'Cancelled'],
  Returned: [],
  Cancelled: [],
};

export function validateStatusTransition(params: {
  currentStatus: FulfilmentStatus;
  nextStatus: FulfilmentStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
}): { allowed: boolean; reason?: string } {
  const { currentStatus, nextStatus, paymentMethod, paymentStatus } = params;

  if (currentStatus === nextStatus) {
    return { allowed: true };
  }

  const allowedNext = PERMITTED_FULFILMENT_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    return {
      allowed: false,
      reason: `Cannot transition order from "${currentStatus}" directly to "${nextStatus}".`,
    };
  }

  if (
    paymentMethod === 'OTHER_MANUAL' &&
    paymentStatus !== 'VERIFIED_PAID' &&
    DISPATCH_OR_BEYOND_STATUSES.includes(nextStatus)
  ) {
    return {
      allowed: false,
      reason:
        'Prepaid Easypaisa/JazzCash orders cannot be dispatched until funds are independently verified and marked Verified/Paid.',
    };
  }

  return { allowed: true };
}

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Computes SHA-256 hex digest using Web Crypto API for unguessable customer order tracking keys.
 */
export async function computeTrackingHash(orderNumber: string, secretFactor: string): Promise<string> {
  const payload = `${orderNumber.trim().toUpperCase()}::${secretFactor.trim()}`;
  const data = new TextEncoder().encode(payload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a unique human-readable order number: AUR-2026-XXXXXX
 */
export function generateOrderNumber(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const code = Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join('');
  return `AUR-2026-${code}`;
}

/**
 * Generates a high-entropy 32-char hexadecimal token for order access.
 */
export function generateHighEntropyToken(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'COD_PAYMENT_DUE':
      return 'COD Payment Due';
    case 'COD_COLLECTED':
      return 'COD Collected';
    case 'AWAITING_VERIFICATION':
      return 'Awaiting Verification';
    case 'NEEDS_REVIEW':
      return 'Needs Review';
    case 'VERIFIED_PAID':
      return 'Verified / Paid';
    case 'REJECTED':
      return 'Rejected';
    default:
      return status;
  }
}
