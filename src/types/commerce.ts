export type Audience = 'Men' | 'Women' | 'Unisex';

export type PaymentMethod = 'COD' | 'OTHER_MANUAL';
export type PaymentProvider = 'COD' | 'EASYPAISA' | 'JAZZCASH';
export type PaymentStatus =
  | 'COD_PAYMENT_DUE'
  | 'COD_COLLECTED'
  | 'AWAITING_VERIFICATION'
  | 'NEEDS_REVIEW'
  | 'VERIFIED_PAID'
  | 'REJECTED';

export type FulfilmentStatus =
  | 'Order Received'
  | 'Payment Pending Verification'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Ready to Dispatch'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Delivery Failed'
  | 'Returned'
  | 'Cancelled';

export interface ProductVariant {
  id: string;
  sku: string;
  sizeLabel: string;
  volumeMl: number;
  pricePkr: number;
  salePricePkr?: number | null;
  stock: number; // merged dynamically from /inventory/{variantId}
  lowStockThreshold: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  fragranceFamily: string;
  concentration: string;
  audience: Audience;
  categorySlugs: string[];
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  longevity: string;
  projection: string;
  recommendedSeason: string;
  recommendedOccasion: string;
  usageGuidance: string;
  images: string[];
  variants: ProductVariant[];
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isActive: boolean;
  isDemo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface InventoryRecord {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  sizeLabel: string;
  stock: number;
  lowStockThreshold: number;
  updatedAt?: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  isVisible: boolean;
  featuredOrder: number;
  updatedAt?: string;
}

export interface Coupon {
  code: string;
  description: string;
  discountType: 'PERCENTAGE' | 'FIXED_PKR';
  discountValue: number;
  minOrderPkr: number;
  maxDiscountPkr: number;
  usageLimit: number; // 0 = unlimited
  usedCount: number;
  startsAt?: string;
  expiresAt?: string;
  restrictedCategorySlugs: string[];
  isActive: boolean;
  isDemo: boolean;
  updatedAt?: string;
}

export interface ShippingZone {
  id: string;
  name: string;
  province: string;
  cities: string[];
  excludedAreas: string[];
  feePkr: number;
  freeThresholdPkr: number;
  codAvailable: boolean;
  dispatchEstimate: string;
  deliveryWindow: string;
  isActive: boolean;
  isDemo: boolean;
  updatedAt?: string;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface OrderItemSnapshot {
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string;
  sku: string;
  sizeLabel: string;
  unitPricePkr: number;
  quantity: number;
  lineTotalPkr: number;
  imageUrl: string;
}

export interface OrderCustomer {
  fullName: string;
  phone: string;
  email?: string;
  province: string;
  city: string;
  area: string;
  fullAddress: string;
  postalCode?: string;
  landmark?: string;
  alternatePhone?: string;
  deliveryInstructions?: string;
}

export interface ShipmentInfo {
  courierName: string;
  consignmentNumber: string;
  trackingUrl?: string;
  dispatchedAt?: string;
  deliveryOutcome?: string;
  notes?: string;
}

export interface OrderStatusEntry {
  status: FulfilmentStatus;
  paymentStatus?: PaymentStatus;
  note: string;
  actor: string;
  timestamp: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  accessToken: string;
  lookupHashPhone: string;
  lookupHashToken: string;
  customer: OrderCustomer;
  items: OrderItemSnapshot[];
  subtotalPkr: number;
  discountPkr: number;
  shippingFeePkr: number;
  grandTotalPkr: number;
  couponCode?: string;
  shippingZoneId: string;
  estimatedDelivery: string;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProvider;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  paymentProofId?: string;
  paymentProofName?: string;
  paymentReviewedBy?: string;
  paymentReviewedAt?: string;
  paymentReviewNotes?: string;
  fulfilmentStatus: FulfilmentStatus;
  shipment?: ShipmentInfo;
  statusHistory: OrderStatusEntry[];
  internalNotes?: string;
  stockRestored?: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderTrackingSnapshot {
  lookupHash: string;
  orderNumber: string;
  city: string;
  province: string;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProvider;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  items: OrderItemSnapshot[];
  subtotalPkr: number;
  discountPkr: number;
  shippingFeePkr: number;
  grandTotalPkr: number;
  estimatedDelivery: string;
  shipment?: ShipmentInfo;
  statusHistory: OrderStatusEntry[];
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerNotification {
  id: string;
  orderId: string;
  orderNumber: string;
  title: string;
  message: string;
  paymentMethod: PaymentMethod;
  grandTotalPkr: number;
  isRead: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface InventoryMovement {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  actorEmail?: string;
  orderId?: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  announcementText: string;
  paymentRecipientNumber: string;
  paymentAccountTitle: string;
  easypaisaInstructions: string;
  jazzcashInstructions: string;
  maxProofSizeMb: number;
  supportEmail: string;
  supportPhone: string;
  demoNotice: string;
  updatedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}
