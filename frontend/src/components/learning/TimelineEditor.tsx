import React, { useState, useEffect, useMemo } from 'react';
import { 
  Plus, Trash2, Edit3, HelpCircle, 
  Eye, EyeOff, Play, Save, Check, X, Clock,
  ChevronDown, ChevronRight, Layers, Shuffle, PlusCircle, CheckCircle2 
} from 'lucide-react';
import { 
  Interaction, createInteraction, updateInteraction, deleteInteraction 
} from '../../services/interactiveApi';

interface TimelineEditorProps {
  lectureId: number;
  durationSeconds: number;
  currentVideoTimeMs: number;
  interactions: Interaction[];
  onRefreshInteractions: () => void;
  onSeekToTimestamp: (timestampMs: number) => void;
  showCheckpointsToStudents?: boolean;
  onToggleShowCheckpoints?: (val: boolean) => void;
  randomizePool?: boolean;
  onToggleRandomizePool?: (val: boolean) => void;
}

interface CheckpointSlotGroup {
  slotNumber: number;
  slotTitle: string;
  baseTimestampMs: number;
  interactions: Interaction[];
}

export const TimelineEditor: React.FC<TimelineEditorProps> = ({
  lectureId,
  durationSeconds,
  currentVideoTimeMs,
  interactions = [],
  onRefreshInteractions,
  onSeekToTimestamp,
  showCheckpointsToStudents = true,
  onToggleShowCheckpoints,
  randomizePool = false,
  onToggleRandomizePool
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [checkpointSlot, setCheckpointSlot] = useState<number>(1);
  const [expandedSlots, setExpandedSlots] = useState<Set<number>>(new Set());

  // Form State
  const [title, setTitle] = useState('');
  const [timestampMs, setTimestampMs] = useState(currentVideoTimeMs);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['Option A', 'Option B', 'Option C', 'Option D']);
  const [correctOptionIdx, setCorrectOptionIdx] = useState<number>(0);
  const [explanation, setExplanation] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isCreatingNew && timestampMs === 0 && currentVideoTimeMs > 0) {
      setTimestampMs(currentVideoTimeMs);
    }
  }, [currentVideoTimeMs, isCreatingNew]);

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

  // Group interactions into Checkpoint Slots
  const checkpointGroups: CheckpointSlotGroup[] = useMemo(() => {
    const groups: { [key: string]: Interaction[] } = {};
    const sorted = [...interactions].sort((a, b) => a.timestamp_ms - b.timestamp_ms);

    sorted.forEach((item) => {
      const cfg = item.config_json || {};
      const slot = item.checkpoint_slot || cfg.checkpoint_slot || 1;
      const key = `slot_${slot}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });

    const result: CheckpointSlotGroup[] = [];
    Object.entries(groups).forEach(([key, items]) => {
      const slotNum = parseInt(key.replace('slot_', '')) || 1;
      const baseMs = Math.min(...items.map(i => i.timestamp_ms));
      result.push({
        slotNumber: slotNum,
        slotTitle: `Checkpoint ${slotNum}`,
        baseTimestampMs: baseMs,
        interactions: items
      });
    });

    return result.sort((a, b) => a.baseTimestampMs - b.baseTimestampMs);
  }, [interactions]);

  const toggleSlotCollapse = (slotNum: number) => {
    setExpandedSlots(prev => {
      const next = new Set(prev);
      if (next.has(slotNum)) next.delete(slotNum);
      else next.add(slotNum);
      return next;
    });
  };

  const handleOpenCreateForSlot = (slotNum: number, defaultTimeMs?: number) => {
    setCheckpointSlot(slotNum);
    setTitle(`Checkpoint ${slotNum} - Question ${(checkpointGroups.find(g => g.slotNumber === slotNum)?.interactions.length || 0) + 1}`);
    setTimestampMs(defaultTimeMs !== undefined ? defaultTimeMs : currentVideoTimeMs);
    setQuestion('');
    setOptions(['Option A', 'Option B', 'Option C', 'Option D']);
    setCorrectOptionIdx(0);
    setExplanation('');
    setEditingId(null);
    setIsCreatingNew(true);
  };

  const handleOpenEdit = (interaction: Interaction) => {
    const cfg = interaction.config_json || {};
    setEditingId(interaction.id);
    setCheckpointSlot(interaction.checkpoint_slot || 1);
    setTitle(interaction.title || `Checkpoint ${interaction.checkpoint_slot || 1}`);
    setTimestampMs(interaction.timestamp_ms);
    setQuestion(cfg.question || '');
    setOptions(cfg.options && cfg.options.length ? cfg.options : ['Option A', 'Option B', 'Option C', 'Option D']);
    setCorrectOptionIdx(cfg.correct_option_idx ?? 0);
    setExplanation(cfg.explanation || '');
    setIsCreatingNew(true);
  };

  const handleSaveInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setSaving(true);
    try {
      const configJson = {
        question,
        options,
        correct_option_idx: correctOptionIdx,
        explanation,
        checkpoint_slot: checkpointSlot,
        points: 1
      };

      if (editingId) {
        await updateInteraction(editingId, {
          title,
          timestamp_ms: timestampMs,
          checkpoint_slot: checkpointSlot,
          config_json: configJson
        });
      } else {
        await createInteraction({
          lecture_id: lectureId,
          type: 'quiz',
          timestamp_ms: timestampMs,
          checkpoint_slot: checkpointSlot,
          pause_on_trigger: true,
          is_required: true,
          title,
          config_json: configJson
        });
      }

      setIsCreatingNew(false);
      setEditingId(null);
      onRefreshInteractions();
    } catch (err) {
      console.error('Error saving interaction:', err);
      alert('Failed to save interaction');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (interactionId: number) => {
    if (!window.confirm('Are you sure you want to delete this question variant?')) return;
    try {
      await deleteInteraction(interactionId);
      onRefreshInteractions();
    } catch (err) {
      console.error('Error deleting interaction:', err);
    }
  };

  const handleDeleteSlot = async (slotNum: number, items: Interaction[]) => {
    if (!window.confirm(`Are you sure you want to delete Checkpoint ${slotNum} and all its ${items.length} pooled question variants?`)) return;
    try {
      for (const item of items) {
        await deleteInteraction(item.id);
      }
      onRefreshInteractions();
    } catch (err) {
      console.error('Error deleting checkpoint slot:', err);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Studio Controls */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-extrabold text-slate-900">
              Timeline Interaction Studio
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              {checkpointGroups.length} Checkpoint Slots
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
              {interactions.length} Total Questions in Pool
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              1-Per-Slot Randomized Delivery
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Group questions into checkpoint milestone slots. Each student is served 1 randomized question variant per checkpoint slot.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Add Checkpoint Slot Button (Matches Screenshot 3) */}
          <button
            type="button"
            onClick={() => handleOpenCreateForSlot(checkpointGroups.length + 1)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/20 transition flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>+ Add Checkpoint Slot</span>
          </button>

          {/* Suspense Mode Toggle (Matches Screenshot 3) */}
          <div className="flex items-center gap-2 bg-amber-50/90 border border-amber-200/90 px-3 py-1.5 rounded-2xl shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              {showCheckpointsToStudents ? <Eye className="h-3.5 w-3.5 text-amber-700" /> : <EyeOff className="h-3.5 w-3.5 text-amber-700" />}
              <span>Suspense Mode ({showCheckpointsToStudents ? 'Visible' : 'Hidden'})</span>
            </div>
            <button
              type="button"
              onClick={() => onToggleShowCheckpoints?.(!showCheckpointsToStudents)}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-black rounded-xl shadow-xs transition"
            >
              {showCheckpointsToStudents ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal / Form */}
      {isCreatingNew && (
        <form onSubmit={handleSaveInteraction} className="p-6 bg-white border-2 border-[#993318] rounded-3xl shadow-xl space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
              {editingId ? 'Edit Question Variant' : 'Create Question Variant'} (Slot {checkpointSlot})
            </h4>
            <button
              type="button"
              onClick={() => setIsCreatingNew(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Checkpoint Slot Number
              </label>
              <input
                type="number"
                min="1"
                value={checkpointSlot}
                onChange={(e) => setCheckpointSlot(parseInt(e.target.value) || 1)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Variant Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Checkpoint 1 - Question 1"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Milestone Timestamp (MM:SS)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={formatTime(timestampMs)}
                  onChange={(e) => {
                    const parts = e.target.value.split(':');
                    if (parts.length === 2) {
                      const m = parseInt(parts[0]) || 0;
                      const s = parseInt(parts[1]) || 0;
                      setTimestampMs((m * 60 + s) * 1000);
                    }
                  }}
                  className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={() => setTimestampMs(currentVideoTimeMs)}
                  className="px-2.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold shrink-0"
                  title="Capture current player position"
                >
                  Capture Time
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Question Text
            </label>
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., What is the primary focus of this section?"
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#993318]/20 focus:border-[#993318]"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-2">
              Answer Options (Click radio button to mark correct answer)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {options.map((opt, optIdx) => (
                <div 
                  key={optIdx} 
                  className={`p-2.5 rounded-xl border flex items-center gap-2.5 transition ${
                    correctOptionIdx === optIdx 
                      ? 'border-emerald-500 bg-emerald-50/50' 
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="correct_option"
                    checked={correctOptionIdx === optIdx}
                    onChange={() => setCorrectOptionIdx(optIdx)}
                    className="text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-bold text-slate-500">
                    {String.fromCharCode(65 + optIdx)}.
                  </span>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...options];
                      next[optIdx] = e.target.value;
                      setOptions(next);
                    }}
                    className="flex-1 bg-transparent text-xs font-medium focus:outline-none"
                    placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                    required
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Explanation / Teaching Note (Optional)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Provide context or explanation shown to students after they answer..."
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsCreatingNew(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#993318] hover:bg-[#822a13] text-white text-xs font-bold rounded-xl shadow-md transition"
            >
              {saving ? 'Saving...' : 'Save Question Variant'}
            </button>
          </div>
        </form>
      )}

      {/* Checkpoint Slots List */}
      {checkpointGroups.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 p-8 space-y-3">
          <Layers className="h-10 w-10 text-slate-300 mx-auto" />
          <h4 className="text-sm font-bold text-slate-800">No interactive checkpoints yet</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Click "+ Add Checkpoint Slot" above or use the "AI Auto-Convert" button in the top bar to auto-generate question pools.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {checkpointGroups.map((group) => {
            const isExpanded = expandedSlots.has(group.slotNumber);
            return (
              <div 
                key={group.slotNumber} 
                className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden"
              >
                {/* Slot Header */}
                <div 
                  onClick={() => toggleSlotCollapse(group.slotNumber)}
                  className={`p-4 sm:p-5 bg-slate-50/80 hover:bg-slate-100/70 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isExpanded ? 'border-b border-slate-200' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="h-7 w-7 rounded-xl bg-purple-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                      {group.slotNumber}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-black text-slate-900">
                          Checkpoint {group.slotNumber}
                        </h4>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                          {group.interactions.length} {group.interactions.length === 1 ? 'Question' : 'Questions'} in Pool
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                          1 randomized to student
                        </span>
                      </div>
                      <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500 mt-0.5">
                        <Clock className="h-3 w-3 text-purple-600" />
                        Slot Milestone: {formatTime(group.baseTimestampMs)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => handleOpenCreateForSlot(group.slotNumber, group.baseTimestampMs)}
                      className="px-3 py-1.5 bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Question to Slot</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSeekToTimestamp(group.baseTimestampMs)}
                      className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-xl transition"
                      title="Jump video to this milestone"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(group.slotNumber, group.interactions)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                      title={`Delete Checkpoint ${group.slotNumber}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSlotCollapse(group.slotNumber)}
                      className="p-2 text-slate-400 hover:text-slate-700 rounded-xl transition"
                    >
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Question Variants List */}
                {isExpanded && (
                  <div className="p-4 sm:p-6 space-y-4 bg-slate-50/30 divide-y divide-slate-100">
                    {group.interactions.map((interaction, varIdx) => {
                      const cfg = interaction.config_json || {};
                      const variantLetter = String.fromCharCode(65 + varIdx);
                      return (
                        <div key={interaction.id} className="pt-4 first:pt-0 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-purple-100 text-purple-800">
                                VARIANT {variantLetter}
                              </span>
                              <span className="text-xs font-extrabold text-slate-800">
                                {interaction.title || `Checkpoint ${group.slotNumber} - Question ${varIdx + 1}`}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-400 mr-2">
                                <Clock className="h-3 w-3" />
                                {formatTime(interaction.timestamp_ms)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(interaction)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
                                title="Edit variant"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(interaction.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                title="Delete variant"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-xs font-bold text-slate-900 leading-snug">
                            {cfg.question}
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(cfg.options || []).map((opt: string, optIdx: number) => {
                              const isCorrect = cfg.correct_option_idx === optIdx;
                              return (
                                <div
                                  key={optIdx}
                                  className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                                    isCorrect 
                                      ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950 font-bold' 
                                      : 'bg-white border-slate-200 text-slate-700'
                                  }`}
                                >
                                  <span>
                                    <strong>{String.fromCharCode(65 + optIdx)}.</strong> {opt}
                                  </span>
                                  {isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                                </div>
                              );
                            })}
                          </div>

                          {cfg.explanation && (
                            <div className="p-2.5 bg-slate-100 rounded-xl text-[11px] text-slate-600 italic">
                              <strong>Note:</strong> {cfg.explanation}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
