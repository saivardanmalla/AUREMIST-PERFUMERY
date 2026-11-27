import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_STORE_SETTINGS } from '../data/seedData.ts';
import { evaluateCoupon, priceCartFromCatalog } from '../lib/commerceLogic.ts';
import { fetchCouponByCode, fetchStorefrontSnapshot } from '../services/firestoreService.ts';
import type {
  CartItem,
  Category,
  Coupon,
  InventoryRecord,
  OrderItemSnapshot,
  Product,
  ShippingZone,
  StoreSettings,
} from '../types/commerce.ts';

const CART_STORAGE_KEY = 'auremist_guest_bag_v1';

interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface StoreContextValue {
  products: Product[];
  categories: Category[];
  inventoryMap: Record<string, InventoryRecord>;
  shippingZones: ShippingZone[];
  settings: StoreSettings;
  isSeededInDb: boolean;
  loading: boolean;
  refreshStorefront: () => Promise<void>;
  cart: CartItem[];
  pricedItems: OrderItemSnapshot[];
  cartErrors: string[];
  subtotalPkr: number;
  cartCount: number;
  appliedCoupon: Coupon | null;
  couponDiscountPkr: number;
  couponMessage: string | null;
  bagOpen: boolean;
  setBagOpen: (open: boolean) => void;
  addToCart: (productId: string, variantId: string, quantity?: number) => { ok: boolean; message: string };
  updateCartQuantity: (productId: string, variantId: string, quantity: number) => void;
  removeFromCart: (productId: string, variantId: string) => void;
  clearCart: () => void;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  removeCoupon: () => void;
  toasts: ToastMessage[];
  pushToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadPersistedCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item.productId === 'string' &&
        typeof item.variantId === 'string' &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [inventoryMap, setInventoryMap] = useState<Record<string, InventoryRecord>>({});
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [isSeededInDb, setIsSeededInDb] = useState(false);
  const [loading, setLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(loadPersistedCart);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const snap = await fetchStorefrontSnapshot();
      setProducts(snap.products);
      setCategories(snap.categories);
      setInventoryMap(snap.inventoryMap);
      setShippingZones(snap.shippingZones);
      setSettings(snap.settings);
      setIsSeededInDb(snap.isSeededInDb);
    } catch (err) {
      console.error('Storefront load failed:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const numericInventoryMap = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(inventoryMap)) {
      out[k] = v.stock;
    }
    return out;
  }, [inventoryMap]);

  const priced = useMemo(
    () => priceCartFromCatalog(cart, products, numericInventoryMap),
    [cart, products, numericInventoryMap],
  );

  const couponEval = useMemo(() => {
    if (!appliedCoupon || priced.items.length === 0) {
      return { valid: false, discountPkr: 0, message: null as string | null };
    }
    const res = evaluateCoupon(appliedCoupon, priced.items, products);
    return { valid: res.valid, discountPkr: res.valid ? res.discountPkr : 0, message: res.message };
  }, [appliedCoupon, priced.items, products]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const addToCart = useCallback(
    (productId: string, variantId: string, quantity = 1) => {
      const product = products.find((p) => p.id === productId && p.isActive);
      const variant = product?.variants.find((v) => v.id === variantId);
      if (!product || !variant) {
        return { ok: false, message: 'Selected fragrance size is unavailable.' };
      }
      const stock = numericInventoryMap[variantId] ?? variant.stock;
      if (stock <= 0) {
        return { ok: false, message: 'This bottle size is currently out of stock.' };
      }

      const existing = cart.find((c) => c.productId === productId && c.variantId === variantId);
      const nextQty = (existing?.quantity || 0) + quantity;
      if (nextQty > stock) {
        const msg = `Only ${stock} bottle(s) available for ${product.name} (${variant.sizeLabel}).`;
        pushToast(msg, 'error');
        return { ok: false, message: msg };
      }
      if (nextQty > 10) {
        const msg = 'Maximum 10 units per bottle size per order.';
        pushToast(msg, 'error');
        return { ok: false, message: msg };
      }

      setCart((prev) => {
        const idx = prev.findIndex((c) => c.productId === productId && c.variantId === variantId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], quantity: nextQty };
          return copy;
        }
        return [...prev, { productId, variantId, quantity }];
      });

      pushToast(`Added ${product.name} (${variant.sizeLabel}) to your bag.`, 'success');
      return { ok: true, message: 'Added to bag.' };
    },
    [cart, numericInventoryMap, products, pushToast],
  );

  const updateCartQuantity = useCallback(
    (productId: string, variantId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) =>
          prev.filter((c) => !(c.productId === productId && c.variantId === variantId)),
        );
        return;
      }
      const product = products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      const stock = numericInventoryMap[variantId] ?? variant?.stock ?? 0;
      const clamped = Math.min(quantity, Math.min(stock, 10));
      if (quantity > stock) {
        pushToast(`Only ${stock} unit(s) available in stock.`, 'error');
      }
      setCart((prev) =>
        prev.map((c) =>
          c.productId === productId && c.variantId === variantId ? { ...c, quantity: clamped } : c,
        ),
      );
    },
    [numericInventoryMap, products, pushToast],
  );

  const removeFromCart = useCallback((productId: string, variantId: string) => {
    setCart((prev) =>
      prev.filter((c) => !(c.productId === productId && c.variantId === variantId)),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const applyCoupon = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) {
        return { ok: false, message: 'Please enter a coupon code.' };
      }
      const coupon = await fetchCouponByCode(code, isSeededInDb);
      const result = evaluateCoupon(coupon, priced.items, products);
      if (!result.valid || !coupon) {
        return { ok: false, message: result.message };
      }
      setAppliedCoupon(coupon);
      pushToast(result.message, 'success');
      return { ok: true, message: result.message };
    },
    [isSeededInDb, priced.items, products, pushToast],
  );

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
    pushToast('Coupon removed.', 'info');
  }, [pushToast]);

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        inventoryMap,
        shippingZones,
        settings,
        isSeededInDb,
        loading,
        refreshStorefront,
        cart,
        pricedItems: priced.items,
        cartErrors: priced.errors,
        subtotalPkr: priced.subtotalPkr,
        cartCount,
        appliedCoupon: couponEval.valid ? appliedCoupon : null,
        couponDiscountPkr: couponEval.discountPkr,
        couponMessage: couponEval.message,
        bagOpen,
        setBagOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        applyCoupon,
        removeCoupon,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
