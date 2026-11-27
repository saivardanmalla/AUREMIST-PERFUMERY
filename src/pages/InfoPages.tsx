import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SafeImage } from '../components/SafeImage.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { ASSET_IMAGES } from '../data/seedData.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { formatPkr } from '../lib/commerceLogic.ts';

function PolicyShell({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 py-12 lg:py-16 space-y-8">
      <header className="pb-6 border-b border-[#E6DDD0] space-y-2">
        <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">{kicker}</p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#252321]">{title}</h1>
      </header>
      <div className="space-y-6 text-sm sm:text-base text-[#57514C] leading-relaxed">{children}</div>
    </article>
  );
}

export function AboutPage() {
  useDocumentMeta({
    title: 'About Our House — AUREMIST Perfumery',
    description: 'Learn about AUREMIST Perfumery by VIRELEO, our olfactory philosophy, and transparent presentation.',
  });

  return (
    <PolicyShell kicker="Our House" title="AUREMIST Perfumery">
      <div className="aspect-[16/9] border border-[#E6DDD0] overflow-hidden bg-[#E6DDD0]">
        <SafeImage
          src={ASSET_IMAGES.atelierPackaging}
          alt="AUREMIST Perfumery atelier table"
          fallbackTitle="AUREMIST Atelier"
          className="w-full h-full object-cover"
        />
      </div>
      <p>
        AUREMIST Perfumery is a luxury fragrance retail platform developed for Pakistan under
        VIRELEO. Guided by the principle <em>“Find the notes that feel like you,”</em> our
        storefront prioritizes transparent olfactory documentation—listing top, heart, and base
        notes, bottle sizes, concentrations, and wear contexts without exaggerated marketing claims.
      </p>
      <h2 className="font-serif text-2xl text-[#252321] pt-2">Commitments</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>Clear pricing in Pakistani Rupees (PKR) with server-verified totals and coupons.</li>
        <li>Accessible guest checkout supporting Cash on Delivery, Easypaisa, and JazzCash.</li>
        <li>Independent administrator verification for all prepaid mobile wallet transfers.</li>
        <li>
          Demonstration catalogue items and shipping settings are explicitly marked until commercial
          stock and courier contracts are finalized by VIRELEO management.
        </li>
      </ul>
    </PolicyShell>
  );
}

