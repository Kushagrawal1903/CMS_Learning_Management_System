import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { 
  Clock, 
  HelpCircle, 
  CheckCircle2, 
  XCircle, 
  Award, 
  ArrowRight, 
  ArrowLeft, 
  RotateCcw, 
  Sparkles, 
  AlertCircle 
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../api/client';
import { QuizDetail, QuizSubmissionResponse } from '../types';

interface Props {
  quizId: number;
  onClose?: () => void;
  onSuccess?: () => void;
}

export const QuizRunner: React.FC<Props> = ({ quizId, onClose, onSuccess }) => {
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number | number[]>>({});
  const answersRef = useRef<Record<number, number | number[]>>({});
  answersRef.current = answers;
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(900); // 15 mins default
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<QuizSubmissionResponse | null>(null);

  useEffect(() => {
    setResult(null);
    setAnswers({});
    setCurrentIndex(0);
    fetchQuiz();
  }, [quizId]);

  const fetchQuiz = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(`/quizzes/${quizId}`);
      setQuiz(res.data);
      setTimeLeftSeconds((res.data.time_limit_minutes || 15) * 60);
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to load quiz');
    } finally {
      setLoading(false);
    }
  };

  // Timer Countdown
  useEffect(() => {
    if (!quiz || result) return;
    const interval = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSubmitQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [quiz, result]);

  const handleSelectOption = (questionId: number, optionId: number, questionType?: string) => {
    setAnswers((prev) => {
      if (questionType === 'MCQ_MULTI') {
        const current = Array.isArray(prev[questionId]) ? (prev[questionId] as number[]) : [];
        const exists = current.includes(optionId);
        const nextList = exists ? current.filter((id) => id !== optionId) : [...current, optionId];
        return { ...prev, [questionId]: nextList };
      }
      return { ...prev, [questionId]: optionId };
    });
  };

  const handleSubmitQuiz = async () => {
    if (!quiz || isSubmitting) return;
    try {
      setIsSubmitting(true);
      const res = await api.post(`/quizzes/${quizId}/submit`, {
        answers: answersRef.current
      });
      setResult(res.data);

      if (res.data.is_passed) {
        // Trigger celebratory confetti
        confetti({
          particleCount: 120,
          spread: 80,
          origin: { y: 0.6 }
        });
        if (onSuccess) onSuccess();
      }
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to submit quiz');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="bg-slate-900 text-white p-12 rounded-3xl text-center border border-slate-800 animate-pulse">
        <HelpCircle className="h-12 w-12 text-orange-500 mx-auto mb-4 animate-spin" />
        <p className="text-slate-400 font-medium">Loading Assessment Questions...</p>
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div className="bg-red-950/40 border border-red-800 text-red-300 p-8 rounded-2xl text-center">
        <AlertCircle className="h-10 w-10 text-red-400 mx-auto mb-3" />
        <h4 className="font-bold text-lg mb-1">Assessment Unavailable</h4>
        <p className="text-xs text-red-400 mb-4">{error}</p>
        <button onClick={fetchQuiz} className="px-4 py-2 bg-red-800 hover:bg-red-700 rounded-xl text-xs font-bold text-white">
          Retry
        </button>
      </div>
    );
  }

  // RESULT SCREEN
  if (result) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 text-white max-w-3xl mx-auto shadow-2xl">
        <div className="text-center mb-8">
          {result.is_passed ? (
            <div className="inline-flex p-4 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-4">
              <CheckCircle2 className="h-12 w-12" />
            </div>
          ) : (
            <div className="inline-flex p-4 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 mb-4">
              <XCircle className="h-12 w-12" />
            </div>
          )}

          <h2 className="text-2xl sm:text-3xl font-black mb-2">
            {result.is_passed ? 'Congratulations! You Passed!' : 'Assessment Not Passed'}
          </h2>
          <p className="text-slate-400 text-sm max-w-md mx-auto">
            {result.is_passed 
              ? `You scored ${result.score_percentage}% which exceeds the required passing threshold of ${result.passing_percentage}%.`
              : `You scored ${result.score_percentage}%. You need at least ${result.passing_percentage}% to pass and earn your certificate.`
            }
          </p>
        </div>

        {/* Certificate Banner if unlocked */}
        {result.certificate_unlocked && result.certificate_hash && (
          <div className="bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border border-amber-500/40 rounded-2xl p-6 mb-8 text-center relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-left">
                <div className="p-3 bg-amber-500 text-slate-950 rounded-xl">
                  <Award className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="font-extrabold text-amber-300 text-base">Verified Certificate Unlocked!</h4>
                  <p className="text-xs text-slate-300">Your accredited Campus Active certificate is ready with a public QR code.</p>
                </div>
              </div>

              <Link
                to={`/verify/${result.certificate_hash}`}
                className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" /> View Certificate
              </Link>
            </div>
          </div>
        )}

        {/* Question Review List */}
        <div className="space-y-4 mb-8">
          <h4 className="font-bold text-sm text-slate-400 uppercase tracking-wider">Answer Review</h4>
          {result.question_results.map((qr, idx) => (
            <div 
              key={qr.question_id}
              className={`p-4 rounded-xl border text-left ${
                qr.is_correct 
                  ? 'bg-emerald-950/20 border-emerald-800/40' 
                  : 'bg-red-950/20 border-red-800/40'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {qr.is_correct ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-sm font-semibold text-white mb-1">
                    {idx + 1}. {qr.question_text}
                  </p>
                  {qr.explanation && (
                    <p className="text-xs text-slate-400 italic mt-1">
                      Explanation: {qr.explanation}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-6">
          {!result.is_passed && (
            <button
              onClick={() => {
                setResult(null);
                setAnswers({});
                setCurrentIndex(0);
                setTimeLeftSeconds((quiz.time_limit_minutes || 15) * 60);
              }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all"
            >
              <RotateCcw className="h-4 w-4" /> Retake Assessment
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              className="ml-auto px-6 py-2.5 bg-[#993318] hover:bg-[#852a12] text-white text-xs font-bold rounded-xl transition-all"
            >
              Continue Course
            </button>
          )}
        </div>
      </div>
    );
  }

  // ACTIVE QUIZ RUNNER
  if (!quiz.questions || quiz.questions.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center text-white max-w-2xl mx-auto space-y-3">
        <HelpCircle className="h-10 w-10 text-amber-400 mx-auto" />
        <h3 className="text-lg font-bold">{quiz.title}</h3>
        <p className="text-xs text-slate-400">No questions have been added to this assessment yet.</p>
      </div>
    );
  }

  const currentQuestion = quiz.questions[currentIndex];
  const selectedVal = answers[currentQuestion.id];
  const isMulti = currentQuestion.question_type === 'MCQ_MULTI';
  const answeredCount = Object.values(answers).filter((v) =>
    Array.isArray(v) ? v.length > 0 : v !== undefined
  ).length;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 text-white max-w-3xl mx-auto shadow-2xl">
      {/* Top Status Header */}
      <div className="flex items-center justify-between pb-6 border-b border-slate-800 mb-6">
        <div>
          <span className="text-xs font-bold text-orange-400 uppercase tracking-wider block">
            Assessment &bull; Passing Score: {quiz.passing_percentage}%
          </span>
          <h3 className="text-lg font-black text-white">{quiz.title}</h3>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold">
          <Clock className={`h-4 w-4 ${timeLeftSeconds < 120 ? 'text-red-400 animate-pulse' : 'text-amber-400'}`} />
          <span className={timeLeftSeconds < 120 ? 'text-red-400' : 'text-white'}>
            {formatTime(timeLeftSeconds)}
          </span>
        </div>
      </div>

        {/* Question Progress Dots */}
      <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2">
        {quiz.questions.map((q, idx) => {
          const ans = answers[q.id];
          const isAnswered = Array.isArray(ans) ? ans.length > 0 : ans !== undefined;
          const isCurrent = idx === currentIndex;
          return (
            <button
              key={q.id}
              onClick={() => setCurrentIndex(idx)}
              className={`h-8 w-8 rounded-xl font-bold text-xs flex items-center justify-center transition-all ${
                isCurrent
                  ? 'bg-orange-600 text-white ring-2 ring-orange-400'
                  : isAnswered
                  ? 'bg-emerald-600/30 text-emerald-400 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Active Question Box */}
      <div className="mb-8">
        <div className="text-xs text-slate-400 font-bold mb-2">
          Question {currentIndex + 1} of {quiz.questions.length}
        </div>
        <h4 className="text-lg font-bold text-white mb-6 leading-relaxed">
          {currentQuestion.question_text}
        </h4>

        {/* Options List */}
        <div className="space-y-3">
          {currentQuestion.options.map((opt) => {
            const isSelected = isMulti
              ? Array.isArray(selectedVal) && selectedVal.includes(opt.id)
              : selectedVal === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectOption(currentQuestion.id, opt.id, currentQuestion.question_type)}
                className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between ${
                  isSelected
                    ? 'bg-orange-500/10 border-orange-500 text-white shadow-lg shadow-orange-500/10 ring-1 ring-orange-500'
                    : 'bg-slate-800/60 border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
                }`}
              >
                <span className="text-sm font-medium">{opt.option_text}</span>
                <div
                  className={`h-5 w-5 ${isMulti ? 'rounded-md' : 'rounded-full'} border flex items-center justify-center transition-all ${
                    isSelected
                      ? 'border-orange-500 bg-orange-500 text-white'
                      : 'border-slate-600'
                  }`}
                >
                  {isSelected && <div className="h-2 w-2 rounded-full bg-white"></div>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="flex items-center justify-between pt-6 border-t border-slate-800">
        <button
          disabled={currentIndex === 0}
          onClick={() => setCurrentIndex(currentIndex - 1)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-slate-300 transition-all"
        >
          <ArrowLeft className="h-4 w-4" /> Previous
        </button>

        <span className="text-xs text-slate-500">
          {answeredCount} of {quiz.questions.length} answered
        </span>

        {currentIndex < quiz.questions.length - 1 ? (
          <button
            onClick={() => setCurrentIndex(currentIndex + 1)}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-bold text-white transition-all shadow-md shadow-orange-600/20"
          >
            Next <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            disabled={isSubmitting}
            onClick={handleSubmitQuiz}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-all shadow-lg shadow-emerald-600/30 active:scale-95 disabled:opacity-70"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Assessment'}
          </button>
        )}
      </div>
    </div>
  );
};
