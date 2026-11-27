import React, { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { SafeImage } from '../components/SafeImage.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { calculateGrandTotalPkr, formatPkr } from '../lib/commerceLogic.ts';

export function CartPage() {
  const {
    pricedItems,
    cartErrors,
    subtotalPkr,
    appliedCoupon,
    couponDiscountPkr,
    updateCartQuantity,
    removeFromCart,
    applyCoupon,
    removeCoupon,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [validating, setValidating] = useState(false);
  const navigate = useNavigate();

  useDocumentMeta({
    title: 'Shopping Bag — AUREMIST Perfumery',
    description: 'Review your selected AUREMIST fragrances, apply coupons, and proceed to guest checkout.',
  });

  const handleCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidating(true);
    setCouponFeedback(null);
    try {
      const res = await applyCoupon(couponInput);
      setCouponFeedback({ ok: res.ok, text: res.message });
      if (res.ok) setCouponInput('');
    } finally {
      setValidating(false);
    }
  };

  const estimatedTotal = calculateGrandTotalPkr(subtotalPkr, couponDiscountPkr, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="pb-6 border-b border-[#E6DDD0]">
        <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">AUREMIST Checkout</p>
        <h1 className="font-serif text-4xl text-[#252321] mt-1">Shopping Bag</h1>
      </div>

      {cartErrors.length > 0 && (
        <div
          role="alert"
          className="mt-6 bg-[#FFF5F5] border border-[#B91C1C] p-4 text-sm text-[#7F1D1D] space-y-1"
        >
          {cartErrors.map((err, i) => (
            <p key={i}>{err}</p>
          ))}
        </div>
      )}

      {pricedItems.length === 0 ? (
        <div className="mt-10 bg-[#FFFCF7] border border-[#E6DDD0] p-14 text-center space-y-4">
          <h2 className="font-serif text-3xl text-[#252321]">Your shopping bag is empty</h2>
          <p className="text-sm text-[#57514C] max-w-md mx-auto">
            Add a fragrance bottle or discovery coffret to calculate totals and apply eligible
            coupons.
          </p>
          <Link
            to="/shop"
            className="inline-block px-7 py-3 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B] transition-colors"
          >
            Browse Fragrances
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Line Items */}
          <div className="lg:col-span-8 bg-[#FFFCF7] border border-[#E6DDD0]">
            <div className="divide-y divide-[#E6DDD0]">
              {pricedItems.map((item) => (
                <div
                  key={`${item.productId}-${item.variantId}`}
                  className="p-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center"
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.productName}
                    fallbackTitle={item.productName}
                    className="w-24 h-24 object-cover bg-[#F7F3EB] shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <Link
                      to={`/products/${item.productSlug}`}
                      className="font-serif text-2xl text-[#252321] hover:text-[#422638]"
                    >
                      {item.productName}
                    </Link>
                    <p className="text-xs text-[#57514C]">
                      Size: {item.sizeLabel} · <span className="font-mono">{item.sku}</span>
                    </p>
                    <p className="text-sm text-[#57514C] tabular-nums">
                      Unit Price: {formatPkr(item.unitPricePkr)}
                    </p>
                  </div>

                  <div className="flex items-center gap-5 self-end sm:self-center">
                    <div className="inline-flex items-center border border-[#D4C7B4]">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.productId, item.variantId, item.quantity - 1)
                        }
                        aria-label={`Decrease quantity for ${item.productName}`}
                        className="p-2 hover:bg-[#F7F3EB]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3.5 text-sm font-medium tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.productId, item.variantId, item.quantity + 1)
                        }
                        aria-label={`Increase quantity for ${item.productName}`}
                        className="p-2 hover:bg-[#F7F3EB]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="w-28 text-right font-medium text-sm tabular-nums">
                      {formatPkr(item.lineTotalPkr)}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId, item.variantId)}
                      aria-label={`Remove ${item.productName}`}
                      className="p-2 text-[#57514C] hover:text-[#991B1B]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary & Coupon Card */}
          <div className="lg:col-span-4 bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-6">
            <h2 className="font-serif text-2xl text-[#252321] pb-3 border-b border-[#E6DDD0]">
              Order Summary
            </h2>

            {/* Coupon Form */}
            <form onSubmit={handleCouponSubmit} className="space-y-2.5">
              <label htmlFor="coupon-code" className="block text-xs font-medium text-[#57514C]">
                Coupon Code
              </label>
              <div className="flex gap-2">
                <input
                  id="coupon-code"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="e.g. AUREMIST10"
                  className="flex-1 bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-sm uppercase font-mono"
                />
                <button
                  type="submit"
                  disabled={validating}
                  className="px-4 py-2 bg-[#252321] text-[#FFFCF7] text-xs font-medium hover:bg-[#422638] transition-colors whitespace-nowrap"
                >
                  {validating ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {couponFeedback && (
                <p
                  className={`text-xs ${couponFeedback.ok ? 'text-[#422638]' : 'text-[#991B1B]'}`}
                >
                  {couponFeedback.text}
                </p>
              )}
              {appliedCoupon && (
                <div className="flex items-center justify-between bg-[#F7F3EB] border border-[#E6DDD0] px-3 py-2 text-xs">
                  <span className="font-mono text-[#422638] font-medium">{appliedCoupon.code}</span>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="text-[#57514C] underline hover:text-[#252321]"
                  >
                    Remove
                  </button>
                </div>
              )}
            </form>

            {/* Totals */}
            <dl className="space-y-3 text-sm pt-2 border-t border-[#E6DDD0]">
              <div className="flex justify-between">
                <dt className="text-[#57514C]">Items Subtotal</dt>
                <dd className="font-medium tabular-nums">{formatPkr(subtotalPkr)}</dd>
              </div>
              {couponDiscountPkr > 0 && (
                <div className="flex justify-between text-[#422638]">
                  <dt>Discount Savings</dt>
                  <dd className="font-medium tabular-nums">− {formatPkr(couponDiscountPkr)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#57514C]">Delivery Fee</dt>
                <dd className="text-xs text-[#57514C]">Calculated by city at checkout</dd>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#E6DDD0] text-base font-semibold">
                <dt>Estimated Payable</dt>
                <dd className="tabular-nums">{formatPkr(estimatedTotal)}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full py-3.5 px-6 bg-[#422638] text-[#FFFCF7] text-sm font-medium tracking-wide hover:bg-[#331C2B] transition-colors"
            >
              Proceed to Guest Checkout
            </button>

            <p className="text-xs text-[#57514C] leading-relaxed">
              No account registration required. Prices, stock availability, and coupons are verified
              against the database when your order is submitted.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
