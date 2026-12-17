import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { 
  Play, 
  CheckCircle2, 
  Circle, 
  HelpCircle, 
  FileText, 
  Award, 
  ArrowLeft, 
  ChevronRight, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  BookOpen, 
  MessageSquare,
  Download,
  Menu,
  X,
  Bot,
  KeyRound,
  Sparkles as SparklesIcon
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../api/client';
import { EnrolledCoursePlayer, PlayerLecture } from '../types';
import { QuizRunner } from '../components/QuizRunner';
import { useAuth } from '../context/AuthContext';
import { InteractiveVideoPlayer } from '../components/learning/InteractiveVideoPlayer';
import { AiDoubtDrawer } from '../components/learning/AiDoubtDrawer';
import { AiKeyModal } from '../components/learning/AiKeyModal';
import { UserAiKeyStatus, getUserAiKey } from '../services/aiKeyApi';
import { getInteractiveLecture, InteractiveLectureResponse, InteractiveLesson } from '../services/interactiveApi';

export const LearnPlayer: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [playerData, setPlayerData] = useState<EnrolledCoursePlayer | null>(null);
  const [activeLecture, setActiveLecture] = useState<PlayerLecture | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCheckingKey, setIsCheckingKey] = useState(true);
  const [openSections, setOpenSections] = useState<Record<number, boolean>>({});
  const [activeTab, setActiveTab] = useState<'overview' | 'notes' | 'qa' | 'faqs'>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Interactive Learning State
  const [interactiveData, setInteractiveData] = useState<InteractiveLectureResponse['data'] | null>(null);
  const [loadingInteractive, setLoadingInteractive] = useState(false);
  const [currentVideoTimeMs, setCurrentVideoTimeMs] = useState(0);
  const [seekToTimestampMs, setSeekToTimestampMs] = useState<number | null>(null);
  const [seekNonce, setSeekNonce] = useState(0);
  const [isDoubtOpen, setIsDoubtOpen] = useState(false);
  const [pendingDoubtQuestion, setPendingDoubtQuestion] = useState('');
  const [aiKeyStatus, setAiKeyStatus] = useState<UserAiKeyStatus | null>(null);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [notesText, setNotesText] = useState('');
  const [notesSavedAt, setNotesSavedAt] = useState<string | null>(null);
  const [qaInput, setQaInput] = useState('');

  useEffect(() => {
    if (!activeLecture) return;

    // Load saved personal notes for this lecture
    const noteKey = `lms_notes_${user?.id || 'anon'}_${activeLecture.id}`;
    setNotesText(localStorage.getItem(noteKey) || '');
    setNotesSavedAt(null);

    if (activeLecture.content_type === 'VIDEO') {
      setInteractiveData(null);
      setLoadingInteractive(true);
      getInteractiveLecture(activeLecture.id)
        .then(res => setInteractiveData(res.data?.data || null))
        .catch(err => console.warn('Could not load interactive lecture details', err))
        .finally(() => setLoadingInteractive(false));
    } else {
      setInteractiveData(null);
      setLoadingInteractive(false);
      // Auto-complete ARTICLE or RESOURCE lectures when opened
      if (
        (activeLecture.content_type === 'ARTICLE' || activeLecture.content_type === 'RESOURCE') &&
        !activeLecture.is_completed
      ) {
        api.post('/player/progress', {
          lecture_id: activeLecture.id,
          watch_time_seconds: 0,
          is_completed: true
        }).then(() => fetchPlayerData(true)).catch(() => {});
      }
    }
  }, [activeLecture?.id]);

  useEffect(() => {
    if (!user) {
      navigate(`/login?redirect=/learn/${slug}`);
      return;
    }
    fetchPlayerData();
  }, [slug, user?.id]);

  const fetchPlayerData = async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
        setIsCheckingKey(true);
      }
      const [playerRes, keyData] = await Promise.all([
        api.get(`/player/course/${slug}`),
        getUserAiKey().catch(() => null)
      ]);

      const data: EnrolledCoursePlayer = playerRes.data;
      setPlayerData(data);
      if (keyData) {
        setAiKeyStatus(keyData);
      }

      // If active lecture is already set, update it in-place from fresh data
      setActiveLecture(prev => {
        if (!prev) {
          let initialLecture: PlayerLecture | null = null;
          for (const section of data.sections) {
            for (const lec of section.lectures) {
              if (!initialLecture && (lec.id === data.current_lecture_id || !lec.is_completed)) {
                initialLecture = lec;
              }
            }
          }
          if (!initialLecture && data.sections.length > 0 && data.sections[0].lectures.length > 0) {
            initialLecture = data.sections[0].lectures[0];
          }
          return initialLecture;
        }

        // Keep current lecture selected, update progress fields
        for (const section of data.sections) {
          const found = section.lectures.find(l => l.id === prev.id);
          if (found) return found;
        }
        return prev;
      });

      // Expand all sections initially on first load
      if (!silent) {
        const initialOpen: Record<number, boolean> = {};
        for (const section of data.sections) {
          initialOpen[section.id] = true;
        }
        setOpenSections(initialOpen);
      }

      // If user arrived from successful payment callback
      if (searchParams.get('payment') === 'success') {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
      }
    } catch (e: any) {
      console.error('Failed to load learning player', e);
      if (e.response?.status === 403) {
        alert('You are not enrolled in this course.');
        navigate(`/course/${slug}`);
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setIsCheckingKey(false);
      }
    }
  };

  const handleSelectLecture = (lecture: PlayerLecture) => {
    setActiveLecture(lecture);
    setSeekToTimestampMs(null);
  };

  const handleLectureCompleted = () => {
    fetchPlayerData(true);
  };

  const handleQuizPassed = async () => {
    if (activeLecture) {
      await api.post('/player/progress', {
        lecture_id: activeLecture.id,
        watch_time_seconds: 0,
        is_completed: true
      }).catch(() => {});
    }
    fetchPlayerData(true);
  };

  const toggleSection = (sectionId: number) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  if (loading || isCheckingKey || !playerData) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-4">
          <BookOpen className="h-12 w-12 text-orange-500 mx-auto animate-pulse" />
          <p className="text-sm font-medium text-slate-400">Loading your learning studio...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      
      {/* Top Learning Studio Header */}
      <header className="h-16 bg-slate-900 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between z-30 shrink-0">
        <div className="flex items-center gap-4">
          <Link
            to="/my-courses"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div>
            <span className="text-[10px] font-bold text-orange-400 uppercase tracking-wider block">
              Campus Active Learning Studio
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate max-w-xs sm:max-w-md">
              {playerData.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Gemini AI Key Status Pill */}
          <button
            type="button"
            onClick={() => setIsKeyModalOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs border transition-all shadow-xs cursor-pointer ${
              aiKeyStatus?.is_set && aiKeyStatus?.is_valid
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20 animate-pulse'
            }`}
            title="Manage personal Google Gemini API Key"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {aiKeyStatus?.is_set && aiKeyStatus?.is_valid
                ? `Gemini Key: ${aiKeyStatus.masked_key || 'Active'}`
                : 'Connect Gemini Key'}
            </span>
          </button>

          {/* Ask AI Doubt Action */}
          {activeLecture && activeLecture.content_type === 'VIDEO' && (
            <button
              onClick={() => setIsDoubtOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all shadow-purple-600/20 cursor-pointer"
            >
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">Ask AI Doubt</span>
            </button>
          )}

          {/* Progress Bar & Status */}
          <div className="hidden md:flex items-center gap-3">
            <div className="text-right">
              <span className="text-xs font-bold text-white">{playerData.progress_percentage}%</span>
              <span className="text-[10px] text-slate-400 block">Completed</span>
            </div>
            <div className="w-28 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${playerData.progress_percentage}%` }}
              ></div>
            </div>
          </div>

          {/* Certificate Action if Earned */}
          {playerData.certificate_hash && (
            <Link
              to={`/verify/${playerData.certificate_hash}`}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-md transition-all animate-bounce"
            >
              <Award className="h-4 w-4" />
              <span className="hidden sm:inline">Download Certificate</span>
            </Link>
          )}

          {/* Toggle Sidebar (Mobile) */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 lg:hidden"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Content Area (Player / Article / Quiz / Notes) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
          
          {/* Certificate Callout if 100% completed */}
          {playerData.is_completed && playerData.certificate_hash && (
            <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-emerald-500/20 border border-amber-500/40 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-amber-400 text-slate-950 rounded-xl">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="font-extrabold text-amber-300 text-sm sm:text-base">
                    Course 100% Completed & Verified!
                  </h4>
                  <p className="text-xs text-slate-300">
                    Your institutional Certificate of Completion with dynamic QR verification is ready.
                  </p>
                </div>
              </div>

              <Link
                to={`/verify/${playerData.certificate_hash}`}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold rounded-xl whitespace-nowrap shadow transition-all"
              >
                View Credential
              </Link>
            </div>
          )}

          {/* Active Lecture Display */}
          {activeLecture ? (
            <div>
              {activeLecture.content_type === 'VIDEO' ? (
                loadingInteractive ? (
                  <div className="w-full aspect-video bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-400 text-xs font-medium">Loading interactive lecture checkpoints...</p>
                  </div>
                ) : activeLecture.video_source_type === 'LOCAL' && activeLecture.video_status === 'PROCESSING' ? (
                  <div className="w-full aspect-video bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                    <h4 className="text-white font-semibold text-sm">Video is Transcoding on Campus Server</h4>
                    <p className="text-slate-400 text-xs max-w-sm">
                      This lecture is currently being converted to adaptive HLS multi-bitrate streams ({activeLecture.video_processing_progress || 10}%).
                    </p>
                    <button 
                      onClick={() => fetchPlayerData()} 
                      className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-xs font-medium rounded-lg text-indigo-200 transition"
                    >
                      Refresh Transcoding Status
                    </button>
                  </div>
                ) : (
                  (() => {
                    const cleanVideoUrl = activeLecture.youtube_video_id
                      ? (activeLecture.youtube_video_id.startsWith('http://') || activeLecture.youtube_video_id.startsWith('https://')
                          ? activeLecture.youtube_video_id
                          : `https://www.youtube.com/watch?v=${activeLecture.youtube_video_id}`)
                      : (activeLecture.hls_playlist_url || '');

                    const effectiveLesson: InteractiveLesson = {
                      id: activeLecture.id,
                      title: activeLecture.title,
                      content_type: activeLecture.content_type,
                      video_source_type: activeLecture.video_source_type || (activeLecture.youtube_video_id ? 'YOUTUBE' : 'LOCAL'),
                      video_url: cleanVideoUrl,
                      youtube_video_id: activeLecture.youtube_video_id,
                      hls_playlist_url: activeLecture.hls_playlist_url,
                      duration_seconds: activeLecture.video_duration_seconds || 0,
                      thumbnail_url: activeLecture.video_thumbnail_url,
                      course_title: playerData?.title,
                      course_slug: playerData?.slug,
                      subject_name: playerData?.title,
                      show_checkpoints_to_students: interactiveData?.lesson?.show_checkpoints_to_students ?? false,
                      randomize_pool: interactiveData?.lesson?.randomize_pool ?? false,
                      questions_per_student: interactiveData?.lesson?.questions_per_student ?? 1,
                      allow_ai_doubt: interactiveData?.lesson?.allow_ai_doubt ?? true,
                      allow_comments: interactiveData?.lesson?.allow_comments ?? true,
                      enable_attendance: interactiveData?.lesson?.enable_attendance ?? false,
                      attendance_threshold_seconds: interactiveData?.lesson?.attendance_threshold_seconds ?? 0,
                      my_watch_time_seconds: activeLecture.watch_time_seconds || 0,
                      my_is_completed: activeLecture.is_completed || false,
                      ...interactiveData?.lesson,
                    };

                    return (
                      <InteractiveVideoPlayer
                        key={activeLecture.id}
                        lesson={effectiveLesson}
                        interactions={interactiveData?.interactions || []}
                        initialPositionMs={interactiveData?.lesson?.my_last_watched_ms ?? 0}
                        seekToTimestampMs={seekToTimestampMs}
                        seekNonce={seekNonce}
                        isStudentView={true}
                        onTimeUpdate={(ms) => setCurrentVideoTimeMs(ms)}
                        onProgressUpdate={(_pct, isDone) => {
                          if (isDone && !activeLecture.is_completed) {
                            handleLectureCompleted();
                          }
                        }}
                        onInteractionCompleted={(interactionId, isCorrect, score) => {
                          // 1. Optimistically update interactiveData in state
                          setInteractiveData(prev => {
                            if (!prev) return prev;
                            return {
                              ...prev,
                              interactions: prev.interactions.map(inter => {
                                if (inter.id === interactionId) {
                                  return {
                                    ...inter,
                                    student_response: {
                                      response: { selected_option: null },
                                      is_correct: isCorrect,
                                      score: score
                                    }
                                  };
                                }
                                return inter;
                              })
                            };
                          });

                          // 2. Silently refresh interactive lecture details from backend
                          if (activeLecture?.id) {
                            getInteractiveLecture(activeLecture.id)
                              .then(res => {
                                if (res.data?.data) {
                                  setInteractiveData(res.data.data);
                                }
                              })
                              .catch(() => {});
                          }

                          // 3. Silently update course progress / TOC in background without unmounting video
                          fetchPlayerData(true);
                        }}
                      />
                    );
                  })()
                )
              ) : activeLecture.content_type === 'QUIZ' ? (
                <div className="py-4">
                  {activeLecture.quiz_id ? (
                    <QuizRunner
                      quizId={activeLecture.quiz_id}
                      onSuccess={handleQuizPassed}
                    />
                  ) : (
                    <div className="bg-slate-900 rounded-2xl p-8 border border-slate-800 max-w-xl mx-auto text-center space-y-3">
                      <HelpCircle className="h-10 w-10 text-amber-400 mx-auto" />
                      <h3 className="text-lg font-bold text-white">{activeLecture.title}</h3>
                      <p className="text-xs text-slate-400">
                        No quiz assessment has been linked to this lecture yet.
                      </p>
                    </div>
                  )}
                </div>
              ) : activeLecture.content_type === 'RESOURCE' ? (
                <div className="bg-slate-900 rounded-2xl p-8 border border-slate-800 max-w-3xl mx-auto space-y-6">
                  <div className="flex items-center gap-2 text-xs font-bold text-orange-400 uppercase">
                    <Download className="h-4 w-4" />
                    Downloadable Resource & Reference
                  </div>
                  <h2 className="text-2xl font-bold text-white">{activeLecture.title}</h2>
                  {activeLecture.article_body && (
                    <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-line">
                      {activeLecture.article_body}
                    </p>
                  )}
                  {activeLecture.resource_url ? (
                    <a
                      href={activeLecture.resource_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 bg-[#993318] hover:bg-[#822a13] text-white text-xs font-bold rounded-xl shadow-md transition"
                    >
                      <Download className="h-4 w-4" />
                      <span>Open / Download Resource</span>
                    </a>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No external resource URL attached.</p>
                  )}
                </div>
              ) : (
                /* Article Viewer */
                <div className="bg-slate-900 rounded-2xl p-8 border border-slate-800 max-w-3xl mx-auto space-y-6">
                  <div className="flex items-center gap-2 text-xs font-bold text-orange-400 uppercase">
                    <FileText className="h-4 w-4" />
                    Lecture Article & Notes
                  </div>
                  <h2 className="text-2xl font-bold text-white">{activeLecture.title}</h2>
                  <div className="text-slate-300 text-sm leading-relaxed whitespace-pre-line border-t border-slate-800 pt-6">
                    {activeLecture.article_body || 'No article content provided for this lecture.'}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-20 text-slate-500">
              Select a lecture from the curriculum sidebar to start learning.
            </div>
          )}

          {/* Bottom Tabs: Overview, Notes, Discussion */}
          {activeLecture && activeLecture.content_type !== 'QUIZ' && (
            <div className="bg-slate-900 rounded-2xl p-6 border border-slate-800 max-w-5xl mx-auto space-y-4">
              <div className="flex items-center gap-4 border-b border-slate-800 pb-3">
                <button
                  onClick={() => setActiveTab('overview')}
                  className={`text-xs font-bold pb-2 transition-colors ${
                    activeTab === 'overview'
                      ? 'text-orange-400 border-b-2 border-orange-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Lecture Overview
                </button>
                <button
                  onClick={() => setActiveTab('notes')}
                  className={`text-xs font-bold pb-2 transition-colors ${
                    activeTab === 'notes'
                      ? 'text-orange-400 border-b-2 border-orange-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Personal Notes
                </button>
                <button
                  onClick={() => setActiveTab('qa')}
                  className={`text-xs font-bold pb-2 transition-colors ${
                    activeTab === 'qa'
                      ? 'text-orange-400 border-b-2 border-orange-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Q&A Discussion
                </button>
                {interactiveData && interactiveData.faqs.length > 0 && (
                  <button
                    onClick={() => setActiveTab('faqs')}
                    className={`text-xs font-bold pb-2 transition-colors flex items-center gap-1.5 ${
                      activeTab === 'faqs'
                        ? 'text-orange-400 border-b-2 border-orange-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>Lecture FAQs ({interactiveData.faqs.length})</span>
                  </button>
                )}
              </div>

              {activeTab === 'overview' && (
                <div className="space-y-2 text-xs text-slate-300">
                  <h3 className="font-bold text-white text-base">{activeLecture.title}</h3>
                  <p className="text-slate-400">
                    Watch this lecture attentively. Watch time is tracked via heartbeat to ensure full course completion before unlocking your final certificate.
                  </p>
                </div>
              )}

              {activeTab === 'notes' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Notes for: <strong className="text-slate-200">{activeLecture.title}</strong></span>
                    {notesSavedAt && <span className="text-emerald-400 font-semibold">Saved locally at {notesSavedAt}</span>}
                  </div>
                  <textarea
                    value={notesText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNotesText(val);
                      const noteKey = `lms_notes_${user?.id || 'anon'}_${activeLecture.id}`;
                      localStorage.setItem(noteKey, val);
                      setNotesSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
                    }}
                    placeholder="Take notes for this lecture... (Automatically saved in your browser)"
                    rows={4}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  ></textarea>
                </div>
              )}

              {activeTab === 'qa' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPendingDoubtQuestion(qaInput.trim());
                    setIsDoubtOpen(true);
                    setQaInput('');
                  }}
                  className="text-xs text-slate-400 space-y-3"
                >
                  <p>Have a question about this lecture? Ask the AI Tutor or open the contextual doubt drawer at the current timestamp.</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={qaInput}
                      onChange={(e) => setQaInput(e.target.value)}
                      placeholder="Type a question or click Ask AI Tutor..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition flex items-center gap-1.5 shrink-0"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>Ask AI Tutor</span>
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'faqs' && interactiveData && (
                <div className="space-y-3 text-xs">
                  <h3 className="font-bold text-white text-sm">Frequently Asked Questions</h3>
                  <div className="space-y-2">
                    {interactiveData.faqs.map((faq) => (
                      <div key={faq.id} className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                        <h4 className="text-xs font-bold text-orange-400">{faq.question}</h4>
                        <p className="text-xs text-slate-300 leading-relaxed">{faq.answer}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* AI Doubt Drawer */}
          {activeLecture && isDoubtOpen && (
            <AiDoubtDrawer
              lectureId={activeLecture.id}
              currentTimestampMs={currentVideoTimeMs}
              isOpen={isDoubtOpen}
              initialQuestion={pendingDoubtQuestion}
              onClose={() => {
                setIsDoubtOpen(false);
                setPendingDoubtQuestion('');
              }}
              onJumpToTimestamp={(ms) => {
                setSeekToTimestampMs(ms);
                setSeekNonce((n) => n + 1);
              }}
            />
          )}

        </div>

        {/* Right Sidebar: Course Curriculum Navigation */}
        <aside
          className={`w-80 sm:w-96 bg-slate-900 border-l border-slate-800 flex flex-col shrink-0 transition-all duration-300 ${
            sidebarOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">Course Curriculum</h3>
            <span className="text-xs font-semibold text-slate-400">
              {playerData.sections.length} Sections
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-800 dark-scrollbar">
            {playerData.sections.map((sec) => {
              const isOpen = !!openSections[sec.id];
              return (
                <div key={sec.id} className="bg-slate-900">
                  <button
                    onClick={() => toggleSection(sec.id)}
                    className="w-full p-4 hover:bg-slate-800/60 flex items-center justify-between text-left transition-colors"
                  >
                    <div>
                      <span className="text-xs font-bold text-white block">{sec.title}</span>
                      <span className="text-[11px] text-slate-400">{sec.lectures.length} Lectures</span>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="bg-slate-950/60 divide-y divide-slate-800/40">
                      {sec.lectures.map((lec) => {
                        const isActive = activeLecture?.id === lec.id;
                        return (
                          <button
                            key={lec.id}
                            onClick={() => handleSelectLecture(lec)}
                            className={`w-full p-3.5 flex items-start gap-3 text-left transition-colors ${
                              isActive
                                ? 'bg-orange-600/15 border-l-4 border-orange-500 text-white'
                                : 'hover:bg-slate-800/40 text-slate-300'
                            }`}
                          >
                            <div className="mt-0.5 shrink-0">
                              {lec.is_completed ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Circle className="h-4 w-4 text-slate-600" />
                              )}
                            </div>

                            <div className="flex-1">
                              <p className={`text-xs font-semibold line-clamp-2 ${isActive ? 'text-orange-400 font-bold' : ''}`}>
                                {lec.title}
                              </p>
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                                {lec.content_type === 'VIDEO' ? (
                                  <span className="flex items-center gap-1">
                                    <Play className="h-3 w-3" /> {Math.round(lec.video_duration_seconds / 60)} min
                                  </span>
                                ) : lec.content_type === 'QUIZ' ? (
                                  <span className="flex items-center gap-1 text-purple-400 font-bold">
                                    <HelpCircle className="h-3 w-3" /> Assessment
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1">
                                    <FileText className="h-3 w-3" /> Article
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Manual / Auto Key Modal Launcher */}
      <AiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        onKeyUpdated={(updated) => {
          setAiKeyStatus(updated);
          if (updated?.is_set && updated?.is_valid) {
            setIsKeyModalOpen(false);
          }
        }}
      />
    </div>
  );
};
