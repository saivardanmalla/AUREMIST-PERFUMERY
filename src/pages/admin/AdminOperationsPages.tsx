import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { useStore } from '../../context/StoreContext.tsx';
import { ASSET_IMAGES } from '../../data/seedData.ts';
import {
  escapeCsvCell,
  formatPaymentStatusLabel,
  formatPkr,
} from '../../lib/commerceLogic.ts';
import {
  adjustVariantInventory,
  deleteCouponRecord,
  deleteShippingZoneRecord,
  fetchAdminCoupons,
  fetchAdminNotifications,
  fetchAdminOrders,
  fetchAuditLogs,
  fetchInventoryMovements,
  markNotificationRead,
  saveCategoryRecord,
  saveCouponRecord,
  saveShippingZoneRecord,
  saveStoreSettingsRecord,
} from '../../services/firestoreService.ts';
import type {
  AuditLogRecord,
  Category,
  Coupon,
  InventoryMovement,
  OrderRecord,
  OwnerNotification,
  ShippingZone,
  StoreSettings,
} from '../../types/commerce.ts';

/* ---------------- 1. Payment Verification Queue ---------------- */
export function AdminPaymentsPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchAdminOrders().then((list) => {
      setOrders(list.filter((o) => o.paymentMethod === 'OTHER_MANUAL'));
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Manual Payment Verification Queue</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Easypaisa and JazzCash screenshots require independent owner verification before dispatch.
        </p>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-xs text-[#57514C]">Loading payment verification queue...</div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#57514C]">
            No Easypaisa or JazzCash orders awaiting review yet.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Provider & Ref</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Payment Status</th>
                <th className="px-4 py-3 font-medium">Reviewed By</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DDD0]">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#F7F3EB]">
                  <td className="px-4 py-3 font-mono font-medium">{ord.orderNumber}</td>
                  <td className="px-4 py-3">
                    <div>{ord.paymentProvider}</div>
                    <div className="font-mono text-[#57514C]">
                      {ord.paymentReference || 'No reference entered'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {ord.customer.fullName} ({ord.customer.phone})
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold">
                    {formatPkr(ord.grandTotalPkr)}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#422638]">
                    {formatPaymentStatusLabel(ord.paymentStatus)}
                  </td>
                  <td className="px-4 py-3 text-[#57514C]">
                    {ord.paymentReviewedBy || 'Pending review'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/admin/orders/${ord.id}`}
                      className="px-3 py-1.5 bg-[#422638] text-[#FFFCF7] font-medium hover:bg-[#331C2B] whitespace-nowrap"
                    >
                      Inspect Proof
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ---------------- 2. Inventory Management ---------------- */
export function AdminInventoryPage() {
  const { inventoryMap, refreshStorefront, pushToast } = useStore();
  const { user } = useAuth();
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [deltas, setDeltas] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMovements = async () => {
    setMovements(await fetchInventoryMovements());
  };

  useEffect(() => {
    void loadMovements();
  }, []);

  const inventoryList = useMemo(
    () => Object.values(inventoryMap).sort((a, b) => a.stock - b.stock),
    [inventoryMap],
  );

  const handleAdjust = async (variantId: string) => {
    const record = inventoryMap[variantId];
    const delta = parseInt(deltas[variantId] || '0', 10);
    if (!record || !user || !Number.isInteger(delta) || delta === 0) return;

    setBusyId(variantId);
    try {
      await adjustVariantInventory(
        record,
        delta,
        reasons[variantId] || 'Manual stock adjustment',
        { uid: user.uid, email: user.email || 'owner' },
      );
      setDeltas((p) => ({ ...p, [variantId]: '' }));
      setReasons((p) => ({ ...p, [variantId]: '' }));
      await Promise.all([refreshStorefront(), loadMovements()]);
      pushToast(`Stock updated for ${record.sku}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Stock adjustment failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Variant Inventory & Stock Movements</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Adjust stock levels safely (negative stock is blocked). Cancelled orders automatically
          restore inventory.
        </p>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
            <tr>
              <th className="px-4 py-3 font-medium">SKU</th>
              <th className="px-4 py-3 font-medium">Fragrance & Size</th>
              <th className="px-4 py-3 text-right font-medium">Stock</th>
              <th className="px-4 py-3 text-right font-medium">Threshold</th>
              <th className="px-4 py-3 font-medium">Adjustment (+/-)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {inventoryList.map((inv) => (
              <tr key={inv.variantId}>
                <td className="px-4 py-3 font-mono">{inv.sku}</td>
                <td className="px-4 py-3 font-medium">
                  {inv.productName} ({inv.sizeLabel})
                </td>
                <td
                  className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                    inv.stock === 0
                      ? 'text-[#991B1B]'
                      : inv.stock <= inv.lowStockThreshold
                        ? 'text-[#7A6338]'
                        : 'text-[#252321]'
                  }`}
                >
                  {inv.stock}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[#57514C]">
                  {inv.lowStockThreshold}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      placeholder="+5 / -2"
                      value={deltas[inv.variantId] || ''}
                      onChange={(e) =>
                        setDeltas((p) => ({ ...p, [inv.variantId]: e.target.value }))
                      }
                      className="w-20 bg-[#F7F3EB] border border-[#D4C7B4] px-2 py-1 font-mono"
                    />
                    <input
                      type="text"
                      placeholder="Reason"
                      value={reasons[inv.variantId] || ''}
                      onChange={(e) =>
                        setReasons((p) => ({ ...p, [inv.variantId]: e.target.value }))
                      }
                      className="w-40 bg-[#F7F3EB] border border-[#D4C7B4] px-2 py-1"
                    />
                    <button
                      type="button"
                      disabled={busyId === inv.variantId}
                      onClick={() => void handleAdjust(inv.variantId)}
                      className="px-3 py-1 bg-[#422638] text-[#FFFCF7] font-medium hover:bg-[#331C2B]"
                    >
                      Apply
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stock Movement Log */}
      <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#252321]">Recent Stock Movements</h2>
        {movements.length === 0 ? (
          <p className="text-xs text-[#57514C]">No stock movements logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6DDD0] text-[#57514C]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Timestamp</th>
                  <th className="py-2 pr-3 font-medium">SKU</th>
                  <th className="py-2 pr-3 font-medium">Delta</th>
                  <th className="py-2 pr-3 font-medium">Stock</th>
                  <th className="py-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0]">
                {movements.slice(0, 20).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 font-mono text-[#57514C]">
                      {new Date(m.createdAt).toLocaleString('en-PK')}
                    </td>
                    <td className="py-2 pr-3 font-mono">{m.sku}</td>
                    <td
                      className={`py-2 pr-3 font-mono font-semibold ${
                        m.delta >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                      }`}
                    >
                      {m.delta >= 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {m.previousStock} → {m.newStock}
                    </td>
                    <td className="py-2">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------------- 3. Categories / Collections ---------------- */
export function AdminCategoriesPage() {
  const { categories, refreshStorefront, pushToast } = useStore();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    const cleanSlug =
      (slug.trim() || name.trim()).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const rec: Category = {
      id: `cat-${cleanSlug}`,
      slug: cleanSlug,
      name: name.trim(),
      description: description.trim(),
      imageUrl: ASSET_IMAGES.heroCampaign,
      isVisible: true,
      featuredOrder: categories.length + 1,
    };
    await saveCategoryRecord(rec, { uid: user.uid, email: user.email || 'owner' });
    await refreshStorefront();
    setName('');
    setSlug('');
    setDescription('');
    pushToast(`Collection "${rec.name}" created.`, 'success');
  };

  const toggleVisibility = async (cat: Category) => {
    if (!user) return;
    await saveCategoryRecord(
      { ...cat, isVisible: !cat.isVisible },
      { uid: user.uid, email: user.email || 'owner' },
    );
    await refreshStorefront();
    pushToast(`Collection "${cat.name}" visibility updated.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Curated Collections</h1>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-[#FFFCF7] border border-[#E6DDD0] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end"
      >
        <div>
          <label className="block text-[#57514C] mb-1">Collection Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Winter Reserve"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="winter-reserve"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 font-mono"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief editorial line"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-[#422638] text-[#FFFCF7] font-medium"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Collection</span>
        </button>
      </form>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Slug</th>
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Visibility</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="px-4 py-3 font-medium">{cat.name}</td>
                <td className="px-4 py-3 font-mono text-[#57514C]">/collections/{cat.slug}</td>
                <td className="px-4 py-3 text-[#57514C]">{cat.description}</td>
                <td className="px-4 py-3">{cat.isVisible ? 'Visible' : 'Hidden'}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => void toggleVisibility(cat)}
                    className="text-[#422638] underline"
                  >
                    {cat.isVisible ? 'Hide' : 'Show'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- 4. Coupons Management ---------------- */
export function AdminCouponsPage() {
  const { user } = useAuth();
  const { pushToast } = useStore();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_PKR'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState(10);
  const [minOrderPkr, setMinOrderPkr] = useState(8000);
  const [maxDiscountPkr, setMaxDiscountPkr] = useState(3000);
  const [usageLimit, setUsageLimit] = useState(100);
  const [expiresAt, setExpiresAt] = useState('2027-12-31');

  const load = async () => {
    setCoupons(await fetchAdminCoupons());
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !code.trim()) return;
    const rec: Coupon = {
      code: code.trim().toUpperCase(),
      description: description.trim() || 'Promotional coupon',
      discountType,
      discountValue: Math.round(discountValue),
      minOrderPkr: Math.round(minOrderPkr),
      maxDiscountPkr: Math.round(maxDiscountPkr),
      usageLimit: Math.round(usageLimit),
      usedCount: 0,
      startsAt: new Date().toISOString(),
      expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59.000Z`).toISOString() : undefined,
      restrictedCategorySlugs: [],
      isActive: true,
      isDemo: false,
    };
    await saveCouponRecord(rec, { uid: user.uid, email: user.email || 'owner' });
    setCode('');
    setDescription('');
    await load();
    pushToast(`Coupon ${rec.code} saved.`, 'success');
  };

  const toggleActive = async (c: Coupon) => {
    if (!user) return;
    await saveCouponRecord(
      { ...c, isActive: !c.isActive },
      { uid: user.uid, email: user.email || 'owner' },
    );
    await load();
  };

  const handleDelete = async (couponCode: string) => {
    if (!user) return;
    await deleteCouponRecord(couponCode, { uid: user.uid, email: user.email || 'owner' });
    await load();
    pushToast(`Coupon ${couponCode} removed.`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Coupons & Promotions</h1>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[#FFFCF7] border border-[#E6DDD0] p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs items-end"
      >
        <div>
          <label className="block text-[#57514C] mb-1">Code *</label>
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="WINTER15"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 font-mono uppercase"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Type</label>
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED_PKR')}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          >
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED_PKR">Fixed (PKR)</option>
          </select>
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Value</label>
          <input
            type="number"
            min={1}
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Min Order (PKR)</label>
          <input
            type="number"
            min={0}
            value={minOrderPkr}
            onChange={(e) => setMinOrderPkr(Number(e.target.value))}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Max Cap (PKR)</label>
          <input
            type="number"
            min={0}
            value={maxDiscountPkr}
            onChange={(e) => setMaxDiscountPkr(Number(e.target.value))}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Usage Limit</label>
          <input
            type="number"
            min={0}
            value={usageLimit}
            onChange={(e) => setUsageLimit(Number(e.target.value))}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Expires</label>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <button type="submit" className="py-2 px-4 bg-[#422638] text-[#FFFCF7] font-medium">
          Save Coupon
        </button>
      </form>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
            <tr>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Discount</th>
              <th className="px-4 py-3 font-medium">Min Order</th>
              <th className="px-4 py-3 font-medium">Usage</th>
              <th className="px-4 py-3 font-medium">Expires</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {coupons.map((c) => (
              <tr key={c.code}>
                <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                <td className="px-4 py-3 tabular-nums">
                  {c.discountType === 'PERCENTAGE'
                    ? `${c.discountValue}% (cap ${formatPkr(c.maxDiscountPkr)})`
                    : formatPkr(c.discountValue)}
                </td>
                <td className="px-4 py-3 tabular-nums">{formatPkr(c.minOrderPkr)}</td>
                <td className="px-4 py-3 font-mono">
                  {c.usedCount} / {c.usageLimit || '∞'}
                </td>
                <td className="px-4 py-3 font-mono text-[#57514C]">
                  {c.expiresAt ? c.expiresAt.slice(0, 10) : '—'}
                </td>
                <td className="px-4 py-3">{c.isActive ? 'Active' : 'Inactive'}</td>
                <td className="px-4 py-3 text-right space-x-3">
                  <button
                    type="button"
                    onClick={() => void toggleActive(c)}
                    className="text-[#422638] underline"
                  >
                    {c.isActive ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c.code)}
                    aria-label={`Delete ${c.code}`}
                    className="text-[#991B1B]"
                  >
                    <Trash2 className="w-3.5 h-3.5 inline" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- 5. Shipping Zones ---------------- */
export function AdminShippingPage() {
  const { shippingZones, refreshStorefront, pushToast } = useStore();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [province, setProvince] = useState('Punjab');
  const [cities, setCities] = useState('');
  const [feePkr, setFeePkr] = useState(300);
  const [freeThresholdPkr, setFreeThresholdPkr] = useState(15000);
  const [codAvailable, setCodAvailable] = useState(true);
  const [deliveryWindow, setDeliveryWindow] = useState('2–4 business days');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !cities.trim()) return;
    const zone: ShippingZone = {
      id: `zone-${Date.now()}`,
      name: name.trim(),
      province: province.trim(),
      cities: cities.split(',').map((c) => c.trim()).filter(Boolean),
      excludedAreas: [],
      feePkr: Math.max(0, Math.round(feePkr)),
      freeThresholdPkr: Math.max(0, Math.round(freeThresholdPkr)),
      codAvailable,
      dispatchEstimate: 'Dispatch within 1–2 business days',
      deliveryWindow: deliveryWindow.trim(),
      isActive: true,
      isDemo: false,
    };
    await saveShippingZoneRecord(zone, { uid: user.uid, email: user.email || 'owner' });
    await refreshStorefront();
    setName('');
    setCities('');
    pushToast(`Shipping zone "${zone.name}" saved.`, 'success');
  };

  const toggleCod = async (z: ShippingZone) => {
    if (!user) return;
    await saveShippingZoneRecord(
      { ...z, codAvailable: !z.codAvailable },
      { uid: user.uid, email: user.email || 'owner' },
    );
    await refreshStorefront();
  };

  const removeZone = async (id: string) => {
    if (!user) return;
    await deleteShippingZoneRecord(id, { uid: user.uid, email: user.email || 'owner' });
    await refreshStorefront();
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Pakistan Shipping Zones & Fees</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Configure supported provinces, cities, delivery charges, free thresholds, and COD
          availability.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-[#FFFCF7] border border-[#E6DDD0] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end"
      >
        <div>
          <label className="block text-[#57514C] mb-1">Zone Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. South Punjab"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Province *</label>
          <input
            type="text"
            required
            value={province}
            onChange={(e) => setProvince(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Cities (comma-separated) *</label>
          <input
            type="text"
            required
            value={cities}
            onChange={(e) => setCities(e.target.value)}
            placeholder="Multan, Bahawalpur"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Delivery Fee (PKR)</label>
          <input
            type="number"
            min={0}
            value={feePkr}
            onChange={(e) => setFeePkr(Number(e.target.value))}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Free Threshold (PKR)</label>
          <input
            type="number"
            min={0}
            value={freeThresholdPkr}
            onChange={(e) => setFreeThresholdPkr(Number(e.target.value))}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={codAvailable}
              onChange={(e) => setCodAvailable(e.target.checked)}
            />
            <span>COD Enabled</span>
          </label>
          <button type="submit" className="py-2 px-4 bg-[#422638] text-[#FFFCF7] font-medium">
            Add Zone
          </button>
        </div>
      </form>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
            <tr>
              <th className="px-4 py-3 font-medium">Zone</th>
              <th className="px-4 py-3 font-medium">Province</th>
              <th className="px-4 py-3 font-medium">Cities</th>
              <th className="px-4 py-3 text-right font-medium">Fee</th>
              <th className="px-4 py-3 font-medium">COD</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {shippingZones.map((z) => (
              <tr key={z.id}>
                <td className="px-4 py-3 font-medium">{z.name}</td>
                <td className="px-4 py-3">{z.province}</td>
                <td className="px-4 py-3 text-[#57514C]">{z.cities.join(', ')}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatPkr(z.feePkr)}</td>
                <td className="px-4 py-3">{z.codAvailable ? 'Allowed' : 'Prepaid Only'}</td>
                <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => void toggleCod(z)}
                    className="text-[#422638] underline"
                  >
                    Toggle COD
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeZone(z.id)}
                    aria-label={`Remove ${z.name}`}
                    className="text-[#991B1B]"
                  >
                    <Trash2 className="w-3.5 h-3.5 inline" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- 6. Owner Notifications Inbox ---------------- */
export function AdminNotificationsPage() {
  const { refreshNotifications } = useOutletContext<{ refreshNotifications: () => Promise<void> }>();
  const [items, setItems] = useState<OwnerNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const list = await fetchAdminNotifications();
    setItems(list);
    setLoading(false);
    await refreshNotifications();
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleRead = async (n: OwnerNotification) => {
    await markNotificationRead(n.id, !n.isRead);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">New-Order Notifications</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Persistent alerts generated atomically whenever a customer order commits to Firestore.
        </p>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] divide-y divide-[#E6DDD0]">
        {loading ? (
          <div className="p-8 text-xs text-[#57514C]">Loading inbox...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#57514C]">
            No order notifications yet.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                n.isRead ? 'opacity-70' : 'bg-[#FAF6EE]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-medium text-[#252321]">
                  <span>{n.title}</span>
                  {!n.isRead && (
                    <span className="text-[11px] font-mono text-[#422638] uppercase">Unread</span>
                  )}
                </div>
                <p className="text-xs text-[#57514C]">{n.message}</p>
                <p className="text-[11px] font-mono text-[#7A6338]">
                  {new Date(n.createdAt).toLocaleString('en-PK')}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 text-xs">
                <Link
                  to={`/admin/orders/${n.orderId}`}
                  className="px-3.5 py-2 bg-[#422638] text-[#FFFCF7] font-medium hover:bg-[#331C2B]"
                >
                  Open Order
                </Link>
                <button
                  type="button"
                  onClick={() => void toggleRead(n)}
                  className="px-3 py-2 border border-[#D4C7B4] text-[#252321] hover:bg-[#F7F3EB]"
                >
                  {n.isRead ? 'Mark Unread' : 'Mark Read'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------------- 7. Reports & Formula-Safe CSV Export ---------------- */
export function AdminReportsPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchAdminOrders().then((list) => {
      setOrders(list);
      setLoading(false);
    });
  }, []);

  const exportCsv = () => {
    // Strictly exclude passwords, payment proof IDs/files, full street addresses, and internal notes
    const headers = [
      'OrderNumber',
      'DateISO',
      'City',
      'Province',
      'PaymentMethod',
      'PaymentProvider',
      'PaymentStatus',
      'FulfilmentStatus',
      'SubtotalPKR',
      'DiscountPKR',
      'ShippingPKR',
      'GrandTotalPKR',
      'IsDemo',
    ];
    const rows = orders.map((o) =>
      [
        o.orderNumber,
        o.createdAt,
        o.customer.city,
        o.customer.province,
        o.paymentMethod,
        o.paymentProvider,
        o.paymentStatus,
        o.fulfilmentStatus,
        o.subtotalPkr,
        o.discountPkr,
        o.shippingFeePkr,
        o.grandTotalPkr,
        o.isDemo ? 'YES' : 'NO',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `auremist-orders-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const codOrders = orders.filter((o) => o.paymentMethod === 'COD');
  const manualOrders = orders.filter((o) => o.paymentMethod === 'OTHER_MANUAL');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E6DDD0]">
        <div>
          <h1 className="font-serif text-3xl text-[#252321]">Reports & Restricted Exports</h1>
          <p className="text-xs text-[#57514C] mt-1">
            CSV exports neutralize spreadsheet formula injection and exclude payment proof files and
            street-level customer PII.
          </p>
        </div>
        <button
          type="button"
          disabled={orders.length === 0}
          onClick={exportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Safe CSV ({orders.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-xs text-[#57514C]">Computing database report...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-2 text-sm">
            <h2 className="font-serif text-2xl text-[#252321]">Cash on Delivery Summary</h2>
            <p className="text-xs text-[#57514C]">Orders: {codOrders.length}</p>
            <p className="text-lg font-semibold tabular-nums">
              {formatPkr(codOrders.reduce((s, o) => s + o.grandTotalPkr, 0))}
            </p>
          </div>
          <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-2 text-sm">
            <h2 className="font-serif text-2xl text-[#252321]">
              Easypaisa & JazzCash Summary
            </h2>
            <p className="text-xs text-[#57514C]">
              Orders: {manualOrders.length} · Verified:{' '}
              {manualOrders.filter((o) => o.paymentStatus === 'VERIFIED_PAID').length}
            </p>
            <p className="text-lg font-semibold tabular-nums">
              {formatPkr(manualOrders.reduce((s, o) => s + o.grandTotalPkr, 0))}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- 8. Store Settings ---------------- */
export function AdminSettingsPage() {
  const { settings, refreshStorefront, pushToast } = useStore();
  const { user } = useAuth();
  const [form, setForm] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await saveStoreSettingsRecord(
        {
          ...form,
          maxProofSizeMb: Math.min(Math.max(Number(form.maxProofSizeMb) || 5, 1), 15),
        },
        { uid: user.uid, email: user.email || 'owner' },
      );
      await refreshStorefront();
      pushToast('Store settings saved to Firestore.', 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Store & Payment Settings</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Recipient mobile wallet number and transfer instructions are served dynamically to
          checkout.
        </p>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[#57514C] mb-1">Store Name</label>
            <input
              type="text"
              required
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[#57514C] mb-1">Tagline</label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[#57514C] mb-1">
              Easypaisa / JazzCash Recipient Number *
            </label>
            <input
              type="text"
              required
              value={form.paymentRecipientNumber}
              onChange={(e) => setForm({ ...form, paymentRecipientNumber: e.target.value })}
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block text-[#57514C] mb-1">Account Title</label>
            <input
              type="text"
              value={form.paymentAccountTitle}
              onChange={(e) => setForm({ ...form, paymentAccountTitle: e.target.value })}
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[#57514C] mb-1">Max Screenshot Size (MB)</label>
            <input
              type="number"
              min={1}
              max={15}
              value={form.maxProofSizeMb}
              onChange={(e) => setForm({ ...form, maxProofSizeMb: Number(e.target.value) })}
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#57514C] mb-1">Support Email</label>
            <input
              type="email"
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
            />
          </div>
        </div>

        <div>
          <label className="block text-[#57514C] mb-1">Announcement Bar Text</label>
          <input
            type="text"
            value={form.announcementText}
            onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-[#57514C] mb-1">Easypaisa Instructions</label>
          <textarea
            rows={2}
            value={form.easypaisaInstructions}
            onChange={(e) => setForm({ ...form, easypaisaInstructions: e.target.value })}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-[#57514C] mb-1">JazzCash Instructions</label>
          <textarea
            rows={2}
            value={form.jazzcashInstructions}
            onChange={(e) => setForm({ ...form, jazzcashInstructions: e.target.value })}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium hover:bg-[#331C2B]"
      >
        {saving ? 'Saving Settings...' : 'Save Settings'}
      </button>
    </form>
  );
}

/* ---------------- 9. Audit Logs ---------------- */
export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchAuditLogs().then((list) => {
      setLogs(list);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Security & Operations Audit Logs</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Immutable log of administrative payment reviews, status transitions, inventory adjustments,
          and configuration updates.
        </p>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-xs text-[#57514C]">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-xs text-[#57514C]">No audit records logged yet.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Entity</th>
                <th className="px-4 py-3 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DDD0]">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-[#57514C] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('en-PK')}
                  </td>
                  <td className="px-4 py-3 font-mono">{log.actorEmail}</td>
                  <td className="px-4 py-3 font-mono font-medium text-[#422638]">{log.action}</td>
                  <td className="px-4 py-3 font-mono text-[#57514C]">
                    {log.entityType}:{log.entityId}
                  </td>
                  <td className="px-4 py-3">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
