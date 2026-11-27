import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { useStore } from '../../context/StoreContext.tsx';
import {
  formatPaymentStatusLabel,
  formatPkr,
  PERMITTED_FULFILMENT_TRANSITIONS,
} from '../../lib/commerceLogic.ts';
import {
  fetchAdminOrderById,
  markCodPaymentCollected,
  reviewManualPayment,
  saveOrderInternalNotes,
  saveOrderShipment,
  updateOrderFulfilmentStatus,
} from '../../services/firestoreService.ts';
import type { FulfilmentStatus, OrderRecord } from '../../types/commerce.ts';

export function AdminOrderDetailPage() {
  const { id = '' } = useParams();
  const { user, getIdToken } = useAuth();
  const { refreshStorefront, pushToast } = useStore();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payment review state
  const [reviewNotes, setReviewNotes] = useState('');
  const [proofBlobUrl, setProofBlobUrl] = useState<string | null>(null);
  const [loadingProof, setLoadingProof] = useState(false);

  // Fulfilment status state
  const [nextStatus, setNextStatus] = useState<FulfilmentStatus | ''>('');
  const [statusNote, setStatusNote] = useState('');

  // Shipment form state
  const [courierName, setCourierName] = useState('');
  const [consignmentNumber, setConsignmentNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [deliveryOutcome, setDeliveryOutcome] = useState('');

  // Internal notes
  const [internalNotes, setInternalNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const fetched = await fetchAdminOrderById(id);
        setOrder(fetched);
        if (fetched) {
          setInternalNotes(fetched.internalNotes || '');
          setCourierName(fetched.shipment?.courierName || '');
          setConsignmentNumber(fetched.shipment?.consignmentNumber || '');
          setTrackingUrl(fetched.shipment?.trackingUrl || '');
          setDeliveryOutcome(fetched.shipment?.deliveryOutcome || '');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load order.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [id]);

  useEffect(() => {
    return () => {
      if (proofBlobUrl) URL.revokeObjectURL(proofBlobUrl);
    };
  }, [proofBlobUrl]);

  const handleLoadPrivateProof = async () => {
    if (!order?.paymentProofId) return;
    setLoadingProof(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Authentication token unavailable.');
      const res = await fetch(
        `/api/v1/admin/payment-proofs/${encodeURIComponent(order.paymentProofId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Could not retrieve private payment proof.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setProofBlobUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load screenshot.');
    } finally {
      setLoadingProof(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-[#57514C]">Loading order details...</div>;
  }

  if (!order || !user) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[#991B1B]">{error || 'Order record not found.'}</p>
        <Link to="/admin/orders" className="text-xs text-[#422638] underline">
          Back to Orders
        </Link>
      </div>
    );
  }

  const adminActor = { uid: user.uid, email: user.email || 'owner' };
  const allowedNextStatuses = PERMITTED_FULFILMENT_TRANSITIONS[order.fulfilmentStatus] || [];

  const handlePaymentDecision = async (decision: 'VERIFIED_PAID' | 'NEEDS_REVIEW' | 'REJECTED') => {
    setBusy(true);
    setError(null);
    try {
      const updated = await reviewManualPayment(order, decision, reviewNotes, adminActor);
      setOrder(updated);
      setReviewNotes('');
      pushToast(`Payment status updated to ${formatPaymentStatusLabel(decision)}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment review failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkCodCollected = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await markCodPaymentCollected(order, reviewNotes, adminActor);
      setOrder(updated);
      setReviewNotes('');
      pushToast('COD payment marked collected.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update COD status.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStatus) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await updateOrderFulfilmentStatus(order, nextStatus, statusNote, adminActor);
      setOrder(updated);
      setNextStatus('');
      setStatusNote('');
      if (nextStatus === 'Cancelled') {
        void refreshStorefront();
      }
      pushToast(`Order status updated to ${updated.fulfilmentStatus}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update rejected.');
    } finally {
      setBusy(false);
    }
  };

  const handleShipmentSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await saveOrderShipment(
        order,
        {
          courierName: courierName.trim(),
          consignmentNumber: consignmentNumber.trim(),
          trackingUrl: trackingUrl.trim() || undefined,
          dispatchedAt: order.shipment?.dispatchedAt || new Date().toISOString(),
          deliveryOutcome: deliveryOutcome.trim() || undefined,
        },
        adminActor,
      );
      setOrder(updated);
      pushToast('Shipment and courier information saved.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save shipment.');
    } finally {
      setBusy(false);
    }
  };

  const handleNotesSave = async () => {
    setBusy(true);
    try {
      await saveOrderInternalNotes(order, internalNotes, adminActor);
      pushToast('Internal notes saved.', 'success');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E6DDD0]">
        <div>
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs text-[#57514C] hover:text-[#252321] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Orders</span>
          </Link>
          <h1 className="font-serif text-3xl text-[#252321]">
            Order <span className="font-mono text-2xl">{order.orderNumber}</span>
          </h1>
          <p className="text-xs text-[#57514C] mt-1">
            Placed {new Date(order.createdAt).toLocaleString('en-PK')} · Fulfilment:{' '}
            <strong className="text-[#252321]">{order.fulfilmentStatus}</strong> · Payment:{' '}
            <strong className="text-[#422638]">{formatPaymentStatusLabel(order.paymentStatus)}</strong>
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-[#FFF5F5] border border-[#B91C1C] p-4 text-xs text-[#7F1D1D]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Items Snapshot, Customer & Timeline */}
        <div className="lg:col-span-7 space-y-6">
          {/* Immutable Order Items Snapshot */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
            <h2 className="font-serif text-2xl text-[#252321]">
              Ordered Products (Immutable Snapshot)
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6DDD0] text-[#57514C]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Product</th>
                  <th className="py-2 pr-3 font-medium">SKU</th>
                  <th className="py-2 pr-3 text-right font-medium">Unit</th>
                  <th className="py-2 pr-3 text-right font-medium">Qty</th>
                  <th className="py-2 text-right font-medium">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0]">
                {order.items.map((item) => (
                  <tr key={`${item.productId}-${item.variantId}`}>
                    <td className="py-2.5 pr-3 font-medium">
                      {item.productName} ({item.sizeLabel})
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#57514C]">{item.sku}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">
                      {formatPkr(item.unitPricePkr)}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 text-right tabular-nums font-medium">
                      {formatPkr(item.lineTotalPkr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className="pt-3 border-t border-[#E6DDD0] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#57514C]">Subtotal</dt>
                <dd className="tabular-nums">{formatPkr(order.subtotalPkr)}</dd>
              </div>
              {order.discountPkr > 0 && (
                <div className="flex justify-between text-[#422638]">
                  <dt>Coupon ({order.couponCode || 'Applied'})</dt>
                  <dd className="tabular-nums">− {formatPkr(order.discountPkr)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#57514C]">Delivery Fee</dt>
                <dd className="tabular-nums">{formatPkr(order.shippingFeePkr)}</dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E6DDD0] text-sm font-semibold">
                <dt>Grand Total</dt>
                <dd className="tabular-nums">{formatPkr(order.grandTotalPkr)}</dd>
              </div>
            </dl>
          </section>

          {/* Customer & Full Delivery Address */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-3 text-xs">
            <h2 className="font-serif text-2xl text-[#252321]">Customer & Delivery Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-[#57514C]">Full Name</p>
                <p className="font-medium text-[#252321]">{order.customer.fullName}</p>
              </div>
              <div>
                <p className="text-[#57514C]">Mobile Number</p>
                <p className="font-mono font-medium text-[#252321]">{order.customer.phone}</p>
              </div>
              {order.customer.email && (
                <div>
                  <p className="text-[#57514C]">Email</p>
                  <p className="font-medium text-[#252321]">{order.customer.email}</p>
                </div>
              )}
              {order.customer.alternatePhone && (
                <div>
                  <p className="text-[#57514C]">Alternate Contact</p>
                  <p className="font-mono font-medium text-[#252321]">
                    {order.customer.alternatePhone}
                  </p>
                </div>
              )}
              <div className="sm:col-span-2">
                <p className="text-[#57514C]">Delivery Address</p>
                <p className="font-medium text-[#252321]">
                  {order.customer.fullAddress}, {order.customer.area}, {order.customer.city},{' '}
                  {order.customer.province}
                  {order.customer.postalCode ? ` (${order.customer.postalCode})` : ''}
                </p>
              </div>
              {order.customer.landmark && (
                <div>
                  <p className="text-[#57514C]">Landmark</p>
                  <p className="text-[#252321]">{order.customer.landmark}</p>
                </div>
              )}
              {order.customer.deliveryInstructions && (
                <div>
                  <p className="text-[#57514C]">Instructions</p>
                  <p className="text-[#252321]">{order.customer.deliveryInstructions}</p>
                </div>
              )}
            </div>
          </section>

          {/* Status History */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
            <h2 className="font-serif text-2xl text-[#252321]">Status & Audit Timeline</h2>
            <ol className="space-y-3 border-l border-[#D4C7B4] ml-2 pl-5 text-xs">
              {[...order.statusHistory].reverse().map((h, i) => (
                <li key={i} className="space-y-0.5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-[#252321]">{h.status}</span>
                    <span className="font-mono text-[#57514C]">
                      {new Date(h.timestamp).toLocaleString('en-PK')}
                    </span>
                  </div>
                  <p className="text-[#57514C]">{h.note}</p>
                  <p className="text-[11px] text-[#7A6338]">Actor: {h.actor}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right: Payment Verification, Fulfilment Transitions, Shipment & Notes */}
        <div className="lg:col-span-5 space-y-6">
          {/* Payment Verification Card */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
            <h2 className="font-serif text-2xl text-[#252321]">Payment Verification</h2>
            <div className="text-xs space-y-1.5">
              <p>
                Method:{' '}
                <strong>
                  {order.paymentMethod === 'COD'
                    ? 'Cash on Delivery'
                    : `Manual Transfer (${order.paymentProvider})`}
                </strong>
              </p>
              <p>
                Current Status:{' '}
                <strong className="text-[#422638]">
                  {formatPaymentStatusLabel(order.paymentStatus)}
                </strong>
              </p>
              {order.paymentReference && (
                <p>
                  Customer Reference: <span className="font-mono">{order.paymentReference}</span>
                </p>
              )}
              {order.paymentReviewedBy && (
                <p className="text-[#57514C]">
                  Last reviewed by {order.paymentReviewedBy} at{' '}
                  {order.paymentReviewedAt
                    ? new Date(order.paymentReviewedAt).toLocaleString('en-PK')
                    : ''}
                </p>
              )}
            </div>

            {order.paymentMethod === 'OTHER_MANUAL' && (
              <div className="space-y-3 pt-2 border-t border-[#E6DDD0]">
                {order.paymentProofId && (
                  <div className="space-y-2">
                    {!proofBlobUrl ? (
                      <button
                        type="button"
                        disabled={loadingProof}
                        onClick={handleLoadPrivateProof}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#422638] text-[#422638] text-xs font-medium hover:bg-[#F7F3EB]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>
                          {loadingProof
                            ? 'Decrypting & Fetching Proof...'
                            : 'Load Private Payment Screenshot'}
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <img
                          src={proofBlobUrl}
                          alt="Customer manual payment screenshot"
                          className="w-full max-h-72 object-contain border border-[#D4C7B4] bg-[#F7F3EB]"
                        />
                        <p className="text-[11px] text-[#57514C]">
                          Served via authenticated admin-only endpoint ({order.paymentProofName}).
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Independent verification note (e.g. Verified in Easypaisa statement TID #...)"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
                />

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePaymentDecision('VERIFIED_PAID')}
                    className="py-2 px-2 bg-[#422638] text-[#FFFCF7] text-xs font-medium hover:bg-[#331C2B]"
                  >
                    Verify / Paid
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePaymentDecision('NEEDS_REVIEW')}
                    className="py-2 px-2 border border-[#B39A68] text-[#7A6338] text-xs font-medium hover:bg-[#F7F3EB]"
                  >
                    Needs Review
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePaymentDecision('REJECTED')}
                    className="py-2 px-2 border border-[#B91C1C] text-[#991B1B] text-xs font-medium hover:bg-[#FFF5F5]"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}

            {order.paymentMethod === 'COD' && order.paymentStatus !== 'COD_COLLECTED' && (
              <div className="pt-2 border-t border-[#E6DDD0] space-y-2">
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Courier settlement / cash collection note"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleMarkCodCollected}
                  className="w-full py-2 bg-[#252321] text-[#FFFCF7] text-xs font-medium hover:bg-[#422638]"
                >
                  Confirm COD Funds Collected
                </button>
              </div>
            )}
          </section>

          {/* Fulfilment Transition Card */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
            <h2 className="font-serif text-2xl text-[#252321]">Fulfilment Status</h2>
            {allowedNextStatuses.length === 0 ? (
              <p className="text-xs text-[#57514C]">
                This order is in a terminal state ({order.fulfilmentStatus}).
              </p>
            ) : (
              <form onSubmit={handleStatusUpdate} className="space-y-3">
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as FulfilmentStatus)}
                  required
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
                >
                  <option value="">Select next status...</option>
                  {allowedNextStatuses.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Status transition note (visible on tracking timeline)"
                  className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy || !nextStatus}
                  className="w-full py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium hover:bg-[#331C2B] disabled:opacity-50"
                >
                  Update Status
                </button>
              </form>
            )}
          </section>

          {/* Shipment & Courier Card */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-3">
            <h2 className="font-serif text-2xl text-[#252321]">Courier & Dispatch</h2>
            <form onSubmit={handleShipmentSave} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                placeholder="Courier Name (e.g. TCS / Leopards / PostEx)"
                className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
              />
              <input
                type="text"
                required
                value={consignmentNumber}
                onChange={(e) => setConsignmentNumber(e.target.value)}
                placeholder="Consignment / Tracking Number"
                className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 font-mono"
              />
              <input
                type="url"
                value={trackingUrl}
                onChange={(e) => setTrackingUrl(e.target.value)}
                placeholder="Courier Tracking URL (https://...)"
                className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
              />
              <input
                type="text"
                value={deliveryOutcome}
                onChange={(e) => setDeliveryOutcome(e.target.value)}
                placeholder="Delivery outcome note (optional)"
                className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 bg-[#252321] text-[#FFFCF7] font-medium hover:bg-[#422638]"
              >
                Save Shipment Record
              </button>
            </form>
          </section>

          {/* Internal Notes */}
          <section className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-3">
            <h2 className="font-serif text-xl text-[#252321]">Internal Notes (Private)</h2>
            <textarea
              rows={3}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Private operational notes (never shown to customers)"
              className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleNotesSave}
              className="px-4 py-2 border border-[#252321] text-xs font-medium hover:bg-[#F7F3EB]"
            >
              Save Notes
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
