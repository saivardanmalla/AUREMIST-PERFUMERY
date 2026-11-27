import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPaymentStatusLabel, formatPkr } from '../../lib/commerceLogic.ts';
import { fetchAdminOrders } from '../../services/firestoreService.ts';
import type { OrderRecord } from '../../types/commerce.ts';

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [fulfilmentFilter, setFulfilmentFilter] = useState('all');

  useEffect(() => {
    const load = async () => {
      try {
        setOrders(await fetchAdminOrders());
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (paymentMethodFilter !== 'all' && o.paymentMethod !== paymentMethodFilter) return false;
      if (paymentStatusFilter !== 'all' && o.paymentStatus !== paymentStatusFilter) return false;
      if (fulfilmentFilter !== 'all' && o.fulfilmentStatus !== fulfilmentFilter) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customer.fullName} ${o.customer.phone} ${o.customer.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fulfilmentFilter, orders, paymentMethodFilter, paymentStatusFilter, search]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">Orders Management</h1>
        <p className="text-xs text-[#57514C] mt-1">
          Search by order number, customer name, or mobile number. Click any order to inspect
          snapshots, review private payment proofs, or update dispatch status.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#57514C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, name, or mobile..."
            className="w-full pl-9 pr-3 py-2 bg-[#F7F3EB] border border-[#D4C7B4] text-xs"
          />
        </div>

        <select
          value={paymentMethodFilter}
          onChange={(e) => setPaymentMethodFilter(e.target.value)}
          className="bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
        >
          <option value="all">All Payment Methods</option>
          <option value="COD">Cash on Delivery</option>
          <option value="OTHER_MANUAL">Easypaisa / JazzCash</option>
        </select>

        <select
          value={paymentStatusFilter}
          onChange={(e) => setPaymentStatusFilter(e.target.value)}
          className="bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
        >
          <option value="all">All Payment Statuses</option>
          <option value="AWAITING_VERIFICATION">Awaiting Verification</option>
          <option value="NEEDS_REVIEW">Needs Review</option>
          <option value="VERIFIED_PAID">Verified / Paid</option>
          <option value="REJECTED">Rejected</option>
          <option value="COD_PAYMENT_DUE">COD Payment Due</option>
          <option value="COD_COLLECTED">COD Collected</option>
        </select>

        <select
          value={fulfilmentFilter}
          onChange={(e) => setFulfilmentFilter(e.target.value)}
          className="bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
        >
          <option value="all">All Fulfilment Statuses</option>
          {[
            'Order Received',
            'Payment Pending Verification',
            'Confirmed',
            'Processing',
            'Packed',
            'Ready to Dispatch',
            'Shipped',
            'Out for Delivery',
            'Delivered',
            'Delivery Failed',
            'Returned',
            'Cancelled',
          ].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-sm text-[#57514C]">Loading orders...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#57514C]">
            No orders match your current filters.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
              <tr>
                <th className="px-4 py-3 font-medium">Order Number</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Payment Method</th>
                <th className="px-4 py-3 font-medium">Payment Status</th>
                <th className="px-4 py-3 font-medium">Fulfilment</th>
                <th className="px-4 py-3 text-right font-medium">Total (PKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DDD0]">
              {filtered.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#F7F3EB]">
                  <td className="px-4 py-3 font-mono">
                    <Link
                      to={`/admin/orders/${ord.id}`}
                      className="text-[#422638] font-medium underline"
                    >
                      {ord.orderNumber}
                    </Link>
                    {ord.isDemo && <span className="ml-2 text-[10px] text-[#7A6338]">DEMO</span>}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#57514C]">
                    {new Date(ord.createdAt).toLocaleDateString('en-PK')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#252321]">{ord.customer.fullName}</div>
                    <div className="text-[#57514C] font-mono">
                      {ord.customer.phone} · {ord.customer.city}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {ord.paymentProvider === 'COD' ? 'Cash on Delivery' : ord.paymentProvider}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#422638]">
                    {formatPaymentStatusLabel(ord.paymentStatus)}
                  </td>
                  <td className="px-4 py-3">{ord.fulfilmentStatus}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold">
                    {formatPkr(ord.grandTotalPkr)}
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
