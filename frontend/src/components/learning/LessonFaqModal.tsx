import React, { useState, useEffect } from 'react';
import { 
  HelpCircle, Plus, Trash2, Sparkles, X, ChevronDown, ChevronUp, Loader2, Save 
} from 'lucide-react';
import { 
  FaqItem, getLectureFaqs, addLectureFaq, deleteLectureFaq, generateLectureFaqs 
} from '../../services/interactiveApi';

interface LessonFaqModalProps {
  lectureId: number;
  isOpen: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}

export const LessonFaqModal: React.FC<LessonFaqModalProps> = ({
  lectureId,
  isOpen,
  onClose,
  onCountChange
}) => {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Form state
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newCategory, setNewCategory] = useState('General');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchFaqs = async () => {
    setLoading(true);
    try {
      const res = await getLectureFaqs(lectureId);
      const list = res.data?.data || [];
      setFaqs(list);
      onCountChange?.(list.length);
    } catch (err) {
      console.error('Error fetching FAQs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchFaqs();
    }
  }, [isOpen, lectureId]);

  const handleAddFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newAnswer.trim()) return;

    try {
      await addLectureFaq(lectureId, {
        question: newQuestion,
        answer: newAnswer,
        category: newCategory
      });
      setNewQuestion('');
      setNewAnswer('');
      setIsAdding(false);
      fetchFaqs();
    } catch (err) {
      console.error('Failed to add FAQ:', err);
      alert('Error creating FAQ');
    }
  };

  const handleDeleteFaq = async (faqId: number) => {
    if (!window.confirm('Delete this FAQ?')) return;
    try {
      await deleteLectureFaq(lectureId, faqId);
      fetchFaqs();
    } catch (err) {
      console.error('Failed to delete FAQ:', err);
    }
  };

  const handleGenerateAi = async () => {
    setIsGenerating(true);
    try {
      await generateLectureFaqs(lectureId, 3);
      fetchFaqs();
    } catch (err) {
      console.error('Failed to AI-generate FAQs:', err);
      alert('Error generating FAQs with AI');
    } finally {
      setIsGenerating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        
        {/* Header */}
        <div className="p-6 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-orange-100 text-[#993318] flex items-center justify-center">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Lecture FAQs & Knowledge Base
              </h2>
              <p className="text-xs text-slate-500">
                Provide answers to common student questions for this video lecture
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action bar */}
        <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIsAdding(!isAdding)}
            className="px-3.5 py-1.5 bg-[#993318] text-white rounded-xl text-xs font-bold hover:bg-[#822a13] transition flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isAdding ? 'Cancel' : 'Add FAQ'}</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateAi}
            className="px-3.5 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold hover:bg-purple-100 transition flex items-center gap-1.5 disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-purple-600" />}
            <span>AI Generate FAQs</span>
          </button>
        </div>

        {/* Content list */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* Add form */}
          {isAdding && (
            <form onSubmit={handleAddFaq} className="p-4 bg-orange-50/50 border border-orange-200 rounded-2xl space-y-3">
              <h4 className="text-xs font-bold text-slate-800">Add New FAQ</h4>
              <div>
                <input
                  type="text"
                  placeholder="Question (e.g., What is the definition of regular grammar?)"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold"
                  required
                />
              </div>
              <div>
                <textarea
                  rows={3}
                  placeholder="Answer..."
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-3 py-1.5 bg-white text-slate-600 text-xs font-bold rounded-lg border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#993318] text-white text-xs font-bold rounded-lg shadow-xs"
                >
                  Save FAQ
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="text-center py-10 text-xs text-slate-400">Loading FAQs...</div>
          ) : faqs.length === 0 ? (
            <div className="text-center py-12 text-slate-400 space-y-2">
              <HelpCircle className="h-8 w-8 mx-auto text-slate-300" />
              <p className="text-xs font-bold text-slate-600">No FAQs added yet</p>
              <p className="text-[11px] text-slate-400">Click "AI Generate FAQs" or add one manually above.</p>
            </div>
          ) : (
            faqs.map((faq) => {
              const isOpen = expandedId === faq.id;
              return (
                <div key={faq.id} className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  <div
                    onClick={() => setExpandedId(isOpen ? null : faq.id)}
                    className="p-4 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer flex items-center justify-between gap-3"
                  >
                    <span className="text-xs font-bold text-slate-900 flex-1">
                      {faq.question}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFaq(faq.id);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                        title="Delete FAQ"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                    </div>
                  </div>
                  {isOpen && (
                    <div className="p-4 text-xs text-slate-600 bg-white border-t border-slate-100 leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

      </div>
    </div>
  );
};
