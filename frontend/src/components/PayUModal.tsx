import React, { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { PayUCheckoutForm } from '../types';

interface Props {
  formData: PayUCheckoutForm;
  onCancel?: () => void;
}

export const PayUModal: React.FC<Props> = ({ formData, onCancel }) => {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    // Automatically submit form to PayU gateway
    if (formRef.current) {
      formRef.current.submit();
    }
  }, [formData]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl text-center border border-slate-100 animate-in fade-in zoom-in-95">
        <div className="p-4 bg-orange-50 text-[#993318] rounded-2xl inline-flex mb-4">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">Connecting to PayU Gateway</h3>
        <p className="text-xs text-slate-500 mb-6 leading-relaxed">
          Redirecting to PayU secure payment gateway to complete your transaction for <strong>₹{formData.amount}</strong>. Please do not refresh or close this window.
        </p>

        {/* Hidden Form targeting PayU sandbox / live */}
        <form
          ref={formRef}
          action={formData.action_url}
          method="POST"
          className="hidden"
        >
          <input type="hidden" name="key" value={formData.key} />
          <input type="hidden" name="txnid" value={formData.txnid} />
          <input type="hidden" name="amount" value={formData.amount} />
          <input type="hidden" name="productinfo" value={formData.productinfo} />
          <input type="hidden" name="firstname" value={formData.firstname} />
          <input type="hidden" name="email" value={formData.email} />
          <input type="hidden" name="phone" value={formData.phone} />
          <input type="hidden" name="surl" value={formData.surl} />
          <input type="hidden" name="furl" value={formData.furl} />
          <input type="hidden" name="hash" value={formData.hash} />
          <input type="hidden" name="udf1" value={formData.udf1} />
          <input type="hidden" name="udf2" value={formData.udf2} />
          <input type="hidden" name="udf3" value={formData.udf3} />
          <input type="hidden" name="udf4" value={formData.udf4} />
          <input type="hidden" name="udf5" value={formData.udf5} />
        </form>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-slate-400 hover:text-slate-600 transition-colors"
          >
            Cancel and Return
          </button>
        )}
      </div>
    </div>
  );
};
