import { useMemo, useState } from "react";
import { CreditCard, Smartphone, XCircle } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { Button } from "./Button.jsx";

function formatInr(minor) {
  const n = Number(minor || 0) / 100;
  return `₹${n.toFixed(0)}`;
}

export function PaymentSimulatorModal({ isOpen, onClose, checkout, onConfirm }) {
  const [method, setMethod] = useState("upi"); // upi | card
  const [action, setAction] = useState("success"); // success | fail

  const amountMinor = useMemo(() => Number(checkout?.order?.amount?.amount ?? 0), [checkout]);
  const currency = String(checkout?.order?.amount?.currency || "INR");
  const pricing = checkout?.pricing || null;
  const mode = String(pricing?.mode || checkout?.order?.breakdown?.mode || "");
  const platformFeeMinor = Number(pricing?.platformFeeMinor ?? checkout?.order?.breakdown?.platformFeeMinor ?? 0) || 0;
  const doctorFeeMinor = Number(pricing?.doctorFeeMinor ?? checkout?.order?.breakdown?.doctorFeeMinor ?? 0) || 0;
  const dueAtClinicMinor = Number(pricing?.doctorFeeDueAtClinicMinor ?? 0) || 0;
  const cancelFullHours = checkout?.policy?.cancelFullRefundHours ?? 6;
  const cancelPartialHours = checkout?.policy?.cancelPartialRefundHours ?? 1;
  const cancelPartialPercent = checkout?.policy?.cancelPartialRefundPercent ?? 50;

  const disabled = !checkout?.order?.id;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pay securely (Simulated)"
      footer={(
        <>
          <Button variant="outline" fullWidth={false} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            fullWidth={false}
            disabled={disabled}
            onClick={() => {
              if (action === "fail") return onClose?.();
              onConfirm?.({ paymentOrderId: checkout?.order?.id, method });
            }}
          >
            Confirm payment
          </Button>
        </>
      )}
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-black uppercase tracking-wide text-slate-600">Amount</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {currency === "INR" ? formatInr(amountMinor) : `${amountMinor} ${currency}`}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            This is a simulator checkout. No real money will be charged.
          </div>
        </div>

        {pricing ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-black uppercase tracking-wide text-slate-600">Price breakup</div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Platform fee</span>
                <span className="font-extrabold text-slate-900">{formatInr(platformFeeMinor)}</span>
              </div>
              {mode !== "platform_fee_only" ? (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Doctor fee (online)</span>
                  <span className="font-extrabold text-slate-900">{formatInr(doctorFeeMinor)}</span>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Doctor fee (pay at clinic)</span>
                  <span className="font-extrabold text-slate-900">{formatInr(dueAtClinicMinor)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-slate-600">Pay now</span>
                <span className="font-extrabold text-slate-900">{formatInr(amountMinor)}</span>
              </div>
            </div>
            {mode === "platform_fee_only" ? (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="font-extrabold">Important:</span> Paying the platform fee does not reduce the doctor’s clinic fee.
              </div>
            ) : null}
          </div>
        ) : null}

        {checkout?.policy ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-black uppercase tracking-wide text-slate-600">Cancellation & no-show</div>
            <div className="mt-2 text-xs text-slate-600 space-y-1 leading-relaxed">
              <div>Doctor cancels/rejects: <span className="font-bold text-slate-800">100% refund</span></div>
              <div>
                Patient cancels &gt; {cancelFullHours}h: <span className="font-bold text-slate-800">platform fee is non-refundable</span>
              </div>
              <div>
                {cancelFullHours}h to {cancelPartialHours}h: <span className="font-bold text-slate-800">{cancelPartialPercent}% refund</span> (excluding platform fee)
              </div>
              <div>No-show: <span className="font-bold text-slate-800">no refund</span></div>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMethod("upi")}
            className={[
              "rounded-2xl border p-4 text-left transition",
              method === "upi" ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white hover:bg-slate-50",
            ].join(" ")}
          >
            <div className="flex items-center gap-2 font-extrabold">
              <Smartphone className="h-4 w-4" /> UPI
            </div>
            <div className="mt-1 text-xs opacity-80">Pay using UPI (simulated)</div>
          </button>
          <button
            type="button"
            onClick={() => setMethod("card")}
            className={[
              "rounded-2xl border p-4 text-left transition",
              method === "card" ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white hover:bg-slate-50",
            ].join(" ")}
          >
            <div className="flex items-center gap-2 font-extrabold">
              <CreditCard className="h-4 w-4" /> Card
            </div>
            <div className="mt-1 text-xs opacity-80">Pay using card (simulated)</div>
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-black uppercase tracking-wide text-slate-600">Simulation</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAction("success")}
              className={[
                "h-9 rounded-xl border px-3 text-xs font-black",
                action === "success" ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
              ].join(" ")}
            >
              Success
            </button>
            <button
              type="button"
              onClick={() => setAction("fail")}
              className={[
                "h-9 rounded-xl border px-3 text-xs font-black inline-flex items-center gap-2",
                action === "fail" ? "border-rose-600 bg-rose-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
              ].join(" ")}
            >
              <XCircle className="h-4 w-4" /> Fail
            </button>
          </div>
          {action === "fail" ? (
            <div className="mt-3 text-xs text-rose-700 font-semibold">
              Fail will close the modal (as if payment failed). You can retry later.
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

