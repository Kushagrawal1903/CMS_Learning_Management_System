import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Sparkles,
  Server,
  Eye,
  EyeOff,
  ClipboardPaste,
  ShieldCheck,
  Zap
} from 'lucide-react';
import {
  getUserAiKey,
  saveUserAiKey,
  UserAiKeyStatus,
} from '../../services/aiKeyApi';

interface AiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyUpdated?: (status: UserAiKeyStatus) => void;
  mandatory?: boolean;
  contextTitle?: string;
  contextSubtitle?: string;
  isInline?: boolean;
}

export const AiKeyModal: React.FC<AiKeyModalProps> = ({
  isOpen,
  onClose,
  onKeyUpdated,
  mandatory = false,
  contextTitle,
  contextSubtitle,
  isInline = false,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState<UserAiKeyStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadStatus();
      setErrorMessage(null);
      setSuccessMessage(null);
      setApiKey('');
    }
  }, [isOpen]);

  const loadStatus = async () => {
    setIsLoading(true);
    try {
      const data = await getUserAiKey();
      setStatus(data);
    } catch (err) {
      console.error('Failed to load user AI key status:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setApiKey(text.trim());
        setErrorMessage(null);
      }
    } catch {
      // Clipboard read permission might be blocked by browser
    }
  };

  const parseApiErrorMessage = (err: any): string => {
    const detail = err?.response?.data?.detail ?? err?.response?.data?.message ?? err?.message;
    if (!detail) {
      return 'Failed to verify key. Please ensure it is a valid Google AI Studio key.';
    }
    if (typeof detail === 'string') {
      return detail;
    }
    if (Array.isArray(detail)) {
      return detail
        .map((item: any) => {
          if (typeof item === 'string') return item;
          if (item?.msg) return item.msg;
          return JSON.stringify(item);
        })
        .join('. ');
    }
    if (typeof detail === 'object') {
      return detail.msg || detail.message || JSON.stringify(detail);
    }
    return String(detail);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setErrorMessage('Please enter your Google Gemini API key.');
      return;
    }

    if (cleanKey.length < 15) {
      setErrorMessage('API key is not valid, Please enter a legitimate key');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await saveUserAiKey(cleanKey);
      setStatus(updated);
      setSuccessMessage(
        mandatory
          ? 'Google Gemini API key verified! Interactive Learning unlocked.'
          : 'Google Gemini API key verified and connected successfully!'
      );
      setApiKey('');
      if (mandatory) {
        // Automatically transition into the lecture after a brief verification celebration
        setTimeout(() => {
          if (onKeyUpdated) onKeyUpdated(updated);
          onClose();
        }, 800);
      } else {
        if (onKeyUpdated) onKeyUpdated(updated);
      }
    } catch (err: any) {
      setErrorMessage(parseApiErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const modalBody = (
    <div 
      className={`relative w-full max-w-2xl md:max-w-4xl lg:max-w-5xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col ${
        isInline ? 'max-h-none shadow-blue-500/10' : 'max-h-[94dvh] sm:max-h-[90vh]'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className={`p-4 sm:p-6 text-white shrink-0 relative ${
        mandatory 
          ? 'bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-800' 
          : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700'
      }`}>
        <button
          onClick={onClose}
          aria-label={mandatory ? "Back to Courses" : "Close"}
          title={mandatory ? "Back to Courses" : "Close"}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 active:bg-white/20 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-3 sm:gap-4 pr-8">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shadow-inner shrink-0">
              <KeyRound className="text-amber-300 w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-base sm:text-xl leading-snug tracking-tight">
                  {contextTitle || (mandatory ? 'Google Gemini API Key Required' : 'Google Gemini AI Key (BYOK)')}
                </h3>
                <span className={`px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-bold uppercase tracking-wider ${
                  mandatory 
                    ? 'bg-amber-400 text-amber-950' 
                    : 'bg-emerald-400 text-emerald-950'
                }`}>
                  {mandatory ? 'Required' : 'Free Tier'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-blue-100/90 mt-1 leading-relaxed max-w-2xl">
                {contextSubtitle || (mandatory 
                  ? 'An API key is required to feed into the database to run the Interactive Learning system.' 
                  : 'Connect your personal free key for fast responses & unlimited learning')}
              </p>
            </div>
          </div>
        </div>

        {/* Content body */}
        <div className="p-4 sm:p-6 lg:p-8 overflow-y-auto space-y-4 sm:space-y-6 text-slate-700 text-xs sm:text-sm overscroll-contain">
          
          {/* Top 2-Column Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {/* Column 1: Status / Necessity */}
            {isLoading ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500 gap-2 h-full min-h-[80px]">
                <Loader2 className="animate-spin text-blue-600" size={18} />
                <span className="text-xs font-medium">Checking AI key in database...</span>
              </div>
            ) : status?.is_set ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 h-full">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="text-emerald-600 shrink-0 mt-0.5" size={18} />
                  <div>
                    <div className="font-semibold text-xs sm:text-sm text-emerald-900 flex flex-wrap items-center gap-1.5">
                      <span>Key Connected</span>
                      <span className="text-[10px] bg-emerald-200 text-emerald-800 px-1.5 py-0.5 rounded font-mono font-bold">
                        {status.masked_key || 'Active'}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-emerald-700 mt-1 leading-snug">
                      Interactive video checkpoints and real-time AI doubts are fully active.
                    </p>
                  </div>
                </div>
              </div>
            ) : mandatory ? (
              <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-start gap-2.5 h-full">
                <Sparkles className="text-indigo-600 shrink-0 mt-0.5" size={18} />
                <div>
                  <span className="font-bold text-xs sm:text-sm text-indigo-950">Why is this key necessary?</span>
                  <p className="text-[11px] sm:text-xs text-indigo-800/90 mt-1 leading-relaxed">
                    Interactive Learning needs API Key to evaluate student doubt responses, auto-generate concept quizzes, and verify lecture checkpoints with 0-latency.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 h-full">
                <Server className="text-amber-600 shrink-0 mt-0.5" size={18} />
                <div>
                  <span className="font-semibold text-xs sm:text-sm text-amber-900">Campus Local AI Server Active</span>
                  <p className="text-[11px] sm:text-xs text-amber-700 mt-1 leading-relaxed">
                    You are currently using shared campus server. Connect your free Google AI Studio key below for instant reasoning.
                  </p>
                </div>
              </div>
            )}

            {/* Column 2: How to get free key */}
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h4 className="font-bold text-[11px] sm:text-xs text-slate-800 uppercase tracking-wider">
                  Get Free Key (30 Seconds)
                </h4>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 font-semibold text-[11px] sm:text-xs hover:underline shrink-0"
                >
                  <span>Google AI Studio</span>
                  <ExternalLink size={12} />
                </a>
              </div>
              <ol className="text-[11px] sm:text-xs text-slate-600 space-y-1 list-decimal list-inside leading-relaxed">
                <li>
                  Sign in at{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 font-semibold hover:underline"
                  >
                    aistudio.google.com/apikey
                  </a>
                </li>
                <li>
                  Click <strong className="text-slate-800">"Create API key"</strong> & copy it.
                </li>
                <li>Paste below and tap Verify & Save Key.</li>
              </ol>
            </div>
          </div>

          {/* Feedback Alerts */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
              <span className="leading-relaxed">{String(errorMessage)}</span>
            </div>
          )}
          {successMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
              <span className="font-medium leading-relaxed">{successMessage}</span>
            </div>
          )}

          {/* Input Form */}
          <form onSubmit={handleSave} className="space-y-3 pt-1">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-700 mb-1.5">
                {status?.is_set ? 'Update Google Gemini API Key' : 'Paste Google Gemini API Key'}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  spellCheck="false"
                  className="w-full px-3.5 py-2.5 sm:py-3 pr-24 text-sm bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono tracking-tight shadow-2xs"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handlePaste}
                    title="Paste from clipboard"
                    className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 active:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    title={showKey ? 'Hide key' : 'Show key'}
                    className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 active:bg-slate-200 transition-colors cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors text-center cursor-pointer"
              >
                {mandatory ? 'Back to Courses' : (status?.is_set ? 'Close' : 'Skip')}
              </button>

              <button
                type="submit"
                disabled={isSaving || !apiKey.trim()}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-blue-300 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs hover:shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSaving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Verifying with Google...</span>
                  </>
                ) : (
                  <>
                    <Zap size={16} className="text-amber-300" />
                    <span>Verify & Save Key</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Privacy Note */}
          <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-[10px] sm:text-xs text-slate-400">
            <ShieldCheck size={14} className="text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Your personal key is stored securely with your account in the database and verified directly with Google.
            </span>
          </div>
        </div>
      </div>
  );

  if (isInline) {
    return modalBody;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 md:p-6 lg:p-8 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
      {modalBody}
    </div>
  );
};

export default AiKeyModal;
