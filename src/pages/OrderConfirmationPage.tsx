import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { formatPaymentStatusLabel, formatPkr } from '../lib/commerceLogic.ts';
import type { PlaceOrderResult } from '../services/firestoreService.ts';

export function OrderConfirmationPage() {
  const location = useLocation();
  const confirmation = (location.state as { confirmation?: PlaceOrderResult } | null)?.confirmation;
  const [copiedToken, setCopiedToken] = useState(false);

  useDocumentMeta({
    title: 'Order Confirmation — AUREMIST Perfumery',
    description: 'Your AUREMIST Perfumery order confirmation and private tracking credentials.',
  });

  if (!confirmation) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Order Access Protected</p>
        <h1 className="font-serif text-4xl text-[#252321]">Track Your Existing Order</h1>
        <p className="text-sm text-[#57514C] leading-relaxed">
          For your privacy, order confirmations are only displayed immediately after checkout. Use
          your Order Number together with your mobile number or access token to check status.
        </p>
        <Link
          to="/track-order"
          className="inline-block px-7 py-3 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide"
        >
          Go to Order Tracking
        </Link>
      </div>
    );
  }

  const handleCopyToken = async () => {
    try {
      await navigator.clipboard.writeText(confirmation.accessToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
      <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-8 sm:p-10 space-y-8">
        <div className="space-y-2 pb-6 border-b border-[#E6DDD0]">
          <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Order Recorded</p>
          <h1 className="font-serif text-4xl text-[#252321]">
            Thank you for your order, {confirmation.orderNumber}
          </h1>
          <p className="text-sm text-[#57514C] leading-relaxed">
            {confirmation.paymentMethod === 'COD'
              ? 'Your Cash on Delivery order has been saved. Please keep the exact PKR amount ready at delivery.'
              : `Your ${confirmation.paymentProvider} payment proof has been uploaded privately. Our store administrator will independently verify receipt of funds before dispatch.`}
          </p>
        </div>

        {/* Status & Private Tracking Token */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F7F3EB] border border-[#E6DDD0] p-5 text-sm">
          <div>
            <p className="text-xs text-[#57514C]">Order Number</p>
            <p className="font-mono font-semibold text-[#252321] mt-0.5">
              {confirmation.orderNumber}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#57514C]">Fulfilment Status</p>
            <p className="font-medium text-[#252321] mt-0.5">{confirmation.fulfilmentStatus}</p>
          </div>
          <div>
            <p className="text-xs text-[#57514C]">Payment Status</p>
            <p className="font-medium text-[#422638] mt-0.5">
              {formatPaymentStatusLabel(confirmation.paymentStatus)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#57514C]">Estimated Delivery</p>
            <p className="font-medium text-[#252321] mt-0.5">{confirmation.estimatedDelivery}</p>
          </div>
        </div>

        <div className="border border-[#D4C7B4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#57514C]">Private Order Access Token (Save for tracking)</p>
            <p className="font-mono text-xs text-[#252321] break-all mt-0.5">
              {confirmation.accessToken}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyToken}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D4C7B4] text-xs font-medium text-[#252321] hover:bg-[#F7F3EB] shrink-0"
          >
            {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedToken ? 'Copied' : 'Copy Token'}</span>
          </button>
        </div>

        {/* Ordered Item Snapshots */}
        <div className="space-y-3">
          <h2 className="font-serif text-2xl text-[#252321]">Ordered Items</h2>
          <ul className="divide-y divide-[#E6DDD0] border-t border-b border-[#E6DDD0]">
            {confirmation.items.map((item) => (
              <li
                key={`${item.productId}-${item.variantId}`}
                className="py-3 flex items-center justify-between text-sm"
              >
                <div>
                  <p className="font-medium text-[#252321]">{item.productName}</p>
                  <p className="text-xs text-[#57514C]">
                    {item.sizeLabel} · <span className="font-mono">{item.sku}</span> · Qty{' '}
                    {item.quantity}
                  </p>
                </div>
                <span className="tabular-nums font-medium">{formatPkr(item.lineTotalPkr)}</span>
              </li>
            ))}
          </ul>

          <dl className="space-y-2 text-sm pt-2">
            <div className="flex justify-between">
              <dt className="text-[#57514C]">Subtotal</dt>
              <dd className="tabular-nums">{formatPkr(confirmation.subtotalPkr)}</dd>
            </div>
            {confirmation.discountPkr > 0 && (
              <div className="flex justify-between text-[#422638]">
                <dt>Coupon Discount</dt>
                <dd className="tabular-nums">− {formatPkr(confirmation.discountPkr)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#57514C]">Delivery ({confirmation.city})</dt>
              <dd className="tabular-nums">
                {confirmation.shippingFeePkr === 0
                  ? 'Free'
                  : formatPkr(confirmation.shippingFeePkr)}
              </dd>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E6DDD0] text-base font-semibold">
              <dt>Total Payable</dt>
              <dd className="tabular-nums">{formatPkr(confirmation.grandTotalPkr)}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/track-order"
            className="px-6 py-3 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B]"
          >
            Track Order Status
          </Link>
          <Link
            to="/shop"
            className="px-6 py-3 border border-[#252321] text-[#252321] text-xs font-medium tracking-wide hover:bg-[#F7F3EB]"
          >
            Continue Browsing
          </Link>
        </div>
      </div>
    </div>
  );
}
