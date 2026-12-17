import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart2,
  Users,
  CheckCircle2,
  Clock,
  Target,
  Bot,
  Play,
  Download,
  Search,
  RefreshCw,
  TrendingDown,
  Award,
  HelpCircle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getLectureAnalytics } from '../services/interactiveApi';

export interface LectureAnalyticsOverview {
  total_enrolled: number;
  active_viewers: number;
  completed_learners: number;
  completion_rate_pct: number;
  attendance_qualified: number;
  enable_attendance: boolean;
  attendance_threshold_seconds: number;
  avg_watch_time_seconds: number;
  avg_completion_pct: number;
  video_duration_seconds: number;
  avg_response_time_seconds: number;
  total_ai_doubts: number;
}

export interface RetentionBucket {
  label: string;
  reached_count: number;
  reached_pct: number;
}

export interface CheckpointOptionStat {
  index: number;
  label: string;
  count: number;
  is_correct: boolean;
}

export interface CheckpointAnalytic {
  interaction_id: number;
  title: string;
  question: string;
  checkpoint_slot: number;
  timestamp_ms: number;
  type: string;
  attempts: number;
  correct_count: number;
  accuracy_pct: number;
  avg_time_spent_seconds: number;
  option_stats: CheckpointOptionStat[];
}

export interface AiDoubtHotspot {
  id: number;
  student_name: string;
  user_code?: number | null;
  video_timestamp_ms: number;
  question: string;
  answer: string;
  created_at?: string | null;
}

export interface StudentAnalyticRow {
  user_id: number;
  full_name: string;
  email: string;
  user_code?: number | null;
  watch_time_seconds: number;
  max_watched_ms: number;
  completion_percentage: number;
  is_completed: boolean;
  attendance_marked: boolean;
  checkpoints_answered: number;
  checkpoints_correct: number;
  total_score: number;
  ai_doubts_count: number;
  last_watched_at?: string | null;
}

export interface LectureAnalyticsPayload {
  lecture_id: number;
  lecture_title?: string;
  total_answers_submitted: number;
  accuracy_rate_pct: number;
  average_score: number;
  correct_answers: number;
  overview?: LectureAnalyticsOverview;
  retention_buckets?: RetentionBucket[];
  checkpoints?: CheckpointAnalytic[];
  ai_doubts?: AiDoubtHotspot[];
  students?: StudentAnalyticRow[];
}

const formatDuration = (totalSec: number) => {
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
};