export function ContactPage() {
  const { settings, pushToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  useDocumentMeta({
    title: 'Contact Concierge — AUREMIST Perfumery',
    description: 'Reach AUREMIST Perfumery client care for order assistance and fragrance guidance.',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) {
      pushToast('Please provide your name and inquiry message.', 'error');
      return;
    }
    setSent(true);
    pushToast('Your message has been logged for client care review.', 'success');
  };

  return (
    <PolicyShell kicker="Client Care" title="Contact Concierge">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 space-y-4 bg-[#FFFCF7] border border-[#E6DDD0] p-6">
          <h2 className="font-serif text-2xl text-[#252321]">Direct Channels</h2>
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-[#57514C]">Email</p>
              <p className="font-medium text-[#252321]">{settings.supportEmail}</p>
            </div>
            <div>
              <p className="text-xs text-[#57514C]">Phone / Payment Assistance</p>
              <p className="font-mono font-medium text-[#252321]">{settings.supportPhone}</p>
            </div>
            <div>
              <p className="text-xs text-[#57514C]">Order Tracking</p>
              <Link to="/track-order" className="text-[#422638] underline">
                Check status with your Order Number
              </Link>
            </div>
          </div>
        </div>

        <div className="md:col-span-7 bg-[#FFFCF7] border border-[#E6DDD0] p-6">
          {sent ? (
            <div className="space-y-3 py-6">
              <h2 className="font-serif text-2xl text-[#252321]">Message Received</h2>
              <p className="text-sm text-[#57514C]">
                Thank you, {name}. Our concierge team will respond via the contact details you
                provided.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="cnt-name" className="block text-xs font-medium text-[#57514C] mb-1">
                  Your Name *
                </label>
                <input
                  id="cnt-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
                />
              </div>
              <div>
                <label htmlFor="cnt-email" className="block text-xs font-medium text-[#57514C] mb-1">
                  Email or Mobile Number
                </label>
                <input
                  id="cnt-email"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
                />
              </div>
              <div>
                <label htmlFor="cnt-msg" className="block text-xs font-medium text-[#57514C] mb-1">
                  Message *
                </label>
                <textarea
                  id="cnt-msg"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B]"
              >
                Send Inquiry
              </button>
            </form>
          )}
        </div>
      </div>
    </PolicyShell>
  );
}

export function FaqPage() {
  const { settings } = useStore();
  useDocumentMeta({
    title: 'FAQ — AUREMIST Perfumery',
    description: 'Frequently asked questions about ordering, Cash on Delivery, Easypaisa, JazzCash, and fragrance care.',
  });

  const faqs = [
    {
      q: 'Do I need an account to place an order?',
      a: 'No. AUREMIST supports full guest checkout across all supported Pakistan delivery zones. You receive an Order Number and a private Access Token immediately after confirmation.',
    },
    {
      q: 'Which payment methods are accepted?',
      a: `We offer two options at checkout: Cash on Delivery (available in eligible cities) and Other Payment Methods supporting manual Easypaisa or JazzCash transfers to ${settings.paymentRecipientNumber} with confirmation screenshot upload.`,
    },
    {
      q: 'How are Easypaisa and JazzCash payments verified?',
      a: 'Uploading a screenshot submits your order with status Awaiting Verification. An authorized store administrator independently checks the account for actual receipt of funds before approving and dispatching the order.',
    },
    {
      q: 'How can I check my order status?',
      a: 'Visit the Track Order page and enter your Order Number together with either the mobile number used at checkout or your Order Access Token.',
    },
    {
      q: 'How should I store my fragrance bottle?',
      a: 'Keep flacons upright inside their box in a cool, dry place away from direct sunlight, radiators, or bathroom steam to preserve top and heart note integrity.',
    },
  ];

  return (
    <PolicyShell kicker="Client Guidance" title="Frequently Asked Questions">
      <div className="divide-y divide-[#E6DDD0] border-t border-b border-[#E6DDD0]">
        {faqs.map((item, idx) => (
          <details key={idx} className="py-5 group" open={idx === 0}>
            <summary className="font-serif text-xl text-[#252321] list-none flex items-center justify-between gap-4">
              <span>{item.q}</span>
              <span className="text-xs font-sans text-[#7A6338] shrink-0">Toggle</span>
            </summary>
            <p className="mt-3 text-sm text-[#57514C] leading-relaxed">{item.a}</p>
          </details>
        ))}
      </div>
    </PolicyShell>
  );
}

export function ShippingDeliveryPage() {
  const { shippingZones, settings } = useStore();
  useDocumentMeta({
    title: 'Shipping & Delivery — AUREMIST Perfumery',
    description: 'Configured Pakistan delivery zones, demonstration shipping fees, COD availability, and dispatch estimates.',
  });

  return (
    <PolicyShell kicker="Pakistan Logistics" title="Shipping & Delivery">
      <p>{settings.demoNotice}</p>
      <div className="overflow-x-auto bg-[#FFFCF7] border border-[#E6DDD0]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E6DDD0] bg-[#F7F3EB] text-xs text-[#57514C]">
            <tr>
              <th className="px-4 py-3 font-medium">Zone</th>
              <th className="px-4 py-3 font-medium">Cities Covered</th>
              <th className="px-4 py-3 font-medium text-right">Fee</th>
              <th className="px-4 py-3 font-medium text-right">Free Threshold</th>
              <th className="px-4 py-3 font-medium">COD</th>
              <th className="px-4 py-3 font-medium">Estimate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {shippingZones
              .filter((z) => z.isActive)
              .map((zone) => (
                <tr key={zone.id}>
                  <td className="px-4 py-3 font-medium text-[#252321]">{zone.name}</td>
                  <td className="px-4 py-3 text-xs text-[#57514C]">{zone.cities.join(', ')}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatPkr(zone.feePkr)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {zone.freeThresholdPkr > 0 ? formatPkr(zone.freeThresholdPkr) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {zone.codAvailable ? 'Available' : 'Prepaid Only'}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#57514C]">{zone.deliveryWindow}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[#57514C]">
        Prepaid Easypaisa and JazzCash orders are dispatched only after independent verification of
        funds by our operations team.
      </p>
    </PolicyShell>
  );
}

export function ReturnsRefundsPage() {
  useDocumentMeta({
    title: 'Returns & Refunds — AUREMIST Perfumery',
    description: 'AUREMIST Perfumery return eligibility, damaged parcel reporting, and refund procedure.',
  });

  return (
    <PolicyShell kicker="Client Protection" title="Returns & Refunds">
      <p>
        Due to hygiene and fragrance preservation standards, opened or sprayed perfume bottles cannot
        be returned unless the bottle arrived damaged, leaking, or incorrect.
      </p>
      <h2 className="font-serif text-2xl text-[#252321]">Eligibility</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>
          Unopened bottles with intact factory cellophane and packaging may be requested for return
          within 7 days of delivery.
        </li>
        <li>
          Damaged or incorrect items should be reported within 48 hours of delivery along with your
          Order Number and photographs of the outer box and bottle.
        </li>
        <li>
          Approved refunds for prepaid orders are issued back via Easypaisa, JazzCash, or bank
          transfer after inspection.
        </li>
      </ul>
    </PolicyShell>
  );
}

export function PrivacyPolicyPage() {
  useDocumentMeta({
    title: 'Privacy Policy — AUREMIST Perfumery',
    description: 'How AUREMIST Perfumery collects, protects, and restricts access to customer order information and payment proofs.',
  });

  return (
    <PolicyShell kicker="Privacy & Data Protection" title="Privacy Policy">
      <p>
        AUREMIST Perfumery collects only the contact and delivery details necessary to fulfil your
        fragrance order across Pakistan.
      </p>
      <h2 className="font-serif text-2xl text-[#252321]">Order & Payment Proof Privacy</h2>
      <ul className="list-disc pl-5 space-y-2">
        <li>
          Full customer names, phone numbers, and street addresses are stored in restricted order
          records accessible only to authorized store administrators.
        </li>
        <li>
          Easypaisa and JazzCash payment screenshots are stored privately outside public web
          directories and served strictly over authenticated administrator requests.
        </li>
        <li>
          Order tracking requires both your Order Number and your checkout mobile number or private
          Order Access Token—never exposing full street addresses or internal notes.
        </li>
      </ul>
    </PolicyShell>
  );
}

export function TermsConditionsPage() {
  useDocumentMeta({
    title: 'Terms & Conditions — AUREMIST Perfumery',
    description: 'Terms governing purchases, pricing in PKR, manual payment verification, and delivery on AUREMIST Perfumery.',
  });

  return (
    <PolicyShell kicker="Store Terms" title="Terms & Conditions">
      <p>
        All prices on AUREMIST Perfumery are quoted in Pakistani Rupees (PKR). Final order totals,
        coupon discounts, and shipping fees are verified authoritatively during checkout submission.
      </p>
      <ul className="list-disc pl-5 space-y-2">
        <li>
          Orders placed with Easypaisa or JazzCash remain in Payment Pending Verification until
          actual receipt of funds is confirmed by the store owner.
        </li>
        <li>
          Orders cancelled before dispatch restore variant stock to active inventory in accordance
          with store policy.
        </li>
        <li>
          Demonstration catalogue entries and shipping estimates shown during project evaluation are
          for demonstration purposes until commercial launch approval by VIRELEO.
        </li>
      </ul>
    </PolicyShell>
  );
}
