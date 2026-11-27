import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStore } from '../../context/StoreContext.tsx';
import { formatPaymentStatusLabel, formatPkr } from '../../lib/commerceLogic.ts';
import {
  fetchAdminNotifications,
  fetchAdminOrders,
} from '../../services/firestoreService.ts';
import type { OrderRecord, OwnerNotification } from '../../types/commerce.ts';

type RangeKey = '7d' | '30d' | 'all';

export function AdminDashboardPage() {
  const { inventoryMap } = useStore();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [notifications, setNotifications] = useState<OwnerNotification[]>([]);
  const [range, setRange] = useState<RangeKey>('30d');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [ordList, notifList] = await Promise.all([
          fetchAdminOrders(),
          fetchAdminNotifications(),
        ]);
        setOrders(ordList);
        setNotifications(notifList);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const filteredOrders = useMemo(() => {
    if (range === 'all') return orders;
    const days = range === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 86400 * 1000;
    return orders.filter((o) => new Date(o.createdAt).getTime() >= cutoff);
  }, [orders, range]);

  const metrics = useMemo(() => {
    const nonCancelled = filteredOrders.filter((o) => o.fulfilmentStatus !== 'Cancelled');
    const verifiedRevenuePkr = filteredOrders
      .filter((o) => o.paymentStatus === 'VERIFIED_PAID' || o.paymentStatus === 'COD_COLLECTED')
      .reduce((sum, o) => sum + o.grandTotalPkr, 0);
    const grossBookedPkr = nonCancelled.reduce((sum, o) => sum + o.grandTotalPkr, 0);
    const aovPkr = nonCancelled.length > 0 ? Math.round(grossBookedPkr / nonCancelled.length) : 0;

    return {
      totalOrders: filteredOrders.length,
      unreadNotifications: notifications.filter((n) => !n.isRead).length,
      verifiedRevenuePkr,
      grossBookedPkr,
      aovPkr,
      pendingVerification: filteredOrders.filter(
        (o) => o.paymentStatus === 'AWAITING_VERIFICATION' || o.paymentStatus === 'NEEDS_REVIEW',
      ).length,
      processing: filteredOrders.filter((o) =>
        ['Confirmed', 'Processing', 'Packed', 'Ready to Dispatch', 'Shipped', 'Out for Delivery'].includes(
          o.fulfilmentStatus,
        ),
      ).length,
      delivered: filteredOrders.filter((o) => o.fulfilmentStatus === 'Delivered').length,
      cancelled: filteredOrders.filter((o) => o.fulfilmentStatus === 'Cancelled').length,
      demoOrders: filteredOrders.filter((o) => o.isDemo).length,
      realOrders: filteredOrders.filter((o) => !o.isDemo).length,
    };
  }, [filteredOrders, notifications]);

  const chartData = useMemo(() => {
    const map = new Map<string, { day: string; orders: number; revenuePkr: number }>();
    for (const o of filteredOrders) {
      if (o.fulfilmentStatus === 'Cancelled') continue;
      const day = o.createdAt.slice(0, 10);
      const curr = map.get(day) || { day, orders: 0, revenuePkr: 0 };
      curr.orders += 1;
      curr.revenuePkr += o.grandTotalPkr;
      map.set(day, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [filteredOrders]);

  const bestSellers = useMemo(() => {
    const counts = new Map<string, { name: string; sku: string; units: number; revenuePkr: number }>();
    for (const o of filteredOrders) {
      if (o.fulfilmentStatus === 'Cancelled') continue;
      for (const item of o.items) {
        const curr = counts.get(item.sku) || {
          name: `${item.productName} (${item.sizeLabel})`,
          sku: item.sku,
          units: 0,
          revenuePkr: 0,
        };
        curr.units += item.quantity;
        curr.revenuePkr += item.lineTotalPkr;
        counts.set(item.sku, curr);
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 5);
  }, [filteredOrders]);

  const lowStockItems = useMemo(
    () =>
      Object.values(inventoryMap)
        .filter((inv) => inv.stock <= inv.lowStockThreshold)
        .sort((a, b) => a.stock - b.stock),
    [inventoryMap],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6DDD0]">
        <div>
          <h1 className="font-serif text-3xl text-[#252321]">Operations Overview</h1>
          <p className="text-xs text-[#57514C] mt-1">
            Live figures computed strictly from saved Firestore orders. Demonstration orders:{' '}
            <span className="font-mono font-medium">{metrics.demoOrders}</span> · Live commercial
            orders: <span className="font-mono font-medium">{metrics.realOrders}</span>
          </p>
        </div>
        <div className="inline-flex border border-[#D4C7B4] bg-[#FFFCF7]">
          {(['7d', '30d', 'all'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
                range === key
                  ? 'bg-[#422638] text-[#FFFCF7]'
                  : 'text-[#57514C] hover:text-[#252321]'
              }`}
            >
              {key === '7d' ? 'Last 7 Days' : key === '30d' ? 'Last 30 Days' : 'All Time'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip — flat single-elevation, tabular numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-5">
          <p className="text-xs text-[#57514C]">Total Orders</p>
          <p className="text-2xl font-semibold tabular-nums text-[#252321] mt-1">
            {loading ? '—' : metrics.totalOrders}
          </p>
          <p className="text-xs text-[#57514C] mt-1 tabular-nums">
            {metrics.unreadNotifications} unread alert(s)
          </p>
        </div>

        <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-5">
          <p className="text-xs text-[#57514C]">Booked Revenue (Excl. Cancelled)</p>
          <p className="text-2xl font-semibold tabular-nums text-[#252321] mt-1">
            {loading ? '—' : formatPkr(metrics.grossBookedPkr)}
          </p>
          <p className="text-xs text-[#57514C] mt-1 tabular-nums">
            Verified / Collected: {formatPkr(metrics.verifiedRevenuePkr)}
          </p>
        </div>

        <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-5">
          <p className="text-xs text-[#57514C]">Pending Payment Verification</p>
          <p className="text-2xl font-semibold tabular-nums text-[#422638] mt-1">
            {loading ? '—' : metrics.pendingVerification}
          </p>
          <Link to="/admin/payments" className="text-xs text-[#422638] underline mt-1 inline-block">
            Review Payment Queue
          </Link>
        </div>

        <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-5">
          <p className="text-xs text-[#57514C]">Average Order Value</p>
          <p className="text-2xl font-semibold tabular-nums text-[#252321] mt-1">
            {loading ? '—' : formatPkr(metrics.aovPkr)}
          </p>
          <p className="text-xs text-[#57514C] mt-1 tabular-nums">
            Active: {metrics.processing} · Delivered: {metrics.delivered} · Cancelled:{' '}
            {metrics.cancelled}
          </p>
        </div>
      </div>

      {/* Revenue Chart & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#252321]">Order Value Trend (PKR)</h2>
            <span className="text-xs text-[#57514C]">Actual saved orders</span>
          </div>
          {chartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[#57514C] border border-dashed border-[#E6DDD0]">
              No non-cancelled orders in this date range yet. Place a test order from checkout to
              populate live metrics.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#57514C' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#57514C' }} />
                  <Tooltip
                    formatter={(value) => formatPkr(Number(value))}
                    contentStyle={{
                      backgroundColor: '#FFFCF7',
                      borderColor: '#D4C7B4',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="revenuePkr" fill="#422638" name="Revenue (PKR)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#252321]">Low-Stock Variants</h2>
            <Link to="/admin/inventory" className="text-xs text-[#422638] underline">
              Manage Stock
            </Link>
          </div>
          {lowStockItems.length === 0 ? (
            <p className="text-sm text-[#57514C]">All variants are above low-stock thresholds.</p>
          ) : (
            <div className="divide-y divide-[#E6DDD0]">
              {lowStockItems.slice(0, 6).map((item) => (
                <div
                  key={item.variantId}
                  className="py-2.5 flex items-center justify-between text-xs gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#252321] truncate">
                      {item.productName} ({item.sizeLabel})
                    </p>
                    <p className="font-mono text-[#57514C]">{item.sku}</p>
                  </div>
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      item.stock === 0 ? 'text-[#991B1B]' : 'text-[#7A6338]'
                    }`}
                  >
                    {item.stock === 0 ? 'OUT OF STOCK' : `${item.stock} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders & Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#252321]">Recent Orders</h2>
            <Link to="/admin/orders" className="text-xs text-[#422638] underline">
              All Orders
            </Link>
          </div>
          {filteredOrders.length === 0 ? (
            <p className="text-sm text-[#57514C]">No orders recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6DDD0] text-[#57514C]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Order</th>
                    <th className="py-2 pr-3 font-medium">Customer</th>
                    <th className="py-2 pr-3 font-medium">Payment</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DDD0]">
                  {filteredOrders.slice(0, 6).map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#F7F3EB]">
                      <td className="py-2.5 pr-3 font-mono">
                        <Link to={`/admin/orders/${ord.id}`} className="text-[#422638] underline">
                          {ord.orderNumber}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3">
                        {ord.customer.fullName} · {ord.customer.city}
                      </td>
                      <td className="py-2.5 pr-3">
                        {ord.paymentProvider} ({formatPaymentStatusLabel(ord.paymentStatus)})
                      </td>
                      <td className="py-2.5 pr-3">{ord.fulfilmentStatus}</td>
                      <td className="py-2.5 text-right tabular-nums font-medium">
                        {formatPkr(ord.grandTotalPkr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
          <h2 className="font-serif text-2xl text-[#252321]">Best-Selling Fragrances</h2>
          {bestSellers.length === 0 ? (
            <p className="text-sm text-[#57514C]">
              Sales rankings appear automatically from saved order records.
            </p>
          ) : (
            <div className="divide-y divide-[#E6DDD0] text-xs">
              {bestSellers.map((item) => (
                <div key={item.sku} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#252321] truncate">{item.name}</p>
                    <p className="font-mono text-[#57514C]">{item.sku}</p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-semibold text-[#252321]">{item.units} unit(s)</p>
                    <p className="text-[#57514C]">{formatPkr(item.revenuePkr)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
