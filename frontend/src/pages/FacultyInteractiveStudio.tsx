import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { 
  ArrowLeft, Sparkles, HelpCircle, FileText, BarChart2, 
  Trash2, Layers, Shuffle, CheckCircle2, 
  Clock, Check, ChevronDown, Loader2, CheckSquare 
} from 'lucide-react';
import { api } from '../api/client';
import { 
  getInteractiveLecture, updateLectureSettings, 
  InteractiveLesson, Interaction, FaqItem 
} from '../services/interactiveApi';
import { InteractiveVideoPlayer } from '../components/learning/InteractiveVideoPlayer';
import { TimelineEditor } from '../components/learning/TimelineEditor';
import { AiConversionModal } from '../components/learning/AiConversionModal';
import { LessonFaqModal } from '../components/learning/LessonFaqModal';
import { exportLecturePdf } from '../lib/exportLecturePdf';

export const FacultyInteractiveStudio: React.FC = () => {
  const { courseId, lectureId } = useParams<{ courseId: string; lectureId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const lecId = Number(lectureId);

  const [lesson, setLesson] = useState<InteractiveLesson | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentVideoTimeMs, setCurrentVideoTimeMs] = useState(0);
  const [seekToMs, setSeekToMs] = useState<number | null>(() => {
    const t = searchParams.get('t');
    return t !== null && !Number.isNaN(Number(t)) ? Number(t) : null;
  });
  const [seekNonce, setSeekNonce] = useState(0);
  const [liveDurationSec, setLiveDurationSec] = useState<number>(0);
  const syncedDurationRef = useRef<number | null>(null);

  // Modals & Panels
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isFaqModalOpen, setIsFaqModalOpen] = useState(false);

  // Interactive settings state
  const [showCheckpointsToStudents, setShowCheckpointsToStudents] = useState<boolean>(true);
  const [randomizePool, setRandomizePool] = useState<boolean>(false);
  const [enableAttendance, setEnableAttendance] = useState<boolean>(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const fetchStudioData = async () => {
    if (!lecId) return;
    setLoading(true);
    try {
      const res = await getInteractiveLecture(lecId);
      if (res.data?.data) {
        const l = res.data.data.lesson;
        setLesson(l);
        setInteractions(res.data.data.interactions || []);
        setFaqs(res.data.data.faqs || []);
        setShowCheckpointsToStudents(l.show_checkpoints_to_students);
        setRandomizePool(l.randomize_pool);
        setEnableAttendance(Boolean(l.enable_attendance));
      }
    } catch (err: any) {
      console.error('Failed to load interactive lecture:', err);
      alert('Failed to load lecture studio. Returning to course editor.');
      navigate(`/instructor/courses/${courseId}/edit`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudioData();
  }, [lecId]);

  const handleToggleAttendance = async () => {
    const nextVal = !enableAttendance;
    setEnableAttendance(nextVal);
    try {
      await updateLectureSettings(lecId, {
        enable_attendance: nextVal,
        attendance_threshold_seconds: nextVal ? 1800 : 0
      });
      if (lesson) setLesson({ ...lesson, enable_attendance: nextVal });
    } catch (err) {
      console.error('Failed to update attendance setting:', err);
    }
  };

  const handleDeleteLecture = async () => {
    if (!lesson) return;
    if (!window.confirm(`Are you sure you want to delete lecture "${lesson.title}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/instructor/lectures/${lecId}`);
      alert('Lecture deleted successfully');
      navigate(`/instructor/courses/${courseId}/edit`);
    } catch (err) {
      console.error('Failed to delete lecture:', err);
      alert('Failed to delete lecture');
    }
  };

  const handleToggleSuspense = async (newVal: boolean) => {
    setShowCheckpointsToStudents(newVal);
    try {
      await updateLectureSettings(lecId, { show_checkpoints_to_students: newVal });
      if (lesson) setLesson({ ...lesson, show_checkpoints_to_students: newVal });
    } catch (err) {
      console.error('Failed to update suspense mode:', err);
    }
  };

  const handleToggleRandomizePool = async (newVal: boolean) => {
    setRandomizePool(newVal);
    try {
      await updateLectureSettings(lecId, { randomize_pool: newVal });
      if (lesson) setLesson({ ...lesson, randomize_pool: newVal });
    } catch (err) {
      console.error('Failed to update randomize pool setting:', err);
    }
  };

  const handleOpenAnalytics = () => {
    navigate(`/instructor/courses/${courseId}/lectures/${lectureId}/analytics`);
  };

  const handleExportPdf = () => {
    if (!lesson) return;
    exportLecturePdf({
      lesson,
      interactions
    });
  };

  const handlePlayerDurationChange = (dur: number) => {
    const rounded = Math.round(dur);
    if (rounded <= 0) return;
    setLiveDurationSec(rounded);
    if (
      lesson &&
      Math.abs((lesson.duration_seconds || 0) - rounded) > 2 &&
      syncedDurationRef.current !== rounded
    ) {
      syncedDurationRef.current = rounded;
      setLesson((prev) => (prev ? { ...prev, duration_seconds: rounded } : prev));
      api.put(`/instructor/lectures/${lecId}`, { video_duration_seconds: rounded }).catch(() => {});
    }
  };

  const effectiveDurationSec = liveDurationSec > 0 ? liveDurationSec : (lesson?.duration_seconds || 600);

  // Group count
  const slotCount = useMemo(() => {
    const slots = new Set(interactions.map(i => i.checkpoint_slot || i.config_json?.checkpoint_slot || 1));
    return slots.size;
  }, [interactions]);

  if (loading || !lesson) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
        <div className="flex items-center gap-3 text-slate-600 font-bold text-xs">
          <Loader2 className="h-5 w-5 animate-spin text-[#993318]" />
          <span>Opening Lecture Interaction Studio...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      
      {/* ======================= TOP STUDIO HEADER (Matches Screenshot 2) ======================= */}
      <div className="bg-white border-b border-slate-200/90 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Back & Lecture Title */}
          <div className="flex items-center gap-3">
            <Link
              to={`/instructor/courses/${courseId}/edit`}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition"
              title="Return to Course Editor"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black text-slate-900 truncate max-w-md">
                  {lesson.title}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Published
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500">
                {lesson.course_title} &bull; {lesson.section_title || 'Section'}
              </p>
            </div>
          </div>

          {/* Right Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            
            {/* AI Auto-Convert Button */}
            <button
              type="button"
              onClick={() => setIsAiModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 shadow-sm shadow-purple-600/20 transition flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Auto-Convert</span>
            </button>

            {/* FAQs Button */}
            <button
              type="button"
              onClick={() => setIsFaqModalOpen(true)}
              className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition flex items-center gap-1.5 shadow-2xs"
            >
              <HelpCircle className="h-3.5 w-3.5 text-orange-600" />
              <span>FAQs ({faqs.length})</span>
            </button>

            {/* Export Questions PDF Button */}
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition flex items-center gap-1.5 shadow-2xs"
            >
              <FileText className="h-3.5 w-3.5 text-blue-600" />
              <span>Export Lecture Questions</span>
            </button>

            {/* Attendance Toggle Button (Matches Screenshot 2) */}
            <button
              type="button"
              onClick={handleToggleAttendance}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 shadow-2xs ${
                enableAttendance
                  ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              }`}
              title="Toggle student attendance requirement for this video lecture"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Attendance ({enableAttendance ? 'Active' : 'Off'})</span>
            </button>

            {/* Course Editor Shortcut */}
            <Link
              to={`/instructor/courses/${courseId}/edit`}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition flex items-center gap-1.5 shadow-2xs"
              title="Manage course publish status & curriculum"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>Course Editor</span>
            </Link>

            {/* Delete Lecture Button (Matches Screenshot 2) */}
            <button
              type="button"
              onClick={handleDeleteLecture}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition border border-slate-200 hover:border-red-200"
              title="Delete lecture"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

          </div>
        </div>
      </div>

      {/* ======================= MAIN CONTENT ======================= */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
        
        {/* Video Player Canvas */}
        <section className="bg-black rounded-3xl overflow-hidden shadow-xl border border-slate-800">
          <InteractiveVideoPlayer
            lesson={lesson}
            interactions={interactions}
            initialPositionMs={0}
            seekToTimestampMs={seekToMs}
            seekNonce={seekNonce}
            onDurationChange={handlePlayerDurationChange}
            onTimeUpdate={(ms) => setCurrentVideoTimeMs(ms)}
            isStudentView={false}
          />
        </section>

        {/* ======================= INTERACTIVE ELEMENTS BREAKDOWN (Matches Screenshot 3) ======================= */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-slate-400 tracking-wider">
            <Layers className="h-4 w-4 text-[#993318]" />
            <span>Interactive Elements Breakdown</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Card 1: Checkpoint Slots & Pool */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold uppercase text-slate-400 tracking-wider block">
                  Checkpoint Slots & Pool
                </span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {slotCount}
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {slotCount} {slotCount === 1 ? 'slot' : 'slots'} &bull; {interactions.length} pooled questions
                </span>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-purple-50 text-purple-700 font-black text-xl flex items-center justify-center shrink-0">
                {slotCount}
              </div>
            </div>

            {/* Card 2: Randomized Question Delivery */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Shuffle className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">
                    Randomized Question Delivery
                  </h4>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {randomizePool 
                      ? 'Active: 1 question per slot to each student' 
                      : 'Fixed: All students receive identical variants'}
                  </p>
                </div>
              </div>

              {/* Toggle switch */}
              <button
                type="button"
                onClick={() => handleToggleRandomizePool(!randomizePool)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  randomizePool ? 'bg-[#993318]' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    randomizePool ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Card 3: Learner Analytics Button */}
            <div 
              onClick={handleOpenAnalytics}
              className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex items-center justify-between hover:border-orange-300 hover:shadow-md transition cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-orange-50 text-[#993318] flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                  <BarChart2 className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">
                    View Learner Analytics Dashboard
                  </h4>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Accuracy rates, student scores, and drop-off
                  </p>
                </div>
              </div>
            </div>

          </div>
        </section>

        {/* ======================= TIMELINE INTERACTION STUDIO ======================= */}
        <section>
          <TimelineEditor
            lectureId={lecId}
            durationSeconds={effectiveDurationSec}
            currentVideoTimeMs={currentVideoTimeMs}
            interactions={interactions}
            onRefreshInteractions={fetchStudioData}
            onSeekToTimestamp={(ms) => {
              setSeekToMs(ms);
              setSeekNonce((n) => n + 1);
            }}
            showCheckpointsToStudents={showCheckpointsToStudents}
            onToggleShowCheckpoints={handleToggleSuspense}
            randomizePool={randomizePool}
            onToggleRandomizePool={handleToggleRandomizePool}
          />
        </section>

      </main>

      {/* AI Auto-Convert Modal */}
      {isAiModalOpen && (
        <AiConversionModal
          lectureId={lecId}
          videoDurationSeconds={effectiveDurationSec}
          isOpen={isAiModalOpen}
          onClose={() => setIsAiModalOpen(false)}
          onSuccess={fetchStudioData}
        />
      )}

      {/* Lesson FAQs Modal */}
      {isFaqModalOpen && (
        <LessonFaqModal
          lectureId={lecId}
          isOpen={isFaqModalOpen}
          onClose={() => setIsFaqModalOpen(false)}
          onCountChange={(count) => fetchStudioData()}
        />
      )}

    </div>
  );
};
