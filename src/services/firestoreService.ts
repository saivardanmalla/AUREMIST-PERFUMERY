import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  buildSeedInventory,
  DEFAULT_STORE_SETTINGS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_SHIPPING_ZONES,
} from '../data/seedData.ts';
import {
  calculateGrandTotalPkr,
  calculateShippingQuote,
  computeTrackingHash,
  evaluateCoupon,
  generateHighEntropyToken,
  generateOrderNumber,
  getEffectiveUnitPrice,
  normalizePakistanMobile,
  validateStatusTransition,
} from '../lib/commerceLogic.ts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  AuditLogRecord,
  CartItem,
  Category,
  Coupon,
  FulfilmentStatus,
  InventoryMovement,
  InventoryRecord,
  OrderCustomer,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatusEntry,
  OrderTrackingSnapshot,
  OwnerNotification,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  Product,
  ShipmentInfo,
  ShippingZone,
  StoreSettings,
} from '../types/commerce.ts';

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export interface StorefrontDataSnapshot {
  products: Product[];
  categories: Category[];
  inventoryMap: Record<string, InventoryRecord>;
  shippingZones: ShippingZone[];
  settings: StoreSettings;
  isSeededInDb: boolean;
}

export async function fetchStorefrontSnapshot(): Promise<StorefrontDataSnapshot> {
  try {
    const [prodSnap, catSnap, invSnap, zoneSnap, settingsSnap] = await Promise.all([
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'inventory')),
      getDocs(collection(db, 'shippingZones')),
      getDoc(doc(db, 'storeSettings', 'main')),
    ]);

    const isSeededInDb = !prodSnap.empty;

    const inventoryMap: Record<string, InventoryRecord> = {};
    if (!invSnap.empty) {
      invSnap.forEach((d) => {
        const raw = d.data();
        inventoryMap[d.id] = {
          variantId: d.id,
          productId: String(raw.productId || ''),
          productName: String(raw.productName || ''),
          sku: String(raw.sku || ''),
          sizeLabel: String(raw.sizeLabel || ''),
          stock: Number(raw.stock ?? 0),
          lowStockThreshold: Number(raw.lowStockThreshold ?? 5),
          updatedAt: toIsoString(raw.updatedAt),
        };
      });
    } else {
      for (const item of buildSeedInventory()) {
        inventoryMap[item.variantId] = item;
      }
    }

    const products: Product[] = isSeededInDb
      ? prodSnap.docs.map((d) => {
          const data = d.data() as Product;
          return {
            ...data,
            id: d.id,
            createdAt: toIsoString(data.createdAt),
            updatedAt: toIsoString(data.updatedAt),
            variants: (data.variants || []).map((v) => ({
              ...v,
              stock: inventoryMap[v.id]?.stock ?? v.stock ?? 0,
              lowStockThreshold: inventoryMap[v.id]?.lowStockThreshold ?? v.lowStockThreshold ?? 5,
            })),
          };
        })
      : SEED_PRODUCTS.map((p) => ({
          ...p,
          variants: p.variants.map((v) => ({
            ...v,
            stock: inventoryMap[v.id]?.stock ?? v.stock,
          })),
        }));

    const categories: Category[] = !catSnap.empty
      ? catSnap.docs
          .map((d) => ({ ...(d.data() as Category), id: d.id }))
          .sort((a, b) => a.featuredOrder - b.featuredOrder)
      : [...SEED_CATEGORIES].sort((a, b) => a.featuredOrder - b.featuredOrder);

    const shippingZones: ShippingZone[] = !zoneSnap.empty
      ? zoneSnap.docs.map((d) => ({ ...(d.data() as ShippingZone), id: d.id }))
      : SEED_SHIPPING_ZONES;

    const settings: StoreSettings = settingsSnap.exists()
      ? ({ ...DEFAULT_STORE_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) } as StoreSettings)
      : DEFAULT_STORE_SETTINGS;

    return {
      products,
      categories,
      inventoryMap,
      shippingZones,
      settings,
      isSeededInDb,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'storefront');
  }
}

