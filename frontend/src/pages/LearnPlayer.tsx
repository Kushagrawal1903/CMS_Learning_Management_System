import React, { useState, useEffect } from 'react';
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
  X
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../api/client';
import { EnrolledCoursePlayer, PlayerLecture } from '../types';
import { YouTubePlayer } from '../components/YouTubePlayer';
import { HLSPlayer } from '../components/HLSPlayer';
import { QuizRunner } from '../components/QuizRunner';
import { useAuth } from '../context/AuthContext';

export const LearnPlayer: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [playerData, setPlayerData] = useState<EnrolledCoursePlayer | null>(null);
  const [activeLecture, setActiveLecture] = useState<PlayerLecture | null>(null);
  const [loading, setLoading] = useState(true);
  const [openSections, setOpenSections] = useState<Record<number, boolean>>({});
  const [activeTab, setActiveTab] = useState<'overview' | 'notes' | 'qa'>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showQuizModal, setShowQuizModal] = useState(false);

  useEffect(() => {
    if (!user) {
      navigate(`/login?redirect=/learn/${slug}`);
      return;
    }
    fetchPlayerData();
  }, [slug, user]);

  const fetchPlayerData = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/player/course/${slug}`);
      const data: EnrolledCoursePlayer = res.data;
      setPlayerData(data);

      // Find initial active lecture
      let initialLecture: PlayerLecture | null = null;
      const initialOpen: Record<number, boolean> = {};

      for (const section of data.sections) {
        initialOpen[section.id] = true;
        for (const lec of section.lectures) {
          if (!initialLecture && (lec.id === data.current_lecture_id || !lec.is_completed)) {
            initialLecture = lec;
          }
        }
      }

      // Default to first lecture if all completed
      if (!initialLecture && data.sections.length > 0 && data.sections[0].lectures.length > 0) {
        initialLecture = data.sections[0].lectures[0];
      }

      setOpenSections(initialOpen);
      setActiveLecture(initialLecture);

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
      setLoading(false);
    }
  };

  const handleSelectLecture = (lecture: PlayerLecture) => {
    setActiveLecture(lecture);
    setShowQuizModal(false);
  };

  const handleLectureCompleted = () => {
    fetchPlayerData();
  };

  const toggleSection = (sectionId: number) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  if (loading || !playerData) {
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

              <a
                href={`/verify/${playerData.certificate_hash}`}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold rounded-xl whitespace-nowrap shadow transition-all"
              >
                View Credential
              </a>
            </div>
          )}

          {/* Active Lecture Display */}
          {activeLecture ? (
            <div>
              {activeLecture.content_type === 'VIDEO' ? (
                activeLecture.video_source_type === 'LOCAL' || (activeLecture.hls_playlist_url && !activeLecture.youtube_video_id) ? (
                  activeLecture.video_status === 'PROCESSING' ? (
                    <div className="w-full aspect-video bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                      <h4 className="text-white font-semibold text-sm">Video is Transcoding on Campus Server</h4>
                      <p className="text-slate-400 text-xs max-w-sm">
                        This lecture is currently being converted to adaptive HLS multi-bitrate streams ({activeLecture.video_processing_progress || 10}%).
                      </p>
                      <button 
                        onClick={fetchPlayerData} 
                        className="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-xs font-medium rounded-lg text-indigo-200 transition"
                      >
                        Refresh Transcoding Status
                      </button>
                    </div>
                  ) : (
                    <HLSPlayer
                      key={activeLecture.id}
                      src={activeLecture.hls_playlist_url || ''}
                      poster={activeLecture.video_thumbnail_url}
                      initialTime={activeLecture.watch_time_seconds}
                      title={activeLecture.title}
                      onProgress={(cur, dur, isDone) => {
                        api.post('/player/progress', {
                          lecture_id: activeLecture.id,
                          watch_time_seconds: cur,
                          is_completed: isDone
                        }).catch(() => {});
                      }}
                      onEnded={() => {
                        api.post('/player/progress', {
                          lecture_id: activeLecture.id,
                          watch_time_seconds: activeLecture.video_duration_seconds || 100,
                          is_completed: true
                        }).then(() => handleLectureCompleted()).catch(() => {});
                      }}
                    />
                  )
                ) : (
                  <YouTubePlayer
                    key={activeLecture.id}
                    lectureId={activeLecture.id}
                    youtubeVideoId={activeLecture.youtube_video_id || ''}
                    durationSeconds={activeLecture.video_duration_seconds}
                    isCompleted={activeLecture.is_completed}
                    initialWatchTime={activeLecture.watch_time_seconds}
                    onCompleted={handleLectureCompleted}
                  />
                )
              ) : activeLecture.content_type === 'QUIZ' ? (
                <div className="py-4">
                  <QuizRunner
                    quizId={activeLecture.quiz_id || 1}
                    onSuccess={handleLectureCompleted}
                  />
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
                  <textarea
                    placeholder="Take notes for this lecture... (Saved locally)"
                    rows={4}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  ></textarea>
                </div>
              )}

              {activeTab === 'qa' && (
                <div className="text-xs text-slate-400 space-y-3">
                  <p>Have a question about this lecture? Ask our faculty or peers in the forum.</p>
                  <input
                    type="text"
                    placeholder="Ask a question..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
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
    </div>
  );
};
