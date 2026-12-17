import React, { useState } from 'react';
import { 
  Bot, Send, Sparkles, Clock, X, MessageSquare, Loader2, ArrowUpRight 
} from 'lucide-react';
import { askAiDoubt } from '../../services/interactiveApi';

interface AiDoubtDrawerProps {
  lectureId: number;
  currentTimestampMs: number;
  isOpen: boolean;
  initialQuestion?: string;
  onClose: () => void;
  onJumpToTimestamp: (timestampMs: number) => void;
}

export const AiDoubtDrawer: React.FC<AiDoubtDrawerProps> = ({
  lectureId,
  currentTimestampMs,
  isOpen,
  initialQuestion,
  onClose,
  onJumpToTimestamp
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ q: string; a: string; timeStr: string; timestampMs: number }[]>([]);

  React.useEffect(() => {
    if (isOpen && initialQuestion) {
      setQuestion(initialQuestion);
    }
  }, [isOpen, initialQuestion]);

  const formatTime = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAskDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;

    const timeStr = formatTime(currentTimestampMs);
    const currentQ = question;
    setQuestion('');
    setLoading(true);

    try {
      const res = await askAiDoubt({
        lecture_id: lectureId,
        video_timestamp_ms: currentTimestampMs,
        question: currentQ
      });

      const answer = res.data?.data?.answer || 'I could not generate an answer right now.';
      setHistory(prev => [...prev, { q: currentQ, a: answer, timeStr, timestampMs: currentTimestampMs }]);
    } catch (err) {
      console.error('AI doubt error:', err);
      setHistory(prev => [...prev, { 
        q: currentQ, 
        a: 'Sorry, I encountered an error answering your question. Please try again.', 
        timeStr,
        timestampMs: currentTimestampMs
      }]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 bg-white border-l border-slate-200 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
      
      {/* Header */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-orange-50 to-indigo-50 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#993318] text-white flex items-center justify-center shadow-md shadow-[#993318]/20">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider">
              Lecture AI Tutor
            </h3>
            <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
              <Clock className="h-3 w-3 text-orange-600" />
              Synced to {formatTime(currentTimestampMs)}
            </span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-xl transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Conversation History */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {history.length === 0 ? (
          <div className="text-center py-12 px-4 space-y-3">
            <Sparkles className="h-8 w-8 text-orange-400 mx-auto" />
            <h4 className="text-xs font-bold text-slate-800">
              Ask anything about this lecture
            </h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Your doubts will be answered in real-time, contextually tied to the current video timestamp ({formatTime(currentTimestampMs)}).
            </p>
          </div>
        ) : (
          history.map((item, idx) => (
            <div key={idx} className="space-y-2 text-xs">
              <div className="p-3 bg-slate-100 rounded-2xl rounded-tr-xs text-slate-900 font-bold ml-6">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                  <span>You</span>
                  <button
                    type="button"
                    onClick={() => onJumpToTimestamp(item.timestampMs)}
                    className="text-[#993318] hover:underline font-bold cursor-pointer"
                    title="Jump video to this timestamp"
                  >
                    @{item.timeStr}
                  </button>
                </div>
                {item.q}
              </div>

              <div className="p-3.5 bg-orange-50/70 border border-orange-100 rounded-2xl rounded-tl-xs text-slate-800 mr-4 leading-relaxed whitespace-pre-wrap">
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#993318] mb-1.5">
                  <Bot className="h-3.5 w-3.5" />
                  <span>AI Tutor</span>
                </div>
                {item.a}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
            <span>AI is reviewing lecture context...</span>
          </div>
        )}
      </div>

      {/* Input Form */}
      <form onSubmit={handleAskDoubt} className="p-4 bg-slate-50 border-t border-slate-200">
        <div className="relative">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask doubt at ${formatTime(currentTimestampMs)}...`}
            className="w-full pl-3.5 pr-10 py-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#993318]/20 focus:border-[#993318]"
          />
          <button
            type="submit"
            disabled={!question.trim() || loading}
            className="absolute right-1.5 top-1.5 p-2 bg-[#993318] hover:bg-[#822a13] text-white rounded-lg transition disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

    </div>
  );
};