export async function seedDemoDatabaseIfEmpty(adminUid: string, adminEmail: string): Promise<boolean> {
  try {
    const existingProducts = await getDocs(collection(db, 'products'));
    if (!existingProducts.empty) {
      return false;
    }

    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    for (const cat of SEED_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), { ...cat, updatedAt: nowIso });
    }

    for (const prod of SEED_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        ...prod,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    for (const inv of buildSeedInventory()) {
      batch.set(doc(db, 'inventory', inv.variantId), {
        ...inv,
        updatedAt: serverTimestamp(),
      });
    }

    for (const zone of SEED_SHIPPING_ZONES) {
      batch.set(doc(db, 'shippingZones', zone.id), {
        ...zone,
        updatedAt: nowIso,
      });
    }

    for (const coupon of SEED_COUPONS) {
      batch.set(doc(db, 'coupons', coupon.code), {
        ...coupon,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'storeSettings', 'main'), {
      ...DEFAULT_STORE_SETTINGS,
      updatedAt: nowIso,
    });

    const auditId = `aud_${generateHighEntropyToken(8)}`;
    batch.set(doc(db, 'auditLogs', auditId), {
      id: auditId,
      actorUid: adminUid,
      actorEmail: adminEmail,
      action: 'SEED_DEMO_CATALOGUE',
      entityType: 'system',
      entityId: 'initial-seed',
      summary: 'Initialized demonstration perfume catalogue, inventory, Pakistan shipping zones, coupons, and settings.',
      createdAt: nowIso,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedDemoDatabase');
  }
}

export async function fetchCouponByCode(rawCode: string, isSeededInDb: boolean): Promise<Coupon | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(code)) return null;

  try {
    const snap = await getDoc(doc(db, 'coupons', code));
    if (snap.exists()) {
      return { ...(snap.data() as Coupon), code: snap.id };
    }
    if (!isSeededInDb) {
      return SEED_COUPONS.find((c) => c.code === code) || null;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `coupons/${code}`);
  }
}

export interface PlaceOrderInput {
  idempotencyKey: string;
  cartItems: CartItem[];
  customer: OrderCustomer;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProvider;
  paymentReference?: string;
  paymentProofId?: string;
  paymentProofName?: string;
  paymentProofUploadToken?: string;
  couponCode?: string;
  fallbackProducts: Product[];
  fallbackZones: ShippingZone[];
  isSeededInDb: boolean;
}

export interface PlaceOrderResult {
  orderNumber: string;
  accessToken: string;
  grandTotalPkr: number;
  subtotalPkr: number;
  discountPkr: number;
  shippingFeePkr: number;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProvider;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  estimatedDelivery: string;
  items: OrderItemSnapshot[];
  city: string;
  province: string;
}