const formatTimestamp = (ms: number) => {
  const totalSec = Math.floor((ms || 0) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const LectureAnalytics: React.FC = () => {
  const { courseId, lectureId } = useParams<{ courseId: string; lectureId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const lecId = Number(lectureId);

  const [analytics, setAnalytics] = useState<LectureAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState<'overview' | 'checkpoints' | 'students' | 'doubts'>('overview');
  const [studentSearch, setStudentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED'>('ALL');

  const fetchAnalytics = async (isRefresh = false) => {
    if (!lecId) return;
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      const res = await getLectureAnalytics(lecId);
      setAnalytics(res.data?.data || null);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Could not load learner analytics for this lecture.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate(`/login?redirect=/instructor/courses/${courseId}/lectures/${lectureId}/analytics`);
      return;
    }
    if (user.role !== 'INSTRUCTOR' && user.role !== 'ADMIN') {
      navigate('/my-courses');
      return;
    }
    fetchAnalytics();
  }, [lecId, user?.id]);

  const overview = analytics?.overview;
  const retention = analytics?.retention_buckets || [];
  const checkpoints = analytics?.checkpoints || [];
  const doubts = analytics?.ai_doubts || [];
  const students = analytics?.students || [];

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      const matchesQuery =
        !q ||
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.user_code !== null && s.user_code !== undefined && String(s.user_code).includes(q));
      if (!matchesQuery) return false;

      if (statusFilter === 'COMPLETED') return s.is_completed;
      if (statusFilter === 'IN_PROGRESS') return !s.is_completed && (s.watch_time_seconds > 0 || s.checkpoints_answered > 0);
      if (statusFilter === 'NOT_STARTED') return !s.is_completed && s.watch_time_seconds === 0 && s.checkpoints_answered === 0;
      return true;
    });
  }, [students, studentSearch, statusFilter]);

  const handleJumpToStudio = (ms: number) => {
    navigate(`/instructor/courses/${courseId}/lectures/${lectureId}/studio?t=${Math.max(0, Math.floor(ms))}`);
  };

  const handleExportCsv = () => {
    if (!analytics) return;
    const headers = [
      'User Code',
      'Student Name',
      'Email',
      'Watch Time (s)',
      'Completion %',
      'Completed',
      'Attendance',
      'Checkpoints Answered',
      'Checkpoints Correct',
      'Score',
      'AI Doubts',
    ];
    const rows = students.map((s) => [
      s.user_code ?? '',
      `"${(s.full_name || '').replace(/"/g, '""')}"`,
      s.email,
      s.watch_time_seconds,
      s.completion_percentage,
      s.is_completed ? 'Yes' : 'No',
      s.attendance_marked ? 'Present' : 'Pending',
      s.checkpoints_answered,
      s.checkpoints_correct,
      s.total_score,
      s.ai_doubts_count,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lecture_${analytics.lecture_id}_learner_analytics.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
        <div className="flex items-center gap-3 text-slate-600 font-bold text-xs">
          <Loader2 className="h-5 w-5 animate-spin text-[#993318]" />
          <span>Loading Learner Analytics Dashboard...</span>
        </div>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center space-y-4 shadow-sm">
          <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
          <h2 className="text-lg font-black text-slate-900">Unable to Load Analytics</h2>
          <p className="text-xs text-slate-500">{error || 'Lecture analytics not found.'}</p>
          <Link
            to={`/instructor/courses/${courseId}/lectures/${lectureId}/studio`}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#993318] text-white text-xs font-bold rounded-xl"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Interactive Studio</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Page Header */}
      <div className="bg-white border-b border-slate-200/90 sticky top-16 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to={`/instructor/courses/${courseId}/lectures/${lectureId}/studio`}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition"
              title="Back to Lecture Interactive Studio"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="h-10 w-10 rounded-2xl bg-[#993318] text-white flex items-center justify-center shadow-md shadow-[#993318]/20 shrink-0">
              <BarChart2 className="h-5 w-5" />
            </div>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-[#993318] block">
                Learner Analytics &amp; Engagement Dashboard
              </span>
              <h1 className="text-base sm:text-lg font-black text-slate-900 truncate max-w-lg">
                {analytics.lecture_title || `Lecture #${analytics.lecture_id}`}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => fetchAnalytics(true)}
              disabled={refreshing}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <Link
              to={`/instructor/courses/${courseId}/lectures/${lectureId}/studio`}
              className="px-4 py-2 rounded-xl bg-[#993318] hover:bg-[#822a13] text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#993318]/20 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Studio</span>
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-2 border-t border-slate-100 overflow-x-auto">
          {[
            { id: 'overview', label: 'Retention & Drop-off' },
            { id: 'checkpoints', label: `Checkpoints (${checkpoints.length})` },
            { id: 'students', label: `Student Roster (${students.length})` },
            { id: 'doubts', label: `AI Doubt Hotspots (${doubts.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-3 px-4 text-xs font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#993318] text-[#993318]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* 6 KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
              <span>Viewers</span>
              <Users className="h-3.5 w-3.5 text-blue-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 mt-1">
              {overview?.active_viewers ?? 0}
              <span className="text-xs font-semibold text-slate-400"> / {overview?.total_enrolled ?? 0}</span>
            </p>
            <p className="text-[11px] text-slate-500 font-medium">Active / Enrolled</p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
              <span>Completion</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <p className="text-2xl font-black text-emerald-700 mt-1">
              {overview?.completion_rate_pct ?? 0}%
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              {overview?.completed_learners ?? 0} finished lecture
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
              <span>Avg Watch</span>
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 mt-1">
              {formatDuration(overview?.avg_watch_time_seconds ?? 0)}
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              {overview?.avg_completion_pct ?? 0}% avg watched
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
              <span>Accuracy</span>
              <Target className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <p className="text-2xl font-black text-slate-900 mt-1">
              {analytics.accuracy_rate_pct}%
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              {analytics.correct_answers} / {analytics.total_answers_submitted} correct
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
              <span>Avg Score</span>
              <Award className="h-3.5 w-3.5 text-[#993318]" />
            </div>
            <p className="text-2xl font-black text-[#993318] mt-1">
              {analytics.average_score} <span className="text-xs font-bold">pts</span>
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              {overview?.avg_response_time_seconds ?? 0}s avg response
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase">
              <span>AI Doubts</span>
              <Bot className="h-3.5 w-3.5 text-purple-600" />
            </div>
            <p className="text-2xl font-black text-purple-700 mt-1">
              {overview?.total_ai_doubts ?? doubts.length}
            </p>
            <p className="text-[11px] text-slate-500 font-medium">Questions asked</p>
          </div>
        </div>

        {/* TAB 1: RETENTION & DROP-OFF */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 space-y-5 shadow-xs">
              <div>
                <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-[#993318]" />
                  <span>Viewer Retention &amp; Drop-off Funnel</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Percentage of active viewers reaching each milestone of the lecture
                </p>
              </div>

              {overview?.active_viewers === 0 ? (
                <p className="text-xs text-slate-400 italic py-10 text-center">
                  No watch activity recorded yet for this lecture.
                </p>
              ) : (
                <div className="space-y-3.5 pt-1">
                  {retention.map((bucket) => (
                    <div key={bucket.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700">{bucket.label}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {bucket.reached_count} learners ({bucket.reached_pct}%)
                        </span>
                      </div>
                      <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#993318] to-orange-500 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, bucket.reached_pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
                <h2 className="text-base font-black text-slate-900">Attendance &amp; Assessment Summary</h2>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                    <span className="text-slate-600 font-medium">Attendance Tracking</span>
                    <span className={`font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                      overview?.enable_attendance
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-200 text-slate-600'
                    }`}>
                      {overview?.enable_attendance
                        ? `Active (${Math.round((overview.attendance_threshold_seconds || 0) / 60)}m req)`
                        : 'Disabled'}
                    </span>
                  </div>

                  {overview?.enable_attendance && (
                    <div className="flex items-center justify-between p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-2xl">
                      <span className="text-emerald-900 font-medium">Students Marked Present</span>
                      <span className="font-black text-emerald-700">
                        {overview.attendance_qualified} / {overview.total_enrolled}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                    <span className="text-slate-600 font-medium">Total Checkpoint Submissions</span>
                    <span className="font-black text-slate-900">{analytics.total_answers_submitted}</span>
                  </div>

                  <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-2xl">
                    <span className="text-slate-600 font-medium">Active Checkpoints</span>
                    <span className="font-black text-slate-900">{checkpoints.length}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CHECKPOINT ACCURACY & OPTION DISTRIBUTION */}
        {activeTab === 'checkpoints' && (
          <div className="space-y-4">
            {checkpoints.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                No active interactive checkpoints on this lecture yet.
              </div>
            ) : (
              checkpoints.map((cp) => (
                <div key={cp.interaction_id} className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800 uppercase">
                          Slot {cp.checkpoint_slot}
                        </span>
                        <span className="text-xs font-bold text-slate-500 font-mono">
                          @{formatTimestamp(cp.timestamp_ms)}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900">{cp.title}</span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">{cp.question}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <span className={`text-sm font-black ${
                          cp.attempts === 0
                            ? 'text-slate-400'
                            : cp.accuracy_pct >= 70
                            ? 'text-emerald-600'
                            : cp.accuracy_pct >= 40
                            ? 'text-amber-600'
                            : 'text-red-600'
                        }`}>
                          {cp.attempts > 0 ? `${cp.accuracy_pct}% accuracy` : 'No attempts'}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {cp.correct_count}/{cp.attempts} correct
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleJumpToStudio(cp.timestamp_ms)}
                        className="px-3 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl border border-purple-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                        title="Open in Interactive Studio at this timestamp"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Jump</span>
                      </button>
                    </div>
                  </div>

                  {cp.option_stats.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                      {cp.option_stats.map((opt) => {
                        const sharePct = cp.attempts > 0 ? Math.round((opt.count / cp.attempts) * 100) : 0;
                        return (
                          <div
                            key={opt.index}
                            className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                              opt.is_correct
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`font-semibold truncate ${opt.is_correct ? 'text-emerald-900' : 'text-slate-700'}`}>
                                {String.fromCharCode(65 + opt.index)}. {opt.label} {opt.is_correct ? '✓' : ''}
                              </span>
                              <span className="font-mono font-bold text-slate-700 shrink-0">
                                {opt.count} ({sharePct}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-white rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${opt.is_correct ? 'bg-emerald-500' : 'bg-slate-400'}`}
                                style={{ width: `${sharePct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: STUDENT ROSTER */}
        {activeTab === 'students' && (
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search student name, email, or code..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
                />
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'COMPLETED', label: 'Completed' },
                  { id: 'IN_PROGRESS', label: 'In Progress' },
                  { id: 'NOT_STARTED', label: 'Not Started' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id as any)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      statusFilter === f.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                No enrolled students match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-100">
                    <tr>
                      <th className="p-4">Student</th>
                      <th className="p-4">Watch Time</th>
                      <th className="p-4">Progress</th>
                      <th className="p-4">Checkpoints</th>
                      <th className="p-4">Score</th>
                      <th className="p-4">Doubts</th>
                      <th className="p-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((s) => (
                      <tr key={s.user_id} className="hover:bg-slate-50/70">
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            {s.user_code && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold text-slate-700">
                                #{s.user_code}
                              </span>
                            )}
                            <div>
                              <p className="font-bold text-slate-900">{s.full_name}</p>
                              <p className="text-[11px] text-slate-400">{s.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 font-mono text-slate-700">
                          {formatDuration(s.watch_time_seconds)}
                        </td>
                        <td className="p-4 w-40">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#993318] rounded-full"
                                style={{ width: `${Math.min(100, s.completion_percentage)}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] font-bold">{s.completion_percentage}%</span>
                          </div>
                        </td>
                        <td className="p-4 font-semibold">
                          {s.checkpoints_correct}/{s.checkpoints_answered} correct
                        </td>
                        <td className="p-4 font-bold text-[#993318]">{s.total_score} pts</td>
                        <td className="p-4 font-semibold text-purple-700">{s.ai_doubts_count}</td>
                        <td className="p-4 text-right">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            s.is_completed
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : s.watch_time_seconds > 0
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-500'
                          }`}>
                            {s.is_completed ? 'Completed' : s.watch_time_seconds > 0 ? 'In Progress' : 'Not Started'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: AI DOUBT HOTSPOTS */}
        {activeTab === 'doubts' && (
          <div className="space-y-3">
            {doubts.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                No student AI doubts have been asked on this lecture yet.
              </div>
            ) : (
              doubts.map((d) => (
                <div key={d.id} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-800 font-mono font-bold">
                        @{formatTimestamp(d.video_timestamp_ms)}
                      </span>
                      <span className="font-bold text-slate-900">
                        {d.student_name}
                        {d.user_code ? ` (#${d.user_code})` : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleJumpToStudio(d.video_timestamp_ms)}
                      className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Jump to Studio</span>
                    </button>
                  </div>

                  <p className="text-xs font-bold text-slate-800 flex items-start gap-1.5">
                    <HelpCircle className="h-3.5 w-3.5 text-orange-500 shrink-0 mt-0.5" />
                    <span>{d.question}</span>
                  </p>
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-2xl border border-slate-100 leading-relaxed">
                    {d.answer}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
};
