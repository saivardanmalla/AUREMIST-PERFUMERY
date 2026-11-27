import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatPkr } from '../lib/commerceLogic.ts';
import { SafeImage } from './SafeImage.tsx';

export function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const {
    settings,
    cartCount,
    bagOpen,
    setBagOpen,
    pricedItems,
    subtotalPkr,
    couponDiscountPkr,
    appliedCoupon,
    updateCartQuantity,
    removeFromCart,
    toasts,
    dismissToast,
  } = useStore();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b ${
      isActive
        ? 'text-[#422638] border-[#422638]'
        : 'text-[#57514C] border-transparent hover:text-[#252321] hover:border-[#B39A68]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F3EB] text-[#252321]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#422638] focus:text-[#FFFCF7] focus:px-4 focus:py-2 focus:text-sm"
      >
        Skip to main content
      </a>

      {/* Slim dismissible announcement bar (non-sticky to preserve mobile viewport) */}
      {!bannerDismissed && settings.announcementText && (
        <div className="bg-[#422638] text-[#FFFCF7] text-xs px-4 py-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <p className="truncate text-center flex-1 tracking-wide">{settings.announcementText}</p>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss store announcement"
              className="text-[#E6DDD0] hover:text-white shrink-0 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 3-Zone Top Navigation Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#F7F3EB]/95 backdrop-blur-sm border-b border-[#E6DDD0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="font-serif text-2xl sm:text-[26px] font-semibold tracking-[0.14em] text-[#252321] whitespace-nowrap shrink-0"
          >
            AUREMIST
          </Link>

          {/* Zone 2: 5 clean single-line navigation links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            <NavLink to="/shop" className={navLinkClass}>
              Shop
            </NavLink>
            <NavLink to="/collections/oud" className={navLinkClass}>
              Collections
            </NavLink>
            <NavLink to="/track-order" className={navLinkClass}>
              Track Order
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              Our House
            </NavLink>
            <NavLink to="/admin/dashboard" className={navLinkClass}>
              Admin
            </NavLink>
          </nav>

          {/* Zone 3: Single Primary Bag Action + Mobile Menu Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              aria-label={`Open shopping bag with ${cartCount} items`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 text-[#252321] border border-[#D4C7B4]"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Accessible Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#252321]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative ml-auto w-72 max-w-full bg-[#FFFCF7] h-full flex flex-col border-l border-[#E6DDD0] p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#E6DDD0]">
              <span className="font-serif text-xl tracking-[0.14em] text-[#252321]">AUREMIST</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-[#57514C] hover:text-[#252321]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-4 py-6 text-base font-medium">
              <Link to="/" onClick={() => setMobileMenuOpen(false)} className="py-1 text-[#252321]">
                Home
              </Link>
              <Link to="/shop" onClick={() => setMobileMenuOpen(false)} className="py-1 text-[#252321]">
                Shop All Fragrances
              </Link>
              <Link
                to="/collections/oud"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#252321]"
              >
                Collections
              </Link>
              <Link
                to="/collections/gifts"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#252321]"
              >
                Gifts & Coffrets
              </Link>
              <Link
                to="/track-order"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#252321]"
              >
                Track Order
              </Link>
              <Link
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#252321]"
              >
                Our House
              </Link>
              <Link
                to="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#252321]"
              >
                Contact
              </Link>
              <Link
                to="/admin/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="py-1 text-[#422638] border-t border-[#E6DDD0] pt-4"
              >
                Owner Dashboard
              </Link>
            </nav>
          </div>
        </div>
      )}

      {/* Slide-over Shopping Bag Drawer */}
      {bagOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping bag"
        >
          <div className="fixed inset-0 bg-[#252321]/40" onClick={() => setBagOpen(false)} />
          <div className="relative w-full max-w-md bg-[#FFFCF7] h-full flex flex-col border-l border-[#E6DDD0]">
            <div className="px-6 py-5 border-b border-[#E6DDD0] flex items-center justify-between">
              <div>
                <h2 className="font-serif text-2xl text-[#252321]">Your Bag</h2>
                <p className="text-xs text-[#57514C] tabular-nums">{cartCount} item(s)</p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label="Close shopping bag"
                className="p-2 text-[#57514C] hover:text-[#252321]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {pricedItems.length === 0 ? (
                <div className="py-16 text-center space-y-4">
                  <p className="font-serif text-2xl text-[#252321]">Your bag is empty</p>
                  <p className="text-sm text-[#57514C]">
                    Explore our olfactory families to find the notes that feel like you.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBagOpen(false);
                      navigate('/shop');
                    }}
                    className="px-5 py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B] transition-colors"
                  >
                    Explore Catalogue
                  </button>
                </div>
              ) : (
                pricedItems.map((item) => (
                  <div
                    key={`${item.productId}-${item.variantId}`}
                    className="flex gap-4 pb-5 border-b border-[#E6DDD0]"
                  >
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.productName}
                      fallbackTitle={item.productName}
                      className="w-20 h-20 object-cover bg-[#F7F3EB] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/products/${item.productSlug}`}
                          onClick={() => setBagOpen(false)}
                          className="font-serif text-lg text-[#252321] hover:text-[#422638] truncate"
                        >
                          {item.productName}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId, item.variantId)}
                          aria-label={`Remove ${item.productName}`}
                          className="text-[#57514C] hover:text-[#252321] p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#57514C]">
                        {item.sizeLabel} · <span className="font-mono">{item.sku}</span>
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[#D4C7B4]">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(item.productId, item.variantId, item.quantity - 1)
                            }
                            aria-label="Decrease quantity"
                            className="p-1.5 text-[#252321] hover:bg-[#F7F3EB]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(item.productId, item.variantId, item.quantity + 1)
                            }
                            aria-label="Increase quantity"
                            className="p-1.5 text-[#252321] hover:bg-[#F7F3EB]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-medium tabular-nums text-[#252321]">
                          {formatPkr(item.lineTotalPkr)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {pricedItems.length > 0 && (
              <div className="px-6 py-5 border-t border-[#E6DDD0] bg-[#F7F3EB] space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#57514C]">Subtotal</span>
                  <span className="font-medium tabular-nums">{formatPkr(subtotalPkr)}</span>
                </div>
                {couponDiscountPkr > 0 && appliedCoupon && (
                  <div className="flex items-center justify-between text-sm text-[#422638]">
                    <span>Coupon ({appliedCoupon.code})</span>
                    <span className="font-medium tabular-nums">
                      − {formatPkr(couponDiscountPkr)}
                    </span>
                  </div>
                )}
                <p className="text-xs text-[#57514C]">
                  Delivery charges across Pakistan are calculated by city at checkout.
                </p>
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBagOpen(false);
                      navigate('/cart');
                    }}
                    className="py-2.5 px-4 border border-[#252321] text-[#252321] text-xs font-medium tracking-wide hover:bg-[#E6DDD0] transition-colors whitespace-nowrap"
                  >
                    View Bag
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBagOpen(false);
                      navigate('/checkout');
                    }}
                    className="py-2.5 px-4 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B] transition-colors whitespace-nowrap"
                  >
                    Checkout
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Accessible Live Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)]"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 text-sm flex items-center justify-between gap-3 border shadow-sm ${
              t.type === 'error'
                ? 'bg-[#FFF5F5] border-[#B91C1C] text-[#7F1D1D]'
                : t.type === 'success'
                  ? 'bg-[#422638] border-[#422638] text-[#FFFCF7]'
                  : 'bg-[#FFFCF7] border-[#D4C7B4] text-[#252321]'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="opacity-80 hover:opacity-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Professional Editorial Footer */}
      <footer className="bg-[#252321] text-[#E6DDD0] mt-20 border-t border-[#3A3531]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3">
            <p className="font-serif text-2xl tracking-[0.14em] text-[#FFFCF7]">AUREMIST</p>
            <p className="text-sm text-[#D4C7B4] leading-relaxed">{settings.tagline}</p>
            <p className="text-xs text-[#A99E92] leading-relaxed pt-1">{settings.demoNotice}</p>
          </div>

          <div className="space-y-3">
            <h3 className="font-serif text-lg text-[#FFFCF7]">Collections</h3>
            <ul className="space-y-2 text-sm text-[#D4C7B4]">
              <li>
                <Link to="/shop" className="hover:text-[#FFFCF7] transition-colors">
                  All Fragrances
                </Link>
              </li>
              <li>
                <Link to="/collections/oud" className="hover:text-[#FFFCF7] transition-colors">
                  Oud & Resins
                </Link>
              </li>
              <li>
                <Link to="/collections/floral" className="hover:text-[#FFFCF7] transition-colors">
                  Floral
                </Link>
              </li>
              <li>
                <Link to="/collections/woody" className="hover:text-[#FFFCF7] transition-colors">
                  Woody & Amber
                </Link>
              </li>
              <li>
                <Link to="/collections/fresh" className="hover:text-[#FFFCF7] transition-colors">
                  Fresh & Citrus
                </Link>
              </li>
              <li>
                <Link to="/collections/gifts" className="hover:text-[#FFFCF7] transition-colors">
                  Gifts & Coffrets
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-serif text-lg text-[#FFFCF7]">Client Care</h3>
            <ul className="space-y-2 text-sm text-[#D4C7B4]">
              <li>
                <Link to="/track-order" className="hover:text-[#FFFCF7] transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/shipping-delivery" className="hover:text-[#FFFCF7] transition-colors">
                  Shipping & Delivery
                </Link>
              </li>
              <li>
                <Link to="/returns-refunds" className="hover:text-[#FFFCF7] transition-colors">
                  Returns & Refunds
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-[#FFFCF7] transition-colors">
                  Frequently Asked Questions
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#FFFCF7] transition-colors">
                  Contact Concierge
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-serif text-lg text-[#FFFCF7]">House & Legal</h3>
            <ul className="space-y-2 text-sm text-[#D4C7B4]">
              <li>
                <Link to="/about" className="hover:text-[#FFFCF7] transition-colors">
                  About AUREMIST
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-[#FFFCF7] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  to="/terms-and-conditions"
                  className="hover:text-[#FFFCF7] transition-colors"
                >
                  Terms & Conditions
                </Link>
              </li>
              <li>
                <Link to="/admin/dashboard" className="hover:text-[#FFFCF7] transition-colors">
                  Owner Operations Portal
                </Link>
              </li>
            </ul>
            <div className="pt-3 text-xs text-[#A99E92] space-y-1">
              <p>Currency: Pakistani Rupee (PKR)</p>
              <p>Payments: Cash on Delivery · Easypaisa · JazzCash</p>
            </div>
          </div>
        </div>
        <div className="border-t border-[#3A3531]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#A99E92]">
            <p>© {new Date().getFullYear()} AUREMIST Perfumery · VIRELEO. All rights reserved.</p>
            <p>Pakistan E-Commerce Storefront (Demonstration Catalogue)</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