async function cleanupOrphanedProof(proofId?: string, uploadToken?: string) {
  if (!proofId || !uploadToken) return;
  try {
    await fetch(`/api/v1/payment-proofs/${encodeURIComponent(proofId)}`, {
      method: 'DELETE',
      headers: { 'X-Upload-Token': uploadToken },
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function submitGuestOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const normalizedPhone = normalizePakistanMobile(input.customer.phone);
  if (!normalizedPhone) {
    throw new Error('Please enter a valid Pakistan mobile number (e.g. 0300 1234567 or +92 300 1234567).');
  }

  if (input.paymentMethod === 'OTHER_MANUAL') {
    if (input.paymentProvider !== 'EASYPAISA' && input.paymentProvider !== 'JAZZCASH') {
      throw new Error('Please select either Easypaisa or JazzCash.');
    }
    if (!input.paymentProofId) {
      throw new Error('Payment confirmation screenshot is required for Easypaisa and JazzCash orders.');
    }
  } else if (input.paymentProvider !== 'COD') {
    throw new Error('Invalid payment provider for Cash on Delivery.');
  }

  const orderId = `ord_${input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`;
  const orderNumber = generateOrderNumber();
  const accessToken = generateHighEntropyToken(16);
  const lookupHashPhone = await computeTrackingHash(orderNumber, normalizedPhone);
  const lookupHashToken = await computeTrackingHash(orderNumber, accessToken);

  const normalizedCouponCode = input.couponCode?.trim().toUpperCase() || '';

  try {
    const result = await runTransaction(db, async (tx) => {
      // 1. Idempotency check: prevent duplicate submissions
      const orderRef = doc(db, 'orders', orderId);
      // Note: guests cannot read existing /orders/{id} (admin-only read), so deterministic ID
      // guarantees Firestore rules reject overwriting an existing order via create-only policy.

      // 2. Fetch authoritative products & inventory inside transaction when DB is seeded
      const pricedItems: OrderItemSnapshot[] = [];
      let subtotalPkr = 0;
      const inventoryUpdates: Array<{
        ref: ReturnType<typeof doc>;
        currentStock: number;
        newStock: number;
        variantId: string;
        sku: string;
        productName: string;
        qty: number;
      }> = [];

      const authoritativeProducts: Product[] = [];

      for (const cartItem of input.cartItems) {
        if (!Number.isInteger(cartItem.quantity) || cartItem.quantity <= 0 || cartItem.quantity > 10) {
          throw new Error('Item quantity must be between 1 and 10 per bottle size.');
        }

        let product: Product | undefined;
        if (input.isSeededInDb) {
          const prodSnap = await tx.get(doc(db, 'products', cartItem.productId));
          if (!prodSnap.exists()) {
            throw new Error('One of the fragrances in your bag is no longer available.');
          }
          product = { ...(prodSnap.data() as Product), id: prodSnap.id };
        } else {
          product = input.fallbackProducts.find((p) => p.id === cartItem.productId);
        }

        if (!product || !product.isActive) {
          throw new Error('One of the fragrances in your bag is currently unavailable.');
        }
        authoritativeProducts.push(product);

        const variant = product.variants.find((v) => v.id === cartItem.variantId);
        if (!variant) {
          throw new Error(`Selected size for ${product.name} is unavailable.`);
        }

        const invRef = doc(db, 'inventory', variant.id);
        const invSnap = await tx.get(invRef);
        const currentStock = invSnap.exists() ? Number(invSnap.data().stock ?? 0) : variant.stock;

        if (currentStock <= 0) {
          throw new Error(`${product.name} (${variant.sizeLabel}) is out of stock.`);
        }
        if (cartItem.quantity > currentStock) {
          throw new Error(
            `Only ${currentStock} unit(s) remaining for ${product.name} (${variant.sizeLabel}).`,
          );
        }

        if (invSnap.exists()) {
          inventoryUpdates.push({
            ref: invRef,
            currentStock,
            newStock: currentStock - cartItem.quantity,
            variantId: variant.id,
            sku: variant.sku,
            productName: product.name,
            qty: cartItem.quantity,
          });
        }

        const unitPricePkr = getEffectiveUnitPrice(variant.pricePkr, variant.salePricePkr);
        const lineTotalPkr = unitPricePkr * cartItem.quantity;
        subtotalPkr += lineTotalPkr;

        pricedItems.push({
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          variantId: variant.id,
          sku: variant.sku,
          sizeLabel: variant.sizeLabel,
          unitPricePkr,
          quantity: cartItem.quantity,
          lineTotalPkr,
          imageUrl: product.images[0] || '',
        });
      }

      if (pricedItems.length === 0) {
        throw new Error('Your shopping bag is empty.');
      }

      // 3. Validate coupon inside transaction
      let discountPkr = 0;
      let appliedCouponCode = '';
      let couponUpdateRef: ReturnType<typeof doc> | null = null;
      let nextCouponUsedCount = 0;

      if (normalizedCouponCode) {
        const couponRef = doc(db, 'coupons', normalizedCouponCode);
        const couponSnap = await tx.get(couponRef);
        const coupon: Coupon | null = couponSnap.exists()
          ? ({ ...(couponSnap.data() as Coupon), code: couponSnap.id } as Coupon)
          : !input.isSeededInDb
            ? SEED_COUPONS.find((c) => c.code === normalizedCouponCode) || null
            : null;

        const evaluation = evaluateCoupon(coupon, pricedItems, authoritativeProducts);
        if (!evaluation.valid) {
          throw new Error(evaluation.message);
        }
        discountPkr = evaluation.discountPkr;
        appliedCouponCode = normalizedCouponCode;
        if (couponSnap.exists() && coupon) {
          couponUpdateRef = couponRef;
          nextCouponUsedCount = (coupon.usedCount || 0) + 1;
        }
      }

      // 4. Validate delivery coverage & calculate shipping fee
      const shippingQuote = calculateShippingQuote(
        input.fallbackZones,
        input.customer.province,
        input.customer.city,
        input.customer.area,
        subtotalPkr - discountPkr,
      );

      if (!shippingQuote.supported || !shippingQuote.zone) {
        throw new Error(shippingQuote.reason || 'Selected delivery destination is not supported.');
      }

      if (input.paymentMethod === 'COD' && !shippingQuote.codAvailable) {
        throw new Error(
          `Cash on Delivery is not available for ${input.customer.city}. Please select Easypaisa or JazzCash.`,
        );
      }

      const grandTotalPkr = calculateGrandTotalPkr(subtotalPkr, discountPkr, shippingQuote.feePkr);

      const initialPaymentStatus: PaymentStatus =
        input.paymentMethod === 'COD' ? 'COD_PAYMENT_DUE' : 'AWAITING_VERIFICATION';
      const initialFulfilmentStatus: FulfilmentStatus =
        input.paymentMethod === 'COD' ? 'Order Received' : 'Payment Pending Verification';

      const nowIso = new Date().toISOString();
      const initialHistory: OrderStatusEntry[] = [
        {
          status: initialFulfilmentStatus,
          paymentStatus: initialPaymentStatus,
          note:
            input.paymentMethod === 'COD'
              ? 'Order placed with Cash on Delivery (payment due upon delivery).'
              : `Order placed via ${input.paymentProvider}. Payment proof uploaded and awaiting independent owner verification.`,
          actor: 'Customer Checkout',
          timestamp: nowIso,
        },
      ];

      const cleanCustomer: OrderCustomer = {
        fullName: input.customer.fullName.trim(),
        phone: normalizedPhone,
        ...(input.customer.email?.trim() ? { email: input.customer.email.trim() } : {}),
        province: input.customer.province.trim(),
        city: input.customer.city.trim(),
        area: input.customer.area.trim(),
        fullAddress: input.customer.fullAddress.trim(),
        ...(input.customer.postalCode?.trim() ? { postalCode: input.customer.postalCode.trim() } : {}),
        ...(input.customer.landmark?.trim() ? { landmark: input.customer.landmark.trim() } : {}),
        ...(input.customer.alternatePhone?.trim()
          ? { alternatePhone: input.customer.alternatePhone.trim() }
          : {}),
        ...(input.customer.deliveryInstructions?.trim()
          ? { deliveryInstructions: input.customer.deliveryInstructions.trim() }
          : {}),
      };

      // 5. Commit all writes atomically in transaction
      for (const upd of inventoryUpdates) {
        tx.update(upd.ref, {
          stock: upd.newStock,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov_${generateHighEntropyToken(8)}`;
        tx.set(doc(db, 'inventoryMovements', movId), {
          id: movId,
          variantId: upd.variantId,
          sku: upd.sku,
          productName: upd.productName,
          delta: -upd.qty,
          previousStock: upd.currentStock,
          newStock: upd.newStock,
          reason: `Order ${orderNumber} placed`,
          orderId,
          createdAt: nowIso,
        });
      }

      if (couponUpdateRef) {
        tx.update(couponUpdateRef, {
          usedCount: nextCouponUsedCount,
          updatedAt: serverTimestamp(),
        });
      }

      const orderDoc: Record<string, unknown> = {
        id: orderId,
        orderNumber,
        accessToken,
        lookupHashPhone,
        lookupHashToken,
        customer: cleanCustomer,
        items: pricedItems,
        subtotalPkr,
        discountPkr,
        shippingFeePkr: shippingQuote.feePkr,
        grandTotalPkr,
        shippingZoneId: shippingQuote.zone.id,
        estimatedDelivery: shippingQuote.estimatedDelivery,
        paymentMethod: input.paymentMethod,
        paymentProvider: input.paymentProvider,
        paymentStatus: initialPaymentStatus,
        fulfilmentStatus: initialFulfilmentStatus,
        statusHistory: initialHistory,
        stockRestored: false,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (appliedCouponCode) orderDoc.couponCode = appliedCouponCode;
      if (input.paymentReference?.trim()) orderDoc.paymentReference = input.paymentReference.trim();
      if (input.paymentProofId) orderDoc.paymentProofId = input.paymentProofId;
      if (input.paymentProofName) orderDoc.paymentProofName = input.paymentProofName;

      tx.set(orderRef, orderDoc);

      const baseTracking = {
        orderNumber,
        city: cleanCustomer.city,
        province: cleanCustomer.province,
        paymentMethod: input.paymentMethod,
        paymentProvider: input.paymentProvider,
        paymentStatus: initialPaymentStatus,
        fulfilmentStatus: initialFulfilmentStatus,
        items: pricedItems,
        subtotalPkr,
        discountPkr,
        shippingFeePkr: shippingQuote.feePkr,
        grandTotalPkr,
        estimatedDelivery: shippingQuote.estimatedDelivery,
        statusHistory: initialHistory,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(doc(db, 'orderTracking', lookupHashPhone), {
        ...baseTracking,
        lookupHash: lookupHashPhone,
      });

      tx.set(doc(db, 'orderTracking', lookupHashToken), {
        ...baseTracking,
        lookupHash: lookupHashToken,
      });

      const notifId = `ntf_${generateHighEntropyToken(8)}`;
      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        orderId,
        orderNumber,
        title: `New Order ${orderNumber}`,
        message: `${cleanCustomer.fullName} (${cleanCustomer.city}) placed a ${
          input.paymentMethod === 'COD' ? 'Cash on Delivery' : input.paymentProvider
        } order for PKR ${grandTotalPkr.toLocaleString('en-PK')}.`,
        paymentMethod: input.paymentMethod,
        grandTotalPkr,
        isRead: false,
        isDemo: true,
        createdAt: serverTimestamp(),
      });

      return {
        orderNumber,
        accessToken,
        grandTotalPkr,
        subtotalPkr,
        discountPkr,
        shippingFeePkr: shippingQuote.feePkr,
        paymentMethod: input.paymentMethod,
        paymentProvider: input.paymentProvider,
        paymentStatus: initialPaymentStatus,
        fulfilmentStatus: initialFulfilmentStatus,
        estimatedDelivery: shippingQuote.estimatedDelivery,
        items: pricedItems,
        city: cleanCustomer.city,
        province: cleanCustomer.province,
      };
    });

    return result;
  } catch (error) {
    // Clean up orphaned payment proof upload on failed order transaction
    await cleanupOrphanedProof(input.paymentProofId, input.paymentProofUploadToken);
    if (error instanceof Error && error.message.includes('permission-denied')) {
      throw new Error(
        'Could not complete order (possible duplicate submission or validation mismatch). Please refresh your bag and try again.',
      );
    }
    throw error;
  }
}

export async function lookupCustomerOrder(
  orderNumber: string,
  phoneOrAccessToken: string,
): Promise<OrderTrackingSnapshot | null> {
  const cleanOrder = orderNumber.trim().toUpperCase();
  const rawSecret = phoneOrAccessToken.trim();
  if (!cleanOrder || !rawSecret) return null;

  const normalizedPhone = normalizePakistanMobile(rawSecret);
  const factor = normalizedPhone || rawSecret;
  const hash = await computeTrackingHash(cleanOrder, factor);

  try {
    const snap = await getDoc(doc(db, 'orderTracking', hash));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...(data as OrderTrackingSnapshot),
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orderTracking/${hash}`);
  }
}

// --- Admin Operations ---

async function writeAuditLog(
  adminUid: string,
  adminEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
) {
  const id = `aud_${generateHighEntropyToken(8)}`;
  await setDoc(doc(db, 'auditLogs', id), {
    id,
    actorUid: adminUid,
    actorEmail: adminEmail,
    action,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  });
}

export async function fetchAdminOrders(): Promise<OrderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as OrderRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchAdminOrderById(orderId: string): Promise<OrderRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...(data as OrderRecord),
      id: snap.id,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orders/${orderId}`);
  }
}

export async function fetchAdminCoupons(): Promise<Coupon[]> {
  try {
    const snap = await getDocs(collection(db, 'coupons'));
    return snap.docs.map((d) => ({ ...(d.data() as Coupon), code: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'coupons');
  }
}

export async function fetchAdminNotifications(): Promise<OwnerNotification[]> {
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as OwnerNotification),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function fetchInventoryMovements(): Promise<InventoryMovement[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'inventoryMovements'), orderBy('createdAt', 'desc')),
    );
    return snap.docs.map((d) => ({
      ...(d.data() as InventoryMovement),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventoryMovements');
  }
}

export async function fetchAuditLogs(): Promise<AuditLogRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => ({
      ...(d.data() as AuditLogRecord),
      id: d.id,
      createdAt: toIsoString(d.data().createdAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

async function syncOrderTrackingDocs(order: OrderRecord) {
  const base = {
    orderNumber: order.orderNumber,
    city: order.customer.city,
    province: order.customer.province,
    paymentMethod: order.paymentMethod,
    paymentProvider: order.paymentProvider,
    paymentStatus: order.paymentStatus,
    fulfilmentStatus: order.fulfilmentStatus,
    items: order.items,
    subtotalPkr: order.subtotalPkr,
    discountPkr: order.discountPkr,
    shippingFeePkr: order.shippingFeePkr,
    grandTotalPkr: order.grandTotalPkr,
    estimatedDelivery: order.estimatedDelivery,
    ...(order.shipment ? { shipment: order.shipment } : {}),
    statusHistory: order.statusHistory,
    isDemo: order.isDemo,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  if (order.lookupHashPhone) {
    batch.set(
      doc(db, 'orderTracking', order.lookupHashPhone),
      { ...base, lookupHash: order.lookupHashPhone },
      { merge: true },
    );
  }
  if (order.lookupHashToken) {
    batch.set(
      doc(db, 'orderTracking', order.lookupHashToken),
      { ...base, lookupHash: order.lookupHashToken },
      { merge: true },
    );
  }
  await batch.commit();
}

export async function updateOrderFulfilmentStatus(
  order: OrderRecord,
  nextStatus: FulfilmentStatus,
  note: string,
  admin: { uid: string; email: string },
): Promise<OrderRecord> {
  const check = validateStatusTransition({
    currentStatus: order.fulfilmentStatus,
    nextStatus,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Invalid status transition.');
  }

  const nowIso = new Date().toISOString();
  const nextHistory: OrderStatusEntry[] = [
    ...order.statusHistory,
    {
      status: nextStatus,
      paymentStatus: order.paymentStatus,
      note: note.trim() || `Fulfilment status updated to ${nextStatus}.`,
      actor: admin.email,
      timestamp: nowIso,
    },
  ];

  const shouldRestoreStock = nextStatus === 'Cancelled' && !order.stockRestored;

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      if (shouldRestoreStock) {
        for (const item of order.items) {
          const invRef = doc(db, 'inventory', item.variantId);
          const invSnap = await tx.get(invRef);
          if (invSnap.exists()) {
            const prev = Number(invSnap.data().stock ?? 0);
            const next = prev + item.quantity;
            tx.update(invRef, { stock: next, updatedAt: serverTimestamp() });
            const movId = `mov_${generateHighEntropyToken(8)}`;
            tx.set(doc(db, 'inventoryMovements', movId), {
              id: movId,
              variantId: item.variantId,
              sku: item.sku,
              productName: item.productName,
              delta: item.quantity,
              previousStock: prev,
              newStock: next,
              reason: `Stock restored on cancellation of order ${order.orderNumber}`,
              actorEmail: admin.email,
              orderId: order.id,
              createdAt: nowIso,
            });
          }
        }
      }

      tx.update(orderRef, {
        fulfilmentStatus: nextStatus,
        statusHistory: nextHistory,
        stockRestored: shouldRestoreStock ? true : Boolean(order.stockRestored),
        updatedAt: serverTimestamp(),
      });
    });

    const updated: OrderRecord = {
      ...order,
      fulfilmentStatus: nextStatus,
      statusHistory: nextHistory,
      stockRestored: shouldRestoreStock ? true : Boolean(order.stockRestored),
      updatedAt: nowIso,
    };

    await syncOrderTrackingDocs(updated);
    await writeAuditLog(
      admin.uid,
      admin.email,
      'UPDATE_ORDER_STATUS',
      'order',
      order.id,
      `Order ${order.orderNumber} changed from ${order.fulfilmentStatus} to ${nextStatus}.${
        shouldRestoreStock ? ' Variant inventory restored.' : ''
      }`,
    );

    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function reviewManualPayment(
  order: OrderRecord,
  newPaymentStatus: 'VERIFIED_PAID' | 'NEEDS_REVIEW' | 'REJECTED',
  notes: string,
  admin: { uid: string; email: string },
): Promise<OrderRecord> {
  const nowIso = new Date().toISOString();
  let nextFulfilment = order.fulfilmentStatus;
  if (newPaymentStatus === 'VERIFIED_PAID' && order.fulfilmentStatus === 'Payment Pending Verification') {
    nextFulfilment = 'Confirmed';
  }

  const nextHistory: OrderStatusEntry[] = [
    ...order.statusHistory,
    {
      status: nextFulfilment,
      paymentStatus: newPaymentStatus,
      note:
        notes.trim() ||
        (newPaymentStatus === 'VERIFIED_PAID'
          ? 'Funds independently verified in mobile wallet account.'
          : newPaymentStatus === 'NEEDS_REVIEW'
            ? 'Payment proof marked for secondary review.'
            : 'Payment verification rejected.'),
      actor: admin.email,
      timestamp: nowIso,
    },
  ];

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      paymentStatus: newPaymentStatus,
      fulfilmentStatus: nextFulfilment,
      paymentReviewedBy: admin.email,
      paymentReviewedAt: nowIso,
      paymentReviewNotes: notes.trim(),
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });

    const updated: OrderRecord = {
      ...order,
      paymentStatus: newPaymentStatus,
      fulfilmentStatus: nextFulfilment,
      paymentReviewedBy: admin.email,
      paymentReviewedAt: nowIso,
      paymentReviewNotes: notes.trim(),
      statusHistory: nextHistory,
      updatedAt: nowIso,
    };

    await syncOrderTrackingDocs(updated);
    await writeAuditLog(
      admin.uid,
      admin.email,
      'REVIEW_PAYMENT',
      'order',
      order.id,
      `Payment for ${order.orderNumber} marked ${newPaymentStatus}. Notes: ${notes.trim() || 'None'}`,
    );

    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function markCodPaymentCollected(
  order: OrderRecord,
  notes: string,
  admin: { uid: string; email: string },
): Promise<OrderRecord> {
  const nowIso = new Date().toISOString();
  const nextHistory: OrderStatusEntry[] = [
    ...order.statusHistory,
    {
      status: order.fulfilmentStatus,
      paymentStatus: 'COD_COLLECTED',
      note: notes.trim() || 'Cash on Delivery payment confirmed as collected.',
      actor: admin.email,
      timestamp: nowIso,
    },
  ];

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      paymentStatus: 'COD_COLLECTED',
      paymentReviewedBy: admin.email,
      paymentReviewedAt: nowIso,
      paymentReviewNotes: notes.trim(),
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });

    const updated: OrderRecord = {
      ...order,
      paymentStatus: 'COD_COLLECTED',
      paymentReviewedBy: admin.email,
      paymentReviewedAt: nowIso,
      paymentReviewNotes: notes.trim(),
      statusHistory: nextHistory,
      updatedAt: nowIso,
    };
    await syncOrderTrackingDocs(updated);
    await writeAuditLog(
      admin.uid,
      admin.email,
      'COD_COLLECTED',
      'order',
      order.id,
      `COD funds marked collected for ${order.orderNumber}.`,
    );
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function saveOrderShipment(
  order: OrderRecord,
  shipment: ShipmentInfo,
  admin: { uid: string; email: string },
): Promise<OrderRecord> {
  if (order.paymentMethod === 'OTHER_MANUAL' && order.paymentStatus !== 'VERIFIED_PAID') {
    throw new Error('Prepaid orders must be Verified/Paid before recording dispatch shipment details.');
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      shipment,
      updatedAt: serverTimestamp(),
    });
    const updated: OrderRecord = {
      ...order,
      shipment,
      updatedAt: nowIso,
    };
    await syncOrderTrackingDocs(updated);
    await writeAuditLog(
      admin.uid,
      admin.email,
      'UPDATE_SHIPMENT',
      'order',
      order.id,
      `Shipment details saved for ${order.orderNumber}: ${shipment.courierName} (${shipment.consignmentNumber}).`,
    );
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function saveOrderInternalNotes(
  order: OrderRecord,
  internalNotes: string,
  admin: { uid: string; email: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      internalNotes: internalNotes.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      admin.uid,
      admin.email,
      'UPDATE_INTERNAL_NOTES',
      'order',
      order.id,
      `Updated internal operations notes for ${order.orderNumber}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function saveProductAndInventory(
  product: Product,
  isNew: boolean,
  admin: { uid: string; email: string },
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', product.id), {
      ...product,
      createdAt: product.createdAt || nowIso,
      updatedAt: nowIso,
    });

    for (const v of product.variants) {
      batch.set(doc(db, 'inventory', v.id), {
        variantId: v.id,
        productId: product.id,
        productName: product.name,
        sku: v.sku,
        sizeLabel: v.sizeLabel,
        stock: Math.max(0, Math.round(v.stock)),
        lowStockThreshold: Math.max(0, Math.round(v.lowStockThreshold || 5)),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(
      admin.uid,
      admin.email,
      isNew ? 'CREATE_PRODUCT' : 'UPDATE_PRODUCT',
      'product',
      product.id,
      `${isNew ? 'Created' : 'Updated'} product "${product.name}" (${product.variants.length} variant(s)).`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function adjustVariantInventory(
  inv: InventoryRecord,
  delta: number,
  reason: string,
  admin: { uid: string; email: string },
): Promise<InventoryRecord> {
  const nextStock = inv.stock + delta;
  if (nextStock < 0) {
    throw new Error('Stock adjustment would result in negative inventory.');
  }
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'inventory', inv.variantId),
      {
        ...inv,
        stock: nextStock,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    const movId = `mov_${generateHighEntropyToken(8)}`;
    batch.set(doc(db, 'inventoryMovements', movId), {
      id: movId,
      variantId: inv.variantId,
      sku: inv.sku,
      productName: inv.productName,
      delta,
      previousStock: inv.stock,
      newStock: nextStock,
      reason: reason.trim() || 'Manual inventory adjustment',
      actorEmail: admin.email,
      createdAt: nowIso,
    });

    await batch.commit();
    await writeAuditLog(
      admin.uid,
      admin.email,
      'ADJUST_INVENTORY',
      'inventory',
      inv.variantId,
      `Adjusted ${inv.sku} (${inv.productName}) by ${delta >= 0 ? `+${delta}` : delta} (${inv.stock} -> ${nextStock}). Reason: ${reason}`,
    );

    return { ...inv, stock: nextStock, updatedAt: nowIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `inventory/${inv.variantId}`);
  }
}

export async function saveCategoryRecord(
  category: Category,
  admin: { uid: string; email: string },
): Promise<void> {
  try {
    await setDoc(doc(db, 'categories', category.id), {
      ...category,
      updatedAt: new Date().toISOString(),
    });
    await writeAuditLog(
      admin.uid,
      admin.email,
      'SAVE_CATEGORY',
      'category',
      category.id,
      `Saved collection "${category.name}" (visible: ${category.isVisible}).`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${category.id}`);
  }
}

export async function saveCouponRecord(
  coupon: Coupon,
  admin: { uid: string; email: string },
): Promise<void> {
  const code = coupon.code.trim().toUpperCase();
  try {
    await setDoc(doc(db, 'coupons', code), {
      ...coupon,
      code,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      admin.uid,
      admin.email,
      'SAVE_COUPON',
      'coupon',
      code,
      `Saved coupon ${code} (${coupon.discountType}: ${coupon.discountValue}).`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coupons/${code}`);
  }
}

export async function deleteCouponRecord(
  code: string,
  admin: { uid: string; email: string },
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', code));
    await writeAuditLog(admin.uid, admin.email, 'DELETE_COUPON', 'coupon', code, `Deleted coupon ${code}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `coupons/${code}`);
  }
}

export async function saveShippingZoneRecord(
  zone: ShippingZone,
  admin: { uid: string; email: string },
): Promise<void> {
  try {
    await setDoc(doc(db, 'shippingZones', zone.id), {
      ...zone,
      updatedAt: new Date().toISOString(),
    });
    await writeAuditLog(
      admin.uid,
      admin.email,
      'SAVE_SHIPPING_ZONE',
      'shippingZone',
      zone.id,
      `Saved shipping zone "${zone.name}" (PKR ${zone.feePkr}, COD: ${zone.codAvailable}).`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shippingZones/${zone.id}`);
  }
}

export async function deleteShippingZoneRecord(
  zoneId: string,
  admin: { uid: string; email: string },
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shippingZones', zoneId));
    await writeAuditLog(
      admin.uid,
      admin.email,
      'DELETE_SHIPPING_ZONE',
      'shippingZone',
      zoneId,
      `Removed shipping zone ${zoneId}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shippingZones/${zoneId}`);
  }
}

export async function saveStoreSettingsRecord(
  settings: StoreSettings,
  admin: { uid: string; email: string },
): Promise<void> {
  try {
    await setDoc(doc(db, 'storeSettings', 'main'), {
      ...settings,
      updatedAt: new Date().toISOString(),
    });
    await writeAuditLog(
      admin.uid,
      admin.email,
      'UPDATE_SETTINGS',
      'storeSettings',
      'main',
      `Updated store settings (recipient: ${settings.paymentRecipientNumber}, max proof: ${settings.maxProofSizeMb}MB).`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeSettings/main');
  }
}

export async function markNotificationRead(notificationId: string, isRead: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}
