import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import {
  calculateGrandTotalPkr,
  calculateShippingQuote,
  formatPkr,
  generateHighEntropyToken,
  normalizePakistanMobile,
} from '../lib/commerceLogic.ts';
import { submitGuestOrder } from '../services/firestoreService.ts';
import type { PaymentMethod, PaymentProvider } from '../types/commerce.ts';

export function CheckoutPage() {
  const {
    cart,
    pricedItems,
    subtotalPkr,
    appliedCoupon,
    couponDiscountPkr,
    shippingZones,
    products,
    settings,
    isSeededInDb,
    clearCart,
    refreshStorefront,
    pushToast,
  } = useStore();

  const navigate = useNavigate();

  // Persistent idempotency key per checkout session to prevent duplicate submissions
  const idempotencyKeyRef = useRef<string>(generateHighEntropyToken(12));

  const activeZones = useMemo(() => shippingZones.filter((z) => z.isActive), [shippingZones]);
  const provinces = useMemo(
    () => Array.from(new Set(activeZones.map((z) => z.province))).sort(),
    [activeZones],
  );

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [province, setProvince] = useState(provinces[0] || 'Sindh');
  const citiesInProvince = useMemo(
    () =>
      activeZones
        .filter((z) => z.province === province)
        .flatMap((z) => z.cities)
        .sort(),
    [activeZones, province],
  );
  const [city, setCity] = useState(citiesInProvince[0] || 'Karachi');
  const [area, setArea] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [landmark, setLandmark] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  // Mandatory two top-level payment options: COD vs OTHER_MANUAL (Easypaisa / JazzCash)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [manualProvider, setManualProvider] = useState<'EASYPAISA' | 'JAZZCASH'>('EASYPAISA');
  const [paymentReference, setPaymentReference] = useState('');

  // Private payment proof upload state
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofFileInfo, setProofFileInfo] = useState<{
    proofId: string;
    uploadToken: string;
    originalName: string;
    sizeBytes: number;
  } | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useDocumentMeta({
    title: 'Guest Checkout — AUREMIST Perfumery',
    description:
      'Complete your AUREMIST Perfumery order across Pakistan using Cash on Delivery, Easypaisa, or JazzCash.',
  });

  const handleProvinceChange = (nextProvince: string) => {
    setProvince(nextProvince);
    const nextCities = activeZones
      .filter((z) => z.province === nextProvince)
      .flatMap((z) => z.cities)
      .sort();
    setCity(nextCities[0] || '');
  };

  const shippingQuote = useMemo(
    () =>
      calculateShippingQuote(
        activeZones,
        province,
        city,
        area,
        Math.max(0, subtotalPkr - couponDiscountPkr),
      ),
    [activeZones, province, city, area, subtotalPkr, couponDiscountPkr],
  );

  // If zone does not support COD, automatically switch to OTHER_MANUAL
  const effectivePaymentMethod: PaymentMethod =
    paymentMethod === 'COD' && shippingQuote.supported && !shippingQuote.codAvailable
      ? 'OTHER_MANUAL'
      : paymentMethod;

  const grandTotalPkr = calculateGrandTotalPkr(
    subtotalPkr,
    couponDiscountPkr,
    shippingQuote.supported ? shippingQuote.feePkr : 0,
  );

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(settings.paymentRecipientNumber);
      setCopiedNumber(true);
      window.setTimeout(() => setCopiedNumber(false), 2000);
    } catch {
      pushToast('Copy failed. Please copy the recipient number manually.', 'error');
    }
  };

  const handleProofFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setFormError('Invalid file type. Please upload a JPG, JPEG, or PNG screenshot.');
      return;
    }
    const maxBytes = (settings.maxProofSizeMb || 5) * 1024 * 1024;
    if (file.size > maxBytes) {
      setFormError(
        `Screenshot exceeds the ${settings.maxProofSizeMb || 5} MB size limit. Please upload a smaller image.`,
      );
      return;
    }

    setUploadingProof(true);
    try {
      // Clean up any previously uploaded replacement proof
      if (proofFileInfo) {
        void fetch(`/api/v1/payment-proofs/${encodeURIComponent(proofFileInfo.proofId)}`, {
          method: 'DELETE',
          headers: { 'X-Upload-Token': proofFileInfo.uploadToken },
        });
      }

      const formData = new FormData();
      formData.append('proof', file);
      const res = await fetch('/api/v1/payment-proofs', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not upload payment screenshot.');
      }

      setProofFileInfo({
        proofId: data.proofId,
        uploadToken: data.uploadToken,
        originalName: data.originalName,
        sizeBytes: data.sizeBytes,
      });
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl(URL.createObjectURL(file));
      pushToast('Payment screenshot uploaded securely.', 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to upload screenshot.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (pricedItems.length === 0) {
      setFormError('Your shopping bag is empty.');
      return;
    }
    if (!fullName.trim() || fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    const normalizedPhone = normalizePakistanMobile(phone);
    if (!normalizedPhone) {
      setFormError('Please enter a valid Pakistan mobile number (e.g. 0300 1234567 or +92 300 1234567).');
      return;
    }
    if (alternatePhone.trim() && !normalizePakistanMobile(alternatePhone)) {
      setFormError('Alternate contact number must be a valid Pakistan mobile number.');
      return;
    }
    if (!shippingQuote.supported) {
      setFormError(shippingQuote.reason || 'Selected delivery area is not currently supported.');
      return;
    }
    if (!area.trim() || !fullAddress.trim()) {
      setFormError('Please provide both your area/sector and complete street delivery address.');
      return;
    }
    if (effectivePaymentMethod === 'OTHER_MANUAL' && !proofFileInfo) {
      setFormError(
        `Please upload your ${manualProvider === 'EASYPAISA' ? 'Easypaisa' : 'JazzCash'} payment confirmation screenshot before placing the order.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const provider: PaymentProvider =
        effectivePaymentMethod === 'COD' ? 'COD' : manualProvider;

      const confirmed = await submitGuestOrder({
        idempotencyKey: idempotencyKeyRef.current,
        cartItems: cart,
        customer: {
          fullName: fullName.trim(),
          phone: normalizedPhone,
          email: email.trim() || undefined,
          province,
          city,
          area: area.trim(),
          fullAddress: fullAddress.trim(),
          postalCode: postalCode.trim() || undefined,
          landmark: landmark.trim() || undefined,
          alternatePhone: alternatePhone.trim()
            ? normalizePakistanMobile(alternatePhone) || undefined
            : undefined,
          deliveryInstructions: deliveryInstructions.trim() || undefined,
        },
        paymentMethod: effectivePaymentMethod,
        paymentProvider: provider,
        paymentReference:
          effectivePaymentMethod === 'OTHER_MANUAL' ? paymentReference.trim() || undefined : undefined,
        paymentProofId:
          effectivePaymentMethod === 'OTHER_MANUAL' ? proofFileInfo?.proofId : undefined,
        paymentProofName:
          effectivePaymentMethod === 'OTHER_MANUAL' ? proofFileInfo?.originalName : undefined,
        paymentProofUploadToken:
          effectivePaymentMethod === 'OTHER_MANUAL' ? proofFileInfo?.uploadToken : undefined,
        couponCode: appliedCoupon?.code,
        fallbackProducts: products,
        fallbackZones: activeZones,
        isSeededInDb,
      });

      clearCart();
      void refreshStorefront();
      navigate('/order-confirmation', { state: { confirmation: confirmed }, replace: true });
    } catch (err) {
      // Regenerate idempotency key only if failed due to validation/stock so user can fix and retry
      idempotencyKeyRef.current = generateHighEntropyToken(12);
      setProofFileInfo(null);
      setProofPreviewUrl(null);
      setFormError(err instanceof Error ? err.message : 'Order could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (pricedItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-serif text-4xl text-[#252321]">Your Bag Is Empty</h1>
        <p className="text-sm text-[#57514C]">
          Add at least one fragrance before proceeding to guest checkout.
        </p>
        <Link
          to="/shop"
          className="inline-block px-7 py-3 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide"
        >
          Shop Fragrances
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="pb-6 border-b border-[#E6DDD0]">
        <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Guest Checkout · Pakistan</p>
        <h1 className="font-serif text-4xl text-[#252321] mt-1">Delivery & Payment</h1>
      </div>

      {formError && (
        <div
          role="alert"
          className="mt-6 bg-[#FFF5F5] border border-[#B91C1C] px-5 py-4 text-sm text-[#7F1D1D]"
        >
          {formError}
        </div>
      )}

      <form
        onSubmit={handleSubmitOrder}
        className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
        noValidate
      >
        {/* Left: Customer, Delivery Address & Payment Method */}
        <div className="lg:col-span-7 space-y-8">
          {/* Contact Information */}
          <fieldset className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-5">
            <legend className="font-serif text-2xl text-[#252321] px-1">
              01. Contact Details
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ayesha Siddiqui"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Pakistan Mobile Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0300 1234567 or +92 300 1234567"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-alt-phone" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Alternate Contact Number (Optional)
                </label>
                <input
                  id="chk-alt-phone"
                  type="tel"
                  value={alternatePhone}
                  onChange={(e) => setAlternatePhone(e.target.value)}
                  placeholder="Optional backup Pakistan mobile number"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>
          </fieldset>

          {/* Delivery Zone & Address */}
          <fieldset className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-5">
            <legend className="font-serif text-2xl text-[#252321] px-1">
              02. Delivery Address
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-province" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Province / Region *
                </label>
                <select
                  id="chk-province"
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                >
                  {provinces.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Supported City *
                </label>
                <select
                  id="chk-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                >
                  {citiesInProvince.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="chk-area" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Area / Sector / Block *
                </label>
                <input
                  id="chk-area"
                  type="text"
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g. DHA Phase 6 / F-7 Markaz / Gulberg III"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="chk-postal" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Postal Code (Optional)
                </label>
                <input
                  id="chk-postal"
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="e.g. 75500"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-address" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Full Street Delivery Address *
                </label>
                <textarea
                  id="chk-address"
                  required
                  rows={2}
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder="House / Apartment number, street, phase or block"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="chk-landmark" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Nearby Landmark (Optional)
                </label>
                <input
                  id="chk-landmark"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near park, masjid, or main boulevard"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="chk-instructions" className="block text-xs font-medium text-[#57514C] mb-1.5">
                  Delivery Instructions (Optional)
                </label>
                <input
                  id="chk-instructions"
                  type="text"
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  placeholder="Call before arrival, gate instructions"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            {shippingQuote.supported ? (
              <div className="bg-[#F7F3EB] border border-[#E6DDD0] p-4 text-xs text-[#57514C] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Zone: <strong className="text-[#252321]">{shippingQuote.zone?.name}</strong> ·{' '}
                  {shippingQuote.estimatedDelivery}
                </span>
                <span className="font-medium text-[#252321] tabular-nums">
                  {shippingQuote.feePkr === 0 ? 'Complimentary Delivery' : formatPkr(shippingQuote.feePkr)}
                </span>
              </div>
            ) : (
              <div className="bg-[#FFF5F5] border border-[#B91C1C] p-3 text-xs text-[#7F1D1D]">
                {shippingQuote.reason}
              </div>
            )}
          </fieldset>

          {/* Mandatory Payment Options (Exactly Two Top-Level Options) */}
          <fieldset className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-5">
            <legend className="font-serif text-2xl text-[#252321] px-1">
              03. Payment Method
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Option 1: Cash on Delivery */}
              <label
                className={`border p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                  effectivePaymentMethod === 'COD'
                    ? 'border-[#422638] bg-[#F7F3EB]'
                    : 'border-[#D4C7B4] bg-[#FFFCF7]'
                } ${!shippingQuote.codAvailable ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="COD"
                  disabled={!shippingQuote.codAvailable}
                  checked={effectivePaymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 accent-[#422638]"
                />
                <div className="space-y-1">
                  <span className="block text-sm font-semibold text-[#252321]">
                    Cash on Delivery
                  </span>
                  <span className="block text-xs text-[#57514C]">
                    {shippingQuote.codAvailable
                      ? 'Pay in PKR cash when your parcel arrives. No screenshot required.'
                      : `Not available in ${city}. Please select Other Payment Methods.`}
                  </span>
                </div>
              </label>

              {/* Option 2: Other Payment Methods (Easypaisa / JazzCash) */}
              <label
                className={`border p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                  effectivePaymentMethod === 'OTHER_MANUAL'
                    ? 'border-[#422638] bg-[#F7F3EB]'
                    : 'border-[#D4C7B4] bg-[#FFFCF7]'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="OTHER_MANUAL"
                  checked={effectivePaymentMethod === 'OTHER_MANUAL'}
                  onChange={() => setPaymentMethod('OTHER_MANUAL')}
                  className="mt-1 accent-[#422638]"
                />
                <div className="space-y-1">
                  <span className="block text-sm font-semibold text-[#252321]">
                    Other Payment Methods
                  </span>
                  <span className="block text-xs text-[#57514C]">
                    Easypaisa or JazzCash manual transfer with screenshot verification.
                  </span>
                </div>
              </label>
            </div>

            {effectivePaymentMethod === 'OTHER_MANUAL' && (
              <div className="border-t border-[#E6DDD0] pt-5 space-y-5">
                {/* Provider Selection */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#57514C]">
                    Select Mobile Wallet Provider *
                  </span>
                  <div className="flex gap-3">
                    {(['EASYPAISA', 'JAZZCASH'] as const).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        onClick={() => setManualProvider(prov)}
                        className={`px-5 py-2.5 text-xs font-semibold tracking-wide border transition-colors ${
                          manualProvider === prov
                            ? 'bg-[#422638] text-[#FFFCF7] border-[#422638]'
                            : 'bg-[#FFFCF7] text-[#252321] border-[#D4C7B4] hover:border-[#422638]'
                        }`}
                      >
                        {prov === 'EASYPAISA' ? 'Easypaisa' : 'JazzCash'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Configured Recipient Number & Exact Amount */}
                <div className="bg-[#F7F3EB] border border-[#E6DDD0] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#57514C]">
                        {manualProvider === 'EASYPAISA' ? 'Easypaisa' : 'JazzCash'} Recipient Number
                      </p>
                      <p className="font-mono text-xl font-semibold text-[#252321] tracking-wide mt-0.5">
                        {settings.paymentRecipientNumber}
                      </p>
                      <p className="text-xs text-[#57514C] mt-0.5">
                        Account Title: {settings.paymentAccountTitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyNumber}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FFFCF7] border border-[#D4C7B4] text-xs font-medium text-[#252321] hover:border-[#422638]"
                    >
                      {copiedNumber ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#422638]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Number</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="pt-2 border-t border-[#E6DDD0] flex items-center justify-between text-sm">
                    <span className="text-[#57514C]">Exact Payable Amount</span>
                    <span className="font-semibold text-[#422638] tabular-nums">
                      {formatPkr(grandTotalPkr)}
                    </span>
                  </div>

                  <p className="text-xs text-[#57514C] leading-relaxed">
                    {manualProvider === 'EASYPAISA'
                      ? settings.easypaisaInstructions
                      : settings.jazzcashInstructions}
                  </p>
                  <p className="text-xs text-[#7A6338]">
                    Note: Your order will be recorded with status Awaiting Verification until our
                    store administrator independently confirms receipt of funds.
                  </p>
                </div>

                {/* Optional Transaction Reference */}
                <div>
                  <label htmlFor="chk-tx-ref" className="block text-xs font-medium text-[#57514C] mb-1.5">
                    Transaction ID / Reference (Optional)
                  </label>
                  <input
                    id="chk-tx-ref"
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. TID 1294810294"
                    className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>

                {/* Required Private Payment Proof Upload */}
                <div className="space-y-3">
                  <label htmlFor="chk-proof-file" className="block text-xs font-medium text-[#57514C]">
                    Upload Payment Confirmation Screenshot * (JPG, JPEG, PNG · Max{' '}
                    {settings.maxProofSizeMb} MB)
                  </label>

                  {!proofFileInfo ? (
                    <label
                      htmlFor="chk-proof-file"
                      className="flex flex-col items-center justify-center gap-2 border border-dashed border-[#B39A68] bg-[#F7F3EB] p-6 text-center cursor-pointer hover:bg-[#EFE8DB] transition-colors"
                    >
                      <Upload className="w-5 h-5 text-[#422638]" aria-hidden="true" />
                      <span className="text-sm font-medium text-[#252321]">
                        {uploadingProof ? 'Uploading screenshot privately...' : 'Select Screenshot File'}
                      </span>
                      <span className="text-xs text-[#57514C]">
                        Stored privately for administrator verification only
                      </span>
                      <input
                        id="chk-proof-file"
                        type="file"
                        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                        onChange={handleProofFileSelect}
                        disabled={uploadingProof}
                        className="sr-only"
                      />
                    </label>
                  ) : (
                    <div className="border border-[#D4C7B4] bg-[#F7F3EB] p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      {proofPreviewUrl && (
                        <img
                          src={proofPreviewUrl}
                          alt="Uploaded payment proof preview"
                          className="w-24 h-24 object-cover border border-[#E6DDD0] bg-[#FFFCF7]"
                        />
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-sm font-medium text-[#252321] truncate">
                          {proofFileInfo.originalName}
                        </p>
                        <p className="text-xs text-[#57514C] tabular-nums">
                          {(proofFileInfo.sizeBytes / 1024).toFixed(1)} KB · Uploaded privately
                        </p>
                        <label
                          htmlFor="chk-proof-replace"
                          className="inline-block text-xs font-medium text-[#422638] underline cursor-pointer pt-1"
                        >
                          Replace Screenshot
                          <input
                            id="chk-proof-replace"
                            type="file"
                            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                            onChange={handleProofFileSelect}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </fieldset>
        </div>

        {/* Right: Order Summary & Submit */}
        <div className="lg:col-span-5 bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-6 lg:sticky lg:top-24">
          <h2 className="font-serif text-2xl text-[#252321] pb-3 border-b border-[#E6DDD0]">
            Order Summary
          </h2>

          <ul className="divide-y divide-[#E6DDD0]">
            {pricedItems.map((item) => (
              <li
                key={`${item.productId}-${item.variantId}`}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#252321] truncate">{item.productName}</p>
                  <p className="text-xs text-[#57514C]">
                    {item.sizeLabel} × {item.quantity}
                  </p>
                </div>
                <span className="tabular-nums font-medium shrink-0">
                  {formatPkr(item.lineTotalPkr)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="space-y-2.5 pt-3 border-t border-[#E6DDD0] text-sm">
            <div className="flex justify-between">
              <dt className="text-[#57514C]">Subtotal</dt>
              <dd className="tabular-nums font-medium">{formatPkr(subtotalPkr)}</dd>
            </div>
            {couponDiscountPkr > 0 && appliedCoupon && (
              <div className="flex justify-between text-[#422638]">
                <dt>Coupon ({appliedCoupon.code})</dt>
                <dd className="tabular-nums font-medium">− {formatPkr(couponDiscountPkr)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#57514C]">Delivery ({city})</dt>
              <dd className="tabular-nums font-medium">
                {!shippingQuote.supported
                  ? 'Unavailable'
                  : shippingQuote.feePkr === 0
                    ? 'Free'
                    : formatPkr(shippingQuote.feePkr)}
              </dd>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E6DDD0] text-lg font-semibold text-[#252321]">
              <dt>Final Total</dt>
              <dd className="tabular-nums">{formatPkr(grandTotalPkr)}</dd>
            </div>
          </dl>

          <button
            type="submit"
            disabled={submitting || uploadingProof || !shippingQuote.supported}
            className="w-full py-3.5 px-6 bg-[#422638] text-[#FFFCF7] text-sm font-medium tracking-wide hover:bg-[#331C2B] disabled:bg-[#9E958C] disabled:cursor-not-allowed transition-colors"
          >
            {submitting
              ? 'Recording Order...'
              : effectivePaymentMethod === 'COD'
                ? `Place Cash on Delivery Order — ${formatPkr(grandTotalPkr)}`
                : `Submit ${manualProvider === 'EASYPAISA' ? 'Easypaisa' : 'JazzCash'} Order — ${formatPkr(grandTotalPkr)}`}
          </button>

          <p className="text-xs text-[#57514C] leading-relaxed">
            By placing your order, inventory is reserved and your order number and private tracking
            token are generated upon database confirmation.
          </p>
        </div>
      </form>
    </div>
  );
}
