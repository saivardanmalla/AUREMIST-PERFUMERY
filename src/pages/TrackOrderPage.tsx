import React, { useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { formatPaymentStatusLabel, formatPkr } from '../lib/commerceLogic.ts';
import { lookupCustomerOrder } from '../services/firestoreService.ts';
import type { OrderTrackingSnapshot } from '../types/commerce.ts';

export function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [verificationFactor, setVerificationFactor] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<OrderTrackingSnapshot | null>(null);

  useDocumentMeta({
    title: 'Track Your Order — AUREMIST Perfumery',
    description:
      'Securely verify your AUREMIST Perfumery order status, payment verification state, and dispatch details.',
  });

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTracking(null);

    if (!orderNumber.trim() || !verificationFactor.trim()) {
      setError(
        'Both your Order Number and your checkout mobile number (or private Order Access Token) are required.',
      );
      return;
    }

    setLoading(true);
    try {
      const result = await lookupCustomerOrder(orderNumber, verificationFactor);
      if (!result) {
        setError(
          'No matching order found. Please verify your Order Number and the mobile number or access token used at checkout.',
        );
      } else {
        setTracking(result);
      }
    } catch {
      setError('Unable to check order status right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 lg:py-16 space-y-10">
      <div className="space-y-2 pb-6 border-b border-[#E6DDD0]">
        <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Order Verification</p>
        <h1 className="font-serif text-4xl text-[#252321]">Track Your Order</h1>
        <p className="text-sm text-[#57514C] max-w-2xl">
          To protect customer privacy, an order number alone does not reveal order records. Enter
          your Order Number along with the mobile number or private access token from checkout.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-5">
          <label htmlFor="trk-order" className="block text-xs font-medium text-[#57514C] mb-1.5">
            Order Number *
          </label>
          <input
            id="trk-order"
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="AUR-2026-XXXXXX"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm font-mono uppercase"
          />
        </div>

        <div className="sm:col-span-5">
          <label htmlFor="trk-secret" className="block text-xs font-medium text-[#57514C] mb-1.5">
            Mobile Number or Access Token *
          </label>
          <input
            id="trk-secret"
            type="text"
            value={verificationFactor}
            onChange={(e) => setVerificationFactor(e.target.value)}
            placeholder="0300 1234567 or token"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm font-mono"
          />
        </div>

        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#422638] text-[#FFFCF7] text-xs font-medium hover:bg-[#331C2B] transition-colors whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{loading ? 'Checking' : 'Track'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="bg-[#FFF5F5] border border-[#B91C1C] px-5 py-4 text-sm text-[#7F1D1D]"
        >
          {error}
        </div>
      )}

      {tracking && (
        <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E6DDD0]">
            <div>
              <p className="text-xs font-mono text-[#57514C]">{tracking.orderNumber}</p>
              <h2 className="font-serif text-3xl text-[#252321] mt-1">
                {tracking.fulfilmentStatus}
              </h2>
              <p className="text-xs text-[#57514C] mt-1">
                Destination: {tracking.city}, {tracking.province} · {tracking.estimatedDelivery}
              </p>
            </div>
            <div className="text-left sm:text-right space-y-1">
              <p className="text-xs text-[#57514C]">
                Payment ({tracking.paymentProvider === 'COD' ? 'Cash on Delivery' : tracking.paymentProvider})
              </p>
              <p className="text-sm font-semibold text-[#422638]">
                {formatPaymentStatusLabel(tracking.paymentStatus)}
              </p>
              <p className="text-sm font-semibold tabular-nums text-[#252321]">
                {formatPkr(tracking.grandTotalPkr)}
              </p>
            </div>
          </div>

          {/* Shipment Info (Only if recorded by admin; no fabricated live courier telemetry) */}
          {tracking.shipment && tracking.shipment.consignmentNumber && (
            <div className="bg-[#F7F3EB] border border-[#E6DDD0] p-5 space-y-2 text-sm">
              <h3 className="font-serif text-xl text-[#252321]">Dispatch & Courier Information</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[#57514C] block">Courier</span>
                  <span className="font-medium text-[#252321]">{tracking.shipment.courierName}</span>
                </div>
                <div>
                  <span className="text-[#57514C] block">Consignment Number</span>
                  <span className="font-mono font-medium text-[#252321]">
                    {tracking.shipment.consignmentNumber}
                  </span>
                </div>
                <div>
                  <span className="text-[#57514C] block">Dispatch Date</span>
                  <span className="font-medium text-[#252321]">
                    {tracking.shipment.dispatchedAt
                      ? new Date(tracking.shipment.dispatchedAt).toLocaleDateString('en-PK')
                      : 'Recorded'}
                  </span>
                </div>
              </div>
              {tracking.shipment.trackingUrl &&
                /^https?:\/\//i.test(tracking.shipment.trackingUrl) && (
                  <a
                    href={tracking.shipment.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#422638] underline pt-1"
                  >
                    <span>Open Courier Tracking Link</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
            </div>
          )}

          {/* Status History Timeline */}
          <div className="space-y-4">
            <h3 className="font-serif text-2xl text-[#252321]">Status Timeline</h3>
            <ol className="space-y-4 border-l border-[#D4C7B4] ml-2 pl-6">
              {[...tracking.statusHistory].reverse().map((entry, idx) => (
                <li key={idx} className="space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[#252321]">{entry.status}</span>
                    <span className="text-xs font-mono text-[#57514C]">
                      {new Date(entry.timestamp).toLocaleString('en-PK')}
                    </span>
                  </div>
                  <p className="text-xs text-[#57514C]">{entry.note}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Items Snapshot */}
          <div className="space-y-3 pt-4 border-t border-[#E6DDD0]">
            <h3 className="font-serif text-2xl text-[#252321]">Order Items</h3>
            <ul className="divide-y divide-[#E6DDD0]">
              {tracking.items.map((item) => (
                <li
                  key={`${item.productId}-${item.variantId}`}
                  className="py-2.5 flex justify-between text-sm"
                >
                  <span>
                    {item.productName} ({item.sizeLabel}) × {item.quantity}
                  </span>
                  <span className="tabular-nums font-medium">{formatPkr(item.lineTotalPkr)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
