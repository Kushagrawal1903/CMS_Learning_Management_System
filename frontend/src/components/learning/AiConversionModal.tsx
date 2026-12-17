import React, { useEffect, useState } from 'react';
import { 
  Sparkles, Bot, Check, X, HelpCircle, 
  Trash2, Loader2, ArrowRight, Save, Clock, Layers, Shuffle 
} from 'lucide-react';
import { convertLectureAi, createInteraction } from '../../services/interactiveApi';

interface AiConversionModalProps {
  lectureId: number;
  videoDurationSeconds?: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AiConversionModal: React.FC<AiConversionModalProps> = ({
  lectureId,
  videoDurationSeconds,
  isOpen,
  onClose,
  onSuccess
}) => {
  const [transcriptText, setTranscriptText] = useState('');
  const [targetQuizCount, setTargetQuizCount] = useState<number>(3);
  const [durationMinutes, setDurationMinutes] = useState<number>(() =>
    Math.floor((videoDurationSeconds && videoDurationSeconds > 0 ? videoDurationSeconds : 600) / 60)
  );
  const [durationRemSeconds, setDurationRemSeconds] = useState<number>(() =>
    Math.floor((videoDurationSeconds && videoDurationSeconds > 0 ? videoDurationSeconds : 600) % 60)
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suggestedList, setSuggestedList] = useState<any[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    setSuggestedList([]);
    setSelectedIndices(new Set());
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const total = Math.max(60, Math.floor(videoDurationSeconds && videoDurationSeconds > 0 ? videoDurationSeconds : 600));
    setDurationMinutes(Math.floor(total / 60));
    setDurationRemSeconds(total % 60);
  }, [isOpen, videoDurationSeconds]);

  const effectiveDurationSeconds = Math.max(
    60,
    (Math.max(0, Number(durationMinutes) || 0) * 60) + Math.min(59, Math.max(0, Number(durationRemSeconds) || 0))
  );

  const formatTime = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000);
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const res = await convertLectureAi({
        lecture_id: lectureId,
        video_duration_seconds: effectiveDurationSeconds,
        transcript_text: transcriptText || undefined,
        target_quiz_count: targetQuizCount
      });
      if (res.data?.data?.suggested_interactions) {
        const list = res.data.data.suggested_interactions;
        setSuggestedList(list);
        setSelectedIndices(new Set(list.map((_: any, i: number) => i)));
      }
    } catch (err) {
      console.error('AI conversion error:', err);
      alert('Failed to generate checkpoints with AI.');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (idx: number) => {
    const next = new Set(selectedIndices);
    if (next.has(idx)) {
      next.delete(idx);
    } else {
      next.add(idx);
    }
    setSelectedIndices(next);
  };

  const handleSaveSelected = async () => {
    if (selectedIndices.size === 0) return;
    setSaving(true);
    try {
      for (const idx of selectedIndices) {
        const item = suggestedList[idx];
        await createInteraction({
          lecture_id: lectureId,
          type: item.type || 'quiz',
          timestamp_ms: item.timestamp_ms || 0,
          checkpoint_slot: item.checkpoint_slot || 1,
          pause_on_trigger: item.pause_on_trigger ?? true,
          is_required: item.is_required ?? true,
          title: item.title,
          config_json: item.config_json
        });
      }
      onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to save AI generated checkpoints:', err);
      alert('Error saving generated checkpoints.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="p-6 bg-gradient-to-r from-purple-50 via-indigo-50 to-orange-50 border-b border-slate-200/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                AI Auto-Convert: Timeline Checkpoints
              </h2>
              <p className="text-xs text-slate-500">
                Generate timestamped concept checkpoints and randomized question pools using Gemini AI
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-white rounded-xl transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          {suggestedList.length === 0 ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Target Number of Checkpoint Milestones
                </label>
                <div className="flex items-center gap-2">
                  {[2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setTargetQuizCount(count)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                        targetQuizCount === count
                          ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {count} Checkpoints
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Video Duration for Checkpoint Distribution
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Total: {formatTime(effectiveDurationSeconds * 1000)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Math.max(0, parseInt(e.target.value || '0', 10)))}
                      className="w-16 bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
                    />
                    <span className="text-[11px] font-semibold text-slate-500">min</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={durationRemSeconds}
                      onChange={(e) => setDurationRemSeconds(Math.min(59, Math.max(0, parseInt(e.target.value || '0', 10))))}
                      className="w-14 bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
                    />
                    <span className="text-[11px] font-semibold text-slate-500">sec</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Checkpoints are spaced evenly across this full duration.
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Lecture Transcript / Lesson Notes (Optional)
                </label>
                <textarea
                  rows={6}
                  value={transcriptText}
                  onChange={(e) => setTranscriptText(e.target.value)}
                  placeholder="Paste lecture transcript, speech-to-text dump, or key topic outline here. If left empty, AI will intelligently space checkpoint pools across the video duration."
                  className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
              </div>

              <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100 flex items-start gap-3 text-xs text-purple-900">
                <Bot className="h-5 w-5 text-purple-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>How it works:</strong> Gemini analyzes your lecture duration and topics, dividing the timeline into milestone slots with multiple randomized question variants (Variant A/B) per slot.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">
                  {selectedIndices.size} of {suggestedList.length} checkpoints selected
                </span>
                <button
                  type="button"
                  onClick={() => setSuggestedList([])}
                  className="text-xs font-bold text-purple-600 hover:text-purple-700"
                >
                  &larr; Re-configure & Generate Again
                </button>
              </div>

              <div className="space-y-3">
                {suggestedList.map((item, idx) => {
                  const cfg = item.config_json || {};
                  const isSelected = selectedIndices.has(idx);
                  return (
                    <div
                      key={idx}
                      onClick={() => toggleSelect(idx)}
                      className={`p-4 rounded-2xl border-2 transition cursor-pointer ${
                        isSelected
                          ? 'border-purple-600 bg-purple-50/30 shadow-xs'
                          : 'border-slate-200 bg-white opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(idx)}
                            className="rounded text-purple-600 focus:ring-purple-500"
                          />
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-purple-100 text-purple-800">
                            Slot {item.checkpoint_slot || 1}
                          </span>
                          <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                            <Clock className="h-3 w-3" />
                            {formatTime(item.timestamp_ms)}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-slate-700">
                          {item.title}
                        </span>
                      </div>

                      <p className="mt-2 text-xs font-bold text-slate-900">
                        {cfg.question}
                      </p>

                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {(cfg.options || []).map((opt: string, optIdx: number) => (
                          <div
                            key={optIdx}
                            className={`p-2 rounded-xl text-[11px] border ${
                              optIdx === cfg.correct_option_idx
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-bold'
                                : 'bg-slate-50 border-slate-100 text-slate-600'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}. {opt} {optIdx === cfg.correct_option_idx && '✓'}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white text-slate-600 text-xs font-bold rounded-xl border border-slate-200 hover:bg-slate-50"
          >
            Cancel
          </button>

          {suggestedList.length === 0 ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleGenerate}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-600/20 transition flex items-center gap-2 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>Generate Checkpoint Pools</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={saving || selectedIndices.size === 0}
              onClick={handleSaveSelected}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition flex items-center gap-2 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save {selectedIndices.size} Checkpoints to Studio</span>
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
