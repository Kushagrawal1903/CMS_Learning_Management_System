import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  BookOpen, 
  Layers, 
  Video, 
  FileText, 
  HelpCircle, 
  Users, 
  Sparkles, 
  Plus, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  Eye, 
  Save, 
  Loader2, 
  Play, 
  ExternalLink,
  DollarSign,
  Award,
  AlertCircle,
  Clock,
  CheckSquare,
  Upload,
  HardDrive,
  Youtube,
  RefreshCw,
  FileVideo
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Category, InstructorStudentProgress } from '../types';

interface LectureItem {
  id: number;
  section_id: number;
  title: string;
  content_type: 'VIDEO' | 'ARTICLE' | 'QUIZ' | 'RESOURCE';
  video_source_type?: 'LOCAL' | 'YOUTUBE' | 'NONE';
  youtube_video_id?: string;
  hls_playlist_url?: string;
  video_thumbnail_url?: string;
  video_status?: 'READY' | 'PROCESSING' | 'FAILED' | 'NONE';
  video_processing_progress?: number;
  video_duration_seconds: number;
  article_body?: string;
  resource_url?: string;
  is_previewable: boolean;
  sort_order: number;
}

interface QuizSummaryItem {
  id: number;
  course_id: number;
  lecture_id?: number | null;
  title: string;
  description?: string | null;
  passing_percentage: number;
  time_limit_minutes: number;
  max_attempts: number;
}

interface SectionItem {
  id: number;
  course_id: number;
  title: string;
  sort_order: number;
  lectures: LectureItem[];
}

interface CourseData {
  id: number;
  title: string;
  slug: string;
  subtitle?: string;
  description?: string;
  category_id: number;
  category_name?: string;
  level: string;
  language: string;
  price: number;
  discounted_price: number;
  is_free: boolean;
  is_published: boolean;
  thumbnail_url?: string;
  preview_video_url?: string;
  passing_percentage: number;
  what_you_will_learn: string[];
  requirements: string[];
  tags: string[];
  total_students: number;
  sections: SectionItem[];
  quizzes?: QuizSummaryItem[];
}

