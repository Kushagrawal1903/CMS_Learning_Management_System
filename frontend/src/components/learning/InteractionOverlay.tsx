import React, { useState, useEffect } from 'react';
import { Interaction, submitInteractionResponse } from '../../services/interactiveApi';
import { 
  CheckCircle2, XCircle, HelpCircle, 
  RotateCcw, Award, X, Check, ArrowRight
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface InteractionOverlayProps {
  interaction: Interaction;
  lessonId: number;
  onClose: () => void;
  onJumpToTimestamp?: (timestampMs: number) => void;
  onResponseSubmitted?: (interactionId: number, isCorrect: boolean | null, score: number, responseData: any) => void;
}

export const InteractionOverlay: React.FC<InteractionOverlayProps> = ({
  interaction,
  lessonId,
  onClose,
  onJumpToTimestamp,
  onResponseSubmitted
}) => {
  const cfg = interaction.config_json || {};
  const [selectedOption, setSelectedOption] = useState<number | null>(
    interaction.student_response?.response?.selected_option ?? null
  );
  const [submitted, setSubmitted] = useState<boolean>(!!interaction.student_response);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(
    interaction.student_response?.is_correct !== undefined && interaction.student_response?.is_correct !== null
      ? Boolean(interaction.student_response.is_correct)
      : null
  );
  const [feedback, setFeedback] = useState<string>(
    interaction.student_response?.is_correct !== undefined && interaction.student_response?.is_correct !== null
      ? (cfg.explanation || (Boolean(interaction.student_response.is_correct) ? 'Correct answer!' : 'Incorrect answer.'))
      : ''
  );
  const [submitting, setSubmitting] = useState(false);

  // Reset local answer state whenever switching to a different interaction
  useEffect(() => {
    const nextCfg = interaction.config_json || {};
    setSelectedOption(interaction.student_response?.response?.selected_option ?? null);
    setSubmitted(!!interaction.student_response);
    const prevCorrect =
      interaction.student_response?.is_correct !== undefined &&
      interaction.student_response?.is_correct !== null
        ? Boolean(interaction.student_response.is_correct)
        : null;
    setIsCorrect(prevCorrect);
    setFeedback(
      prevCorrect !== null
        ? nextCfg.explanation || (prevCorrect ? 'Correct answer!' : 'Incorrect answer.')
        : ''
    );
    setSubmitting(false);
  }, [interaction.id]);


  // Allow closing via Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmitQuiz = async () => {
    if (selectedOption === null) return;
    setSubmitting(true);
    try {
      const res = await submitInteractionResponse({
        interaction_id: interaction.id,
        lesson_id: lessonId,
        response_json: { selected_option: selectedOption }
      });
      if (res.data && res.data.data) {
        const correct = res.data.data.is_correct ?? false;
        const score = res.data.data.score ?? (correct ? 1 : 0);
        setIsCorrect(correct);
        setFeedback(res.data.data.explanation || (correct ? 'Excellent! That is correct.' : 'Good attempt. Review the explanation below.'));
        setSubmitted(true);
        onResponseSubmitted?.(interaction.id, correct, score, { selected_option: selectedOption });
        if (correct) {
          try {
            confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
          } catch (e) {}
        }
      }
    } catch (err) {
      console.error('Error submitting quiz response:', err);
    } finally {
      setSubmitting(false);
    }
  };



  const handleRewindAndWatch = () => {
    if (onJumpToTimestamp) {
      onJumpToTimestamp(Math.max(0, interaction.timestamp_ms - 10000));
    }
    onClose();
  };

  return (
    <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200 select-none">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94%] text-slate-800 animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/90 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
              <HelpCircle size={15} />
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              QUIZ CHECKPOINT
            </span>
          </div>

          {/* Close / Skip button is ALWAYS accessible */}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
            title="Close Checkpoint & Resume Video (Esc)"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 min-h-0 scrollbar-thin">
          
          {/* ================= QUIZ MODE ================= */}
          {interaction.type === 'quiz' && (
            <div className="space-y-3">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                {cfg.question || interaction.title || 'Knowledge Check'}
              </h3>

              <div className="space-y-2">
                {(cfg.options || []).map((opt: string, idx: number) => {
                  const isSelected = selectedOption === idx;
                  const correctIdx = cfg.correct_option_idx ?? cfg.correct_option_index ?? 0;
                  const isAnswerKey = submitted && correctIdx === idx;
                  const isWrongChoice = submitted && isSelected && !isCorrect;

                  let borderStyle = 'border-slate-200 hover:border-slate-300 bg-slate-50/70 hover:bg-slate-100 text-slate-800';
                  if (isSelected && !submitted) {
                    borderStyle = 'border-blue-500 bg-blue-50 text-blue-900 shadow-2xs font-medium';
                  } else if (isAnswerKey) {
                    borderStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium';
                  } else if (isWrongChoice) {
                    borderStyle = 'border-red-500 bg-red-50 text-red-900 font-medium';
                  }

                  return (
                    <button
                      key={idx}
                      disabled={submitted}
                      onClick={() => setSelectedOption(idx)}
                      className={`w-full text-left p-2.5 sm:p-3 rounded-xl border transition flex items-center justify-between group cursor-pointer ${borderStyle}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 ${
                          isSelected && !submitted ? 'bg-blue-600 text-white' : 
                          (isAnswerKey ? 'bg-emerald-600 text-white' : 
                          (isWrongChoice ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-700'))
                        }`}>
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="text-xs sm:text-sm">{opt}</span>
                      </div>

                      {isAnswerKey && <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />}
                      {isWrongChoice && <XCircle size={16} className="text-red-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Feedback Alert */}
              {submitted && (
                <div className={`p-3 rounded-xl border ${
                  isCorrect 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
                    : 'bg-red-50 border-red-200 text-red-900'
                } space-y-1 animate-in fade-in`}>
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    {isCorrect ? <Award size={15} className="text-emerald-600" /> : <RotateCcw size={15} className="text-red-600" />}
                    <span>{isCorrect ? 'Correct!' : 'Incorrect Answer'}</span>
                  </div>
                  {feedback && <p className="text-[11px] text-slate-700 leading-relaxed pl-5 font-medium">{feedback}</p>}
                </div>
              )}
            </div>
          )}



        </div>

        {/* Footer Actions (Always Sticky & Visible) */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/90 flex items-center justify-between gap-2 shrink-0">
          
          {/* Rewind Action */}
          <button
            onClick={handleRewindAndWatch}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title="Rewind 10 seconds and re-watch lecture explanation"
          >
            <RotateCcw size={13} />
            <span>Rewind 10s</span>
          </button>

          {/* Right Action: Submit or Continue */}
          <div className="flex items-center gap-2">
            {interaction.type === 'quiz' && !submitted && (
              <button
                disabled={selectedOption === null || submitting}
                onClick={handleSubmitQuiz}
                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                <span>{submitting ? 'Evaluating...' : 'Submit Answer'}</span>
              </button>
            )}

            {(submitted || interaction.type !== 'quiz') && (
              <button
                onClick={onClose}
                className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <span>Continue Video</span>
                <ArrowRight size={14} />
              </button>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