export const CourseEditor: React.FC = () => {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'details' | 'curriculum' | 'quiz' | 'students'>('curriculum');
  const [course, setCourse] = useState<CourseData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [students, setStudents] = useState<InstructorStudentProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Course Details Form State
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<number>(1);
  const [level, setLevel] = useState('ALL');
  const [language, setLanguage] = useState('English');
  const [price, setPrice] = useState<number>(499);
  const [discountedPrice, setDiscountedPrice] = useState<number>(299);
  const [isFree, setIsFree] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [previewVideoUrl, setPreviewVideoUrl] = useState('');
  const [passingPercentage, setPassingPercentage] = useState(70);
  const [whatYouWillLearn, setWhatYouWillLearn] = useState('');
  const [requirements, setRequirements] = useState('');

  // Modals / Inline states for Section & Lecture CRUD
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [isAddingSection, setIsAddingSection] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState<number | null>(null);
  const [editingSectionTitle, setEditingSectionTitle] = useState('');

  // Lecture Modal State
  const [lectureModalOpen, setLectureModalOpen] = useState(false);
  const [targetSectionId, setTargetSectionId] = useState<number | null>(null);
  const [editingLectureId, setEditingLectureId] = useState<number | null>(null);
  const [lecTitle, setLecTitle] = useState('');
  const [lecType, setLecType] = useState<'VIDEO' | 'ARTICLE' | 'QUIZ' | 'RESOURCE'>('VIDEO');
  const [lecVideoSource, setLecVideoSource] = useState<'LOCAL' | 'YOUTUBE'>('LOCAL');
  const [lecYoutube, setLecYoutube] = useState('');
  const [lecHlsUrl, setLecHlsUrl] = useState<string>('');
  const [lecThumbnailUrl, setLecThumbnailUrl] = useState<string>('');
  const [lecVideoStatus, setLecVideoStatus] = useState<string>('READY');
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [lecDuration, setLecDuration] = useState<number>(600);
  const [lecArticle, setLecArticle] = useState('');
  const [lecResourceUrl, setLecResourceUrl] = useState('');
  const [lecIsPreview, setLecIsPreview] = useState(false);

  // Quiz Builder State
  const [quizTitle, setQuizTitle] = useState('');
  const [quizPassingPct, setQuizPassingPct] = useState(70);
  const [quizTimeLimit, setQuizTimeLimit] = useState(15);
  const [quizMaxAttempts, setQuizMaxAttempts] = useState(5);
  const [quizLectureId, setQuizLectureId] = useState<number | ''>('');
  const [quizQuestions, setQuizQuestions] = useState<
    { question_text: string; explanation: string; options: { option_text: string; is_correct: boolean }[] }[]
  >([
    {
      question_text: '',
      explanation: '',
      options: [
        { option_text: '', is_correct: true },
        { option_text: '', is_correct: false },
        { option_text: '', is_correct: false },
        { option_text: '', is_correct: false },
      ],
    },
  ]);
  const [creatingQuiz, setCreatingQuiz] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const fetchCourseData = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/instructor/courses/${courseId}`);
      const data: CourseData = res.data;
      setCourse(data);

      setTitle(data.title);
      setSubtitle(data.subtitle || '');
      setDescription(data.description || '');
      setCategoryId(data.category_id);
      setLevel(data.level);
      setLanguage(data.language || 'English');
      setPrice(data.price);
      setDiscountedPrice(data.discounted_price);
      setIsFree(data.is_free);
      setIsPublished(data.is_published);
      setThumbnailUrl(data.thumbnail_url || '');
      setPreviewVideoUrl(data.preview_video_url || '');
      setPassingPercentage(data.passing_percentage || 70);
      setWhatYouWillLearn((data.what_you_will_learn || []).join('\n'));
      setRequirements((data.requirements || []).join('\n'));
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to load course');
      navigate('/instructor');
    } finally {
      setLoading(false);
    }
  };

  const fetchStudents = async () => {
    try {
      const res = await api.get(`/instructor/courses/${courseId}/students`);
      setStudents(res.data);
    } catch (e) {
      console.error('Failed to fetch students', e);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate('/login?redirect=/instructor');
      return;
    }
    if (user.role !== 'INSTRUCTOR' && user.role !== 'ADMIN') {
      navigate('/my-courses');
      return;
    }
    api.get('/courses/categories').then((res) => setCategories(res.data));
    fetchCourseData();
  }, [courseId, user?.id]);

  useEffect(() => {
    if (activeTab === 'students') {
      fetchStudents();
    }
  }, [activeTab]);

  // Handle Save Course Info
  const handleSaveCourseInfo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      setSaving(true);
      const learnArray = whatYouWillLearn
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const reqArray = requirements
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      await api.put(`/instructor/courses/${courseId}`, {
        title,
        subtitle,
        description,
        category_id: categoryId,
        level,
        language,
        price: isFree ? 0 : price,
        discounted_price: isFree ? 0 : discountedPrice,
        is_free: isFree,
        is_published: isPublished,
        thumbnail_url: thumbnailUrl,
        preview_video_url: previewVideoUrl,
        passing_percentage: passingPercentage,
        what_you_will_learn: learnArray,
        requirements: reqArray
      });

      showToast('Course details saved successfully!');
      fetchCourseData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to update course details');
    } finally {
      setSaving(false);
    }
  };

  // Toggle Publish Status
  const handleTogglePublish = async () => {
    const prevStatus = isPublished;
    const newStatus = !prevStatus;
    try {
      setIsPublished(newStatus);
      await api.put(`/instructor/courses/${courseId}`, { is_published: newStatus });
      showToast(newStatus ? 'Course is now Live & Published!' : 'Course changed to Draft mode.');
      if (course) setCourse({ ...course, is_published: newStatus });
    } catch (err) {
      setIsPublished(prevStatus);
      alert('Failed to update publish status');
    }
  };

  // Section Handlers
  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionTitle.trim()) return;
    try {
      await api.post(`/instructor/courses/${courseId}/sections`, {
        title: newSectionTitle.trim()
      });
      setNewSectionTitle('');
      setIsAddingSection(false);
      showToast('Section added successfully!');
      fetchCourseData();
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to add section');
    }
  };

  const handleUpdateSection = async (sectionId: number) => {
    if (!editingSectionTitle.trim()) return;
    try {
      await api.put(`/instructor/sections/${sectionId}`, {
        title: editingSectionTitle.trim()
      });
      setEditingSectionId(null);
      showToast('Section title updated!');
      fetchCourseData();
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to update section');
    }
  };

  const handleDeleteSection = async (sectionId: number) => {
    if (!window.confirm('Are you sure you want to delete this section and all its lectures?')) return;
    try {
      await api.delete(`/instructor/sections/${sectionId}`);
      showToast('Section deleted');
      fetchCourseData();
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to delete section');
    }
  };

  // Lecture Handlers
  const openAddLectureModal = (sectionId: number) => {
    setTargetSectionId(sectionId);
    setEditingLectureId(null);
    setLecTitle('');
    setLecType('VIDEO');
    setLecVideoSource('LOCAL');
    setLecYoutube('');
    setLecHlsUrl('');
    setLecThumbnailUrl('');
    setLecVideoStatus('READY');
    setSelectedVideoFile(null);
    setUploadProgress(0);
    setIsUploadingVideo(false);
    setLecDuration(600);
    setLecArticle('');
    setLecResourceUrl('');
    setLecIsPreview(false);
    setLectureModalOpen(true);
  };

  const openEditLectureModal = (lecture: LectureItem) => {
    setTargetSectionId(lecture.section_id);
    setEditingLectureId(lecture.id);
    setLecTitle(lecture.title);
    setLecType(lecture.content_type || 'VIDEO');
    setLecVideoSource(
      lecture.video_source_type === 'YOUTUBE' 
        ? 'YOUTUBE' 
        : (lecture.hls_playlist_url ? 'LOCAL' : (lecture.youtube_video_id ? 'YOUTUBE' : 'LOCAL'))
    );
    setLecYoutube(lecture.youtube_video_id || '');
    setLecHlsUrl(lecture.hls_playlist_url || '');
    setLecThumbnailUrl(lecture.video_thumbnail_url || '');
    setLecVideoStatus(lecture.video_status || 'READY');
    setSelectedVideoFile(null);
    setUploadProgress(0);
    setIsUploadingVideo(false);
    setLecDuration(lecture.video_duration_seconds || 600);
    setLecArticle(lecture.article_body || '');
    setLecResourceUrl(lecture.resource_url || '');
    setLecIsPreview(lecture.is_previewable);
    setLectureModalOpen(true);
  };

  const handleSaveLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lecTitle.trim()) return;
    try {
      let savedLectureId = editingLectureId;

      if (editingLectureId) {
        // Update existing lecture metadata
        await api.put(`/instructor/lectures/${editingLectureId}`, {
          title: lecTitle.trim(),
          content_type: lecType,
          video_source_type: lecType === 'VIDEO' ? lecVideoSource : 'NONE',
          youtube_video_id: (lecType === 'VIDEO' && lecVideoSource === 'YOUTUBE') ? lecYoutube : null,
          video_duration_seconds: lecType === 'VIDEO' ? Number(lecDuration) : 0,
          article_body: (lecType === 'ARTICLE' || lecType === 'RESOURCE') ? lecArticle : null,
          resource_url: lecType === 'RESOURCE' ? lecResourceUrl : null,
          is_previewable: lecIsPreview
        });
        showToast('Lecture updated successfully!');
      } else if (targetSectionId) {
        // Create new lecture
        const res = await api.post(`/instructor/sections/${targetSectionId}/lectures`, {
          title: lecTitle.trim(),
          content_type: lecType,
          video_source_type: lecType === 'VIDEO' ? lecVideoSource : 'NONE',
          youtube_video_id: (lecType === 'VIDEO' && lecVideoSource === 'YOUTUBE') ? lecYoutube : null,
          video_duration_seconds: lecType === 'VIDEO' ? Number(lecDuration) : 0,
          article_body: (lecType === 'ARTICLE' || lecType === 'RESOURCE') ? lecArticle : null,
          resource_url: lecType === 'RESOURCE' ? lecResourceUrl : null,
          is_previewable: lecIsPreview
        });
        savedLectureId = res.data.lecture_id;
        showToast('New lecture added to section!');
      }

      // If a local video file was selected, upload it now
      if (lecType === 'VIDEO' && lecVideoSource === 'LOCAL' && selectedVideoFile && savedLectureId) {
        setIsUploadingVideo(true);
        const formData = new FormData();
        formData.append('file', selectedVideoFile);

        await api.post(`/instructor/lectures/${savedLectureId}/video-upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(pct);
            }
          }
        });
        showToast('Video uploaded! Campus server is transcoding HLS streams.');
      }

      setLectureModalOpen(false);
      fetchCourseData();
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to save lecture');
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleDeleteLecture = async (lectureId: number) => {
    if (!window.confirm('Delete this lecture?')) return;
    try {
      await api.delete(`/instructor/lectures/${lectureId}`);
      showToast('Lecture deleted');
      fetchCourseData();
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to delete lecture');
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizTitle.trim()) return;
    const validQuestions = quizQuestions
      .filter((q) => q.question_text.trim())
      .map((q, idx) => ({
        question_text: q.question_text.trim(),
        question_type: 'MCQ_SINGLE',
        points: 1,
        explanation: q.explanation.trim() || undefined,
        sort_order: idx + 1,
        options: q.options.filter((o) => o.option_text.trim()),
      }));
    if (validQuestions.length === 0) {
      alert('Please add at least one question with options.');
      return;
    }

    try {
      setCreatingQuiz(true);
      await api.post(`/instructor/courses/${courseId}/quiz`, {
        title: quizTitle.trim(),
        passing_percentage: quizPassingPct,
        time_limit_minutes: quizTimeLimit,
        max_attempts: quizMaxAttempts,
        lecture_id: quizLectureId ? Number(quizLectureId) : null,
        questions: validQuestions,
      });
      setQuizTitle('');
      setQuizLectureId('');
      setQuizQuestions([
        {
          question_text: '',
          explanation: '',
          options: [
            { option_text: '', is_correct: true },
            { option_text: '', is_correct: false },
            { option_text: '', is_correct: false },
            { option_text: '', is_correct: false },
          ],
        },
      ]);
      showToast('Assessment quiz created successfully!');
      fetchCourseData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to create quiz');
    } finally {
      setCreatingQuiz(false);
    }
  };

  const handleDeleteQuiz = async (quizId: number) => {
    if (!window.confirm('Delete this quiz assessment?')) return;
    try {
      await api.delete(`/instructor/quizzes/${quizId}`);
      showToast('Quiz deleted');
      fetchCourseData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to delete quiz');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#993318]" />
      </div>
    );
  }

  if (!course) return null;

  return (
    <div className="min-h-screen bg-slate-100/70 pb-20">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 text-xs font-bold flex items-center gap-2 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Studio Control Bar */}
      <div className="bg-white border-b border-slate-200 sticky top-16 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/instructor"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase text-[#993318] tracking-wider">
                  Course Studio
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  isPublished ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                }`}>
                  {isPublished ? '● Published' : '○ Draft Mode'}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 truncate max-w-lg">
                {course.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleTogglePublish}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                isPublished 
                  ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-500 shadow-sm'
              }`}
            >
              {isPublished ? 'Unpublish to Draft' : 'Publish Course Live'}
            </button>

            <Link
              to={`/learn/${course.slug}`}
              target="_blank"
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors flex items-center gap-1.5"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Student View</span>
            </Link>

            {activeTab === 'details' && (
              <button
                onClick={() => handleSaveCourseInfo()}
                disabled={saving}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#993318] hover:bg-[#822a13] shadow-md shadow-[#993318]/20 transition-all flex items-center gap-1.5 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Save Changes</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-2 border-t border-slate-100 overflow-x-auto">
          <button
            onClick={() => setActiveTab('curriculum')}
            className={`py-3 px-4 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'curriculum'
                ? 'border-[#993318] text-[#993318]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Curriculum & Lectures ({course.sections.reduce((acc, s) => acc + s.lectures.length, 0)})</span>
          </button>

          <button
            onClick={() => setActiveTab('details')}
            className={`py-3 px-4 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'details'
                ? 'border-[#993318] text-[#993318]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Course Details & Pricing</span>
          </button>

          <button
            onClick={() => setActiveTab('quiz')}
            className={`py-3 px-4 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'quiz'
                ? 'border-[#993318] text-[#993318]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>Quizzes & Assessments ({course.quizzes?.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('students')}
            className={`py-3 px-4 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'students'
                ? 'border-[#993318] text-[#993318]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Enrolled Students ({course.total_students})</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        
        {/* ======================= TAB 1: CURRICULUM BUILDER ======================= */}
        {activeTab === 'curriculum' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
              <div>
                <h2 className="text-xl font-black text-slate-900">Curriculum Structure</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Organize your course into sections and video/article lectures. You can add unlisted YouTube videos or markdown text.
                </p>
              </div>

              <button
                onClick={() => setIsAddingSection(true)}
                className="px-4 py-2.5 bg-[#993318] hover:bg-[#822a13] text-white rounded-2xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#993318]/20 transition-all self-start sm:self-auto"
              >
                <Plus className="h-4 w-4" />
                <span>Add New Section</span>
              </button>
            </div>

            {/* Add Section Inline Form */}
            {isAddingSection && (
              <form onSubmit={handleAddSection} className="bg-orange-50/70 border border-orange-200 p-5 rounded-3xl space-y-3 animate-in fade-in">
                <h4 className="text-xs font-extrabold uppercase text-[#993318] tracking-wider">New Section</h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="e.g. Section 2: Deep Dive into PyTorch Tensors"
                    value={newSectionTitle}
                    onChange={(e) => setNewSectionTitle(e.target.value)}
                    className="flex-1 p-3 bg-white border border-orange-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
                  />
                  <button
                    type="submit"
                    className="px-5 py-3 bg-[#993318] text-white text-xs font-bold rounded-xl hover:bg-[#822a13]"
                  >
                    Save Section
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingSection(false)}
                    className="px-4 py-3 bg-white text-slate-600 text-xs font-bold rounded-xl border border-slate-200 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Sections Accordion List */}
            {course.sections.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 p-8 space-y-3">
                <Layers className="h-10 w-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">No curriculum sections yet</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Get started by adding your first section, then upload video lectures and reading materials.
                </p>
                <button
                  onClick={() => setIsAddingSection(true)}
                  className="px-4 py-2 bg-[#993318] text-white text-xs font-bold rounded-xl"
                >
                  Create First Section
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {course.sections.map((sec, secIdx) => (
                  <div key={sec.id} className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                    {/* Section Header */}
                    <div className="p-4 sm:p-5 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <span className="h-7 w-7 rounded-xl bg-slate-200 text-slate-700 font-black text-xs flex items-center justify-center shrink-0">
                          {secIdx + 1}
                        </span>

                        {editingSectionId === sec.id ? (
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editingSectionTitle}
                              onChange={(e) => setEditingSectionTitle(e.target.value)}
                              className="flex-1 p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                            />
                            <button
                              onClick={() => handleUpdateSection(sec.id)}
                              className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold"
                            >
                              Save
                            </button>
                            <button
                              onClick={() => setEditingSectionId(null)}
                              className="px-3 py-2 bg-slate-200 text-slate-700 rounded-lg text-xs font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <h3 className="font-extrabold text-sm text-slate-900 truncate">
                              {sec.title}
                            </h3>
                            <span className="text-[11px] font-medium text-slate-500">
                              {sec.lectures.length} {sec.lectures.length === 1 ? 'Lecture' : 'Lectures'}
                            </span>
                          </div>
                        )}
                      </div>

                      {editingSectionId !== sec.id && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => openAddLectureModal(sec.id)}
                            className="px-3 py-1.5 bg-white hover:bg-orange-50 text-[#993318] border border-orange-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Add Lecture</span>
                          </button>
                          <button
                            onClick={() => {
                              setEditingSectionId(sec.id);
                              setEditingSectionTitle(sec.title);
                            }}
                            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                            title="Edit section title"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteSection(sec.id)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                            title="Delete section"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Lectures List */}
                    <div className="divide-y divide-slate-100">
                      {sec.lectures.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400 italic">
                          No lectures in this section yet. Click "+ Add Lecture" above to add one.
                        </div>
                      ) : (
                        sec.lectures.map((lec, lecIdx) => (
                          <div key={lec.id} className="p-4 sm:px-6 flex items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-8 w-8 rounded-xl bg-orange-50 text-[#993318] flex items-center justify-center shrink-0">
                                {lec.content_type === 'ARTICLE' ? (
                                  <FileText className="h-4 w-4" />
                                ) : (
                                  <Play className="h-4 w-4 fill-current" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {lecIdx + 1}. {lec.title}
                                  </p>
                                  {lec.is_previewable && (
                                    <span className="text-[10px] font-extrabold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                                      Free Preview
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                                  <span>{lec.content_type}</span>
                                  {lec.content_type === 'VIDEO' && (
                                    <>
                                      <span>&bull;</span>
                                      {lec.video_source_type === 'LOCAL' || (lec.hls_playlist_url && !lec.youtube_video_id) ? (
                                        <span className="inline-flex items-center gap-1 font-bold text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                                          <HardDrive className="h-3 w-3" /> Campus HLS
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 font-bold text-[10px] text-red-700 bg-red-50 px-2 py-0.5 rounded-md border border-red-200">
                                          <Youtube className="h-3 w-3" /> YouTube
                                        </span>
                                      )}

                                      {lec.video_status === 'PROCESSING' && (
                                        <span className="inline-flex items-center gap-1 font-bold text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 animate-pulse">
                                          <RefreshCw className="h-3 w-3 animate-spin" /> Transcoding ({lec.video_processing_progress || 10}%)
                                        </span>
                                      )}
                                    </>
                                  )}
                                  {lec.content_type === 'VIDEO' && lec.video_duration_seconds > 0 && (
                                    <>
                                      <span>&bull;</span>
                                      <span className="flex items-center gap-0.5">
                                        <Clock className="h-3 w-3" />
                                        {Math.round(lec.video_duration_seconds / 60)} mins
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {lec.content_type === 'VIDEO' && (
                                <Link
                                  to={`/instructor/courses/${course.id}/lectures/${lec.id}/studio`}
                                  className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs mr-1"
                                  title="Open Timeline Interaction Studio & AI Checkpoints"
                                >
                                  <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                                  <span>Interactive Studio</span>
                                </Link>
                              )}
                              <button
                                onClick={() => openEditLectureModal(lec)}
                                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                                title="Edit lecture"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteLecture(lec.id)}
                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                                title="Delete lecture"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ======================= TAB 2: COURSE DETAILS & PRICING ======================= */}
        {activeTab === 'details' && (
          <form onSubmit={handleSaveCourseInfo} className="space-y-8 max-w-4xl">
            {/* Card 1: Metadata */}
            <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-xs space-y-4">
              <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#993318]" /> Course Information
              </h3>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Course Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Subtitle / Tagline</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Difficulty Level</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                  >
                    <option value="ALL">All Levels</option>
                    <option value="BEGINNER">Beginner</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Language</label>
                  <input
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Full Course Description</label>
                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none"
                ></textarea>
              </div>
            </div>

            {/* Card 2: Pricing & PayU */}
            <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-xs space-y-4">
              <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#993318]" /> Pricing & Monetization
              </h3>

              <div className="flex items-center gap-2 mb-2">
                <input
                  type="checkbox"
                  id="isFreeEditor"
                  checked={isFree}
                  onChange={(e) => setIsFree(e.target.checked)}
                  className="h-4 w-4 text-[#993318] rounded"
                />
                <label htmlFor="isFreeEditor" className="text-xs font-bold text-slate-800">
                  Make this course 100% Free for all students
                </label>
              </div>

              {!isFree && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">List Price (₹)</label>
                    <input
                      type="number"
                      value={price}
                      onChange={(e) => setPrice(Number(e.target.value))}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">PayU Checkout Price (₹)</label>
                    <input
                      type="number"
                      value={discountedPrice}
                      onChange={(e) => setDiscountedPrice(Number(e.target.value))}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-emerald-700"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Cover Thumbnail URL</label>
                  <input
                    type="url"
                    value={thumbnailUrl}
                    onChange={(e) => setThumbnailUrl(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                  {thumbnailUrl && (
                    <img
                      src={thumbnailUrl}
                      alt="Thumbnail Preview"
                      className="mt-2 h-24 w-full object-cover rounded-xl border border-slate-200"
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">YouTube Preview / Trailer URL</label>
                  <input
                    type="text"
                    value={previewVideoUrl}
                    onChange={(e) => setPreviewVideoUrl(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Learning Outcomes (1 per line)</label>
                  <textarea
                    rows={4}
                    value={whatYouWillLearn}
                    onChange={(e) => setWhatYouWillLearn(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  ></textarea>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Requirements (1 per line)</label>
                  <textarea
                    rows={4}
                    value={requirements}
                    onChange={(e) => setRequirements(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  ></textarea>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3.5 bg-[#993318] hover:bg-[#822a13] text-white rounded-2xl text-xs font-bold shadow-xl shadow-[#993318]/25 transition-all flex items-center gap-2"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save All Course Changes</span>
            </button>
          </form>
        )}

        {/* ======================= TAB 3: QUIZZES & ASSESSMENTS ======================= */}
        {activeTab === 'quiz' && (
          <div className="space-y-6 max-w-4xl">
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Course Quizzes</h3>
                  <p className="text-xs text-slate-500">
                    Link quizzes to QUIZ lectures or create standalone certification assessments.
                  </p>
                </div>
                <span className="px-3 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold">
                  {course.quizzes?.length || 0} Quizzes
                </span>
              </div>

              {(course.quizzes || []).length === 0 ? (
                <p className="text-xs text-slate-500 italic py-4 text-center">
                  No quizzes created yet. Courses without quizzes automatically award certificates upon 100% lecture completion.
                </p>
              ) : (
                <div className="space-y-3">
                  {(course.quizzes || []).map((qz) => (
                    <div key={qz.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-4">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{qz.title}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Pass: {qz.passing_percentage}% &bull; Time: {qz.time_limit_minutes}m &bull; Max Attempts: {qz.max_attempts}
                          {qz.lecture_id ? ` • Linked to Lecture #${qz.lecture_id}` : ' • Course Final Quiz'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuiz(qz.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                        title="Delete quiz"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleCreateQuiz} className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-5">
              <h3 className="text-base font-black text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[#993318]" /> Create New Assessment Quiz
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Quiz Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Final Certification Exam"
                    value={quizTitle}
                    onChange={(e) => setQuizTitle(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Link to QUIZ Lecture (Optional)</label>
                  <select
                    value={quizLectureId}
                    onChange={(e) => setQuizLectureId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  >
                    <option value="">Standalone Course Quiz</option>
                    {course.sections.flatMap((s) =>
                      s.lectures
                        .filter((l) => l.content_type === 'QUIZ')
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {s.title} &rarr; {l.title}
                          </option>
                        ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Passing %</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={quizPassingPct}
                    onChange={(e) => setQuizPassingPct(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Time Limit (Mins)</label>
                  <input
                    type="number"
                    min={1}
                    value={quizTimeLimit}
                    onChange={(e) => setQuizTimeLimit(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Max Attempts</label>
                  <input
                    type="number"
                    min={1}
                    value={quizMaxAttempts}
                    onChange={(e) => setQuizMaxAttempts(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-500">Questions</span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuizQuestions((prev) => [
                        ...prev,
                        {
                          question_text: '',
                          explanation: '',
                          options: [
                            { option_text: '', is_correct: true },
                            { option_text: '', is_correct: false },
                            { option_text: '', is_correct: false },
                            { option_text: '', is_correct: false },
                          ],
                        },
                      ])
                    }
                    className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Question
                  </button>
                </div>

                {quizQuestions.map((q, qIdx) => (
                  <div key={qIdx} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">Question {qIdx + 1}</span>
                      {quizQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setQuizQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                          className="text-xs text-red-600 font-bold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Enter question prompt..."
                      value={q.question_text}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuizQuestions((prev) => prev.map((item, i) => (i === qIdx ? { ...item, question_text: val } : item)));
                      }}
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200">
                          <input
                            type="radio"
                            name={`q_${qIdx}_correct`}
                            checked={opt.is_correct}
                            onChange={() => {
                              setQuizQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx
                                    ? {
                                        ...item,
                                        options: item.options.map((o, oi) => ({ ...o, is_correct: oi === optIdx })),
                                      }
                                    : item
                                )
                              );
                            }}
                          />
                          <input
                            type="text"
                            required
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                            value={opt.option_text}
                            onChange={(e) => {
                              const val = e.target.value;
                              setQuizQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx
                                    ? {
                                        ...item,
                                        options: item.options.map((o, oi) => (oi === optIdx ? { ...o, option_text: val } : o)),
                                      }
                                    : item
                                )
                              );
                            }}
                            className="flex-1 text-xs focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                    <input
                      type="text"
                      placeholder="Explanation (optional)"
                      value={q.explanation}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuizQuestions((prev) => prev.map((item, i) => (i === qIdx ? { ...item, explanation: val } : item)));
                      }}
                      className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={creatingQuiz}
                className="px-6 py-3 bg-[#993318] hover:bg-[#822a13] text-white rounded-2xl text-xs font-bold shadow-lg flex items-center gap-2 disabled:opacity-60"
              >
                {creatingQuiz ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>Save Assessment Quiz</span>
              </button>
            </form>
          </div>
        )}

        {/* ======================= TAB 4: ENROLLED STUDENTS ======================= */}
        {activeTab === 'students' && (
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">Enrolled Students</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track individual student completion progress and verifiable certificate awards.
                </p>
              </div>
              <span className="px-3 py-1 bg-orange-50 text-[#993318] border border-orange-200 rounded-xl text-xs font-extrabold">
                {students.length} Total Enrolled
              </span>
            </div>

            {students.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                No students enrolled in this course yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100 uppercase text-[10px]">
                    <tr>
                      <th className="p-4">Student</th>
                      <th className="p-4">Account Type</th>
                      <th className="p-4">Watch Progress</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Enrolled Date</th>
                      <th className="p-4 text-right">Certificate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => (
                      <tr key={s.enrollment_id} className="hover:bg-slate-50/50">
                        <td className="p-4">
                          <p className="font-bold text-slate-900">{s.full_name}</p>
                          <p className="text-[11px] text-slate-400">{s.email}</p>
                        </td>
                        <td className="p-4">
                          {s.is_college_student ? (
                            <span className="inline-block text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              🎓 Campus Student ({s.college_enrollment_no || 'Enrolled'})
                            </span>
                          ) : (
                            <span className="inline-block text-[10px] font-extrabold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                              🌐 Direct Learner
                            </span>
                          )}
                        </td>
                        <td className="p-4 w-48">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-[#993318] h-full rounded-full transition-all"
                                style={{ width: `${s.progress_percentage}%` }}
                              ></div>
                            </div>
                            <span className="font-mono text-[11px] font-bold text-slate-700">{s.progress_percentage}%</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            s.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {s.status}
                          </span>
                        </td>
                        <td className="p-4 text-slate-500">
                          {new Date(s.enrolled_at).toLocaleDateString()}
                        </td>
                        <td className="p-4 text-right">
                          {s.has_certificate && s.certificate_hash ? (
                            <Link
                              to={`/verify/${s.certificate_hash}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 underline"
                            >
                              <Award className="h-3.5 w-3.5" />
                              <span>View Certificate</span>
                            </Link>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">In Progress</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>

      {/* ======================= LECTURE MODAL (ADD / EDIT) ======================= */}
      {lectureModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Video className="h-4 w-4 text-[#993318]" />
                <span>{editingLectureId ? 'Edit Lecture' : 'Add New Lecture'}</span>
              </h3>
              <button
                onClick={() => setLectureModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveLecture} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Lecture Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Building Neural Network Layers from Scratch"
                  value={lecTitle}
                  onChange={(e) => setLecTitle(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Content Type</label>
                  <select
                    value={lecType}
                    onChange={(e: any) => setLecType(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  >
                    <option value="VIDEO">Video Lecture</option>
                    <option value="ARTICLE">Article / Text Guide</option>
                    <option value="QUIZ">Quiz Assessment</option>
                    <option value="RESOURCE">Downloadable Resource</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 pt-6">
                  <input
                    type="checkbox"
                    id="lecIsPreview"
                    checked={lecIsPreview}
                    onChange={(e) => setLecIsPreview(e.target.checked)}
                    className="h-4 w-4 text-[#993318] rounded"
                  />
                  <label htmlFor="lecIsPreview" className="text-xs font-bold text-slate-700">
                    Allow Free Preview
                  </label>
                </div>
              </div>

              {lecType === 'VIDEO' ? (
                <>
                  {/* Video Source Selector Toggle */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">Video Hosting Source</label>
                    <div className="bg-slate-100 p-1 rounded-2xl flex items-center gap-1 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setLecVideoSource('LOCAL')}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          lecVideoSource === 'LOCAL'
                            ? 'bg-white text-indigo-900 shadow-xs border border-indigo-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <HardDrive className="h-3.5 w-3.5 text-indigo-600" />
                        <span>Campus Server (HLS Video)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLecVideoSource('YOUTUBE')}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          lecVideoSource === 'YOUTUBE'
                            ? 'bg-white text-red-900 shadow-xs border border-red-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Youtube className="h-3.5 w-3.5 text-red-600" />
                        <span>YouTube URL</span>
                      </button>
                    </div>
                  </div>

                  {lecVideoSource === 'LOCAL' ? (
                    <div className="space-y-3">
                      {/* Video File Upload Dropzone */}
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          Upload Video File (.mp4, .mkv, .mov, .webm)
                        </label>
                        <div className="border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/40 rounded-2xl p-4 text-center transition-colors">
                          <input
                            type="file"
                            id="videoFileInput"
                            accept="video/mp4,video/mkv,video/mov,video/webm,video/avi"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                setSelectedVideoFile(e.target.files[0]);
                              }
                            }}
                            className="hidden"
                          />
                          <label htmlFor="videoFileInput" className="cursor-pointer flex flex-col items-center justify-center gap-1.5">
                            <Upload className="h-6 w-6 text-indigo-600 animate-bounce" />
                            <span className="text-xs font-bold text-indigo-950">
                              {selectedVideoFile ? selectedVideoFile.name : 'Click to select video or drag and drop'}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {selectedVideoFile 
                                ? `${(selectedVideoFile.size / (1024 * 1024)).toFixed(1)} MB selected`
                                : 'Auto-transcoded into multi-bitrate HLS streams with thumbnail extraction'}
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Current Status if existing */}
                      {lecHlsUrl && !selectedVideoFile && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span className="text-xs font-bold text-emerald-900">Active HLS Stream Ready</span>
                          </div>
                          <span className="text-[10px] font-mono text-emerald-700 truncate max-w-xs">{lecHlsUrl}</span>
                        </div>
                      )}

                      {/* Upload Progress Bar if uploading */}
                      {isUploadingVideo && (
                        <div className="space-y-1.5 p-3 bg-indigo-50 border border-indigo-200 rounded-xl animate-in fade-in">
                          <div className="flex justify-between text-xs font-bold text-indigo-950">
                            <span>Uploading video to campus server...</span>
                            <span>{uploadProgress}%</span>
                          </div>
                          <div className="w-full h-2 bg-indigo-200 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-indigo-600 transition-all duration-300"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-indigo-700 block">
                            FFmpeg will auto-transcode into 720p/1080p HLS chunks upon upload completion.
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        YouTube Video URL or 11-char Video ID
                      </label>
                      <input
                        type="text"
                        required={lecVideoSource === 'YOUTUBE'}
                        placeholder="https://www.youtube.com/watch?v=... or unlisted link"
                        value={lecYoutube}
                        onChange={(e) => setLecYoutube(e.target.value)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Video Duration (Seconds)</label>
                    <input
                      type="number"
                      value={lecDuration}
                      onChange={(e) => setLecDuration(Number(e.target.value))}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Approx {Math.round(lecDuration / 60)} minutes (Used for progress tracking)
                    </span>
                  </div>
                </>
              ) : lecType === 'RESOURCE' ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Resource Download / Link URL</label>
                    <input
                      type="url"
                      required
                      placeholder="https://..."
                      value={lecResourceUrl}
                      onChange={(e) => setLecResourceUrl(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Description / Instructions (Optional)</label>
                    <textarea
                      rows={3}
                      value={lecArticle}
                      onChange={(e) => setLecArticle(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                    ></textarea>
                  </div>
                </div>
              ) : lecType === 'QUIZ' ? (
                <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900">
                  Save this lecture first, then link a Quiz to it under the <strong>Quizzes &amp; Assessments</strong> tab.
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Article Content (Markdown)</label>
                  <textarea
                    rows={6}
                    placeholder="Write lecture notes, code snippets, or reference links here..."
                    value={lecArticle}
                    onChange={(e) => setLecArticle(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                  ></textarea>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLectureModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#993318] text-white rounded-xl text-xs font-bold hover:bg-[#822a13] shadow-md shadow-[#993318]/20"
                >
                  {editingLectureId ? 'Save Lecture Changes' : 'Add Lecture'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
