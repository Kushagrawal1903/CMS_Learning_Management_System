import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  PlusCircle, 
  BookOpen, 
  Layers, 
  Video, 
  Users, 
  DollarSign, 
  Edit3, 
  Trash2, 
  Eye, 
  Sparkles, 
  Search, 
  CheckCircle2, 
  Loader2,
  ExternalLink,
  Plus
} from 'lucide-react';
import { api } from '../api/client';
import { InstructorCourse, InstructorStats, Category } from '../types';
import { useAuth } from '../context/AuthContext';

export const InstructorStudio: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [courses, setCourses] = useState<InstructorCourse[]>([]);
  const [stats, setStats] = useState<InstructorStats | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');

  // Quick Create Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [categoryId, setCategoryId] = useState<number>(1);
  const [level, setLevel] = useState('ALL');
  const [price, setPrice] = useState<number>(499);
  const [discountedPrice, setDiscountedPrice] = useState<number>(299);
  const [isFree, setIsFree] = useState(false);
  const [thumbnailUrl, setThumbnailUrl] = useState('');

  const fetchStudioData = async () => {
    try {
      setLoading(true);
      const [coursesRes, statsRes, catRes] = await Promise.all([
        api.get('/instructor/courses'),
        api.get('/instructor/stats'),
        api.get('/courses/categories')
      ]);
      setCourses(coursesRes.data);
      setStats(statsRes.data);
      setCategories(catRes.data);
      if (catRes.data.length > 0) {
        setCategoryId(catRes.data[0].id);
      }
    } catch (e) {
      console.error('Failed to load instructor studio data', e);
    } finally {
      setLoading(false);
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
    fetchStudioData();
  }, [user?.id]);

  const handleCreateNewCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    try {
      setCreating(true);
      const res = await api.post('/instructor/courses', {
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        category_id: categoryId,
        level,
        price: isFree ? 0 : price,
        discounted_price: isFree ? 0 : discountedPrice,
        is_free: isFree,
        thumbnail_url: thumbnailUrl.trim() || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800',
        what_you_will_learn: ['Understand foundational architectures', 'Build real-world hands-on projects', 'Earn an accredited digital certificate']
      });

      // Reset form fields
      setTitle('');
      setSubtitle('');
      setThumbnailUrl('');
      setIsFree(false);
      setPrice(499);
      setDiscountedPrice(299);
      
      setIsCreateModalOpen(false);
      
      // Refresh dashboard to display the new course card
      await fetchStudioData();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to create course');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCourse = async (courseId: number, title: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${title}"? This cannot be undone.`)) {
      return;
    }
    try {
      await api.delete(`/instructor/courses/${courseId}`);
      fetchStudioData();
    } catch (e: any) {
      alert(e.response?.data?.detail || 'Failed to delete course');
    }
  };

  const filteredCourses = courses.filter((c) => {
    const matchesSearch = c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.category_name && c.category_name.toLowerCase().includes(searchQuery.toLowerCase()));
    if (!matchesSearch) return false;
    if (filterStatus === 'PUBLISHED') return c.is_published;
    if (filterStatus === 'DRAFT') return !c.is_published;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        
        {/* Studio Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#993318] uppercase tracking-wider">
                Faculty & Creator Studio
              </span>
              <span className="text-slate-300">&bull;</span>
              <span className="text-xs font-semibold text-slate-500">
                Institutional Course Management
              </span>
            </div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight mt-0.5">
              Creator Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Manage your published courses, build interactive video curriculums, and track student completion.
            </p>
          </div>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-5 py-3 bg-[#993318] hover:bg-[#822a13] text-white rounded-2xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#993318]/25 transition-all self-start md:self-auto hover:scale-[1.02] active:scale-95"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Course</span>
          </button>
        </div>

        {/* Metric Cards */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-orange-50 text-[#993318] flex items-center justify-center shrink-0">
                <BookOpen className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-black text-slate-900">{stats.total_courses}</p>
                <p className="text-xs font-medium text-slate-500">Total Courses</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-black text-slate-900">{stats.total_students}</p>
                <p className="text-xs font-medium text-slate-500">Active Students</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Video className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-black text-slate-900">{stats.total_lectures}</p>
                <p className="text-xs font-medium text-slate-500">Lectures Published</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <DollarSign className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-black text-slate-900">₹{Math.round(stats.total_revenue).toLocaleString()}</p>
                <p className="text-xs font-medium text-slate-500">Platform Revenue</p>
              </div>
            </div>
          </div>
        )}

        {/* Courses Table / Cards Container */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-6">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search your courses by title or category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl self-start sm:self-auto">
              <button
                onClick={() => setFilterStatus('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filterStatus === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                All ({courses.length})
              </button>
              <button
                onClick={() => setFilterStatus('PUBLISHED')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filterStatus === 'PUBLISHED' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Published
              </button>
              <button
                onClick={() => setFilterStatus('DRAFT')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filterStatus === 'DRAFT' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Drafts
              </button>
            </div>
          </div>

          {/* Courses List */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#993318]" />
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <BookOpen className="h-10 w-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">No courses found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {courses.length === 0 
                  ? "You haven't uploaded any courses yet. Click '+ Create New Course' to publish your first course!"
                  : "No courses match your search or filter criteria."}
              </p>
              {courses.length === 0 && (
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-4 py-2 bg-[#993318] text-white rounded-xl text-xs font-bold"
                >
                  Create Course Now
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredCourses.map((c) => (
                <div
                  key={c.id}
                  className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col hover:border-orange-300 transition-all group"
                >
                  {/* Thumbnail & Status Badge */}
                  <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
                    <img
                      src={c.thumbnail_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800'}
                      alt={c.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-3 left-3">
                      <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full backdrop-blur-md shadow-xs ${
                        c.is_published 
                          ? 'bg-emerald-500/90 text-white' 
                          : 'bg-slate-900/80 text-slate-300'
                      }`}>
                        {c.is_published ? '● Live' : '○ Draft'}
                      </span>
                    </div>
                    <div className="absolute top-3 right-3">
                      <span className="text-[10px] font-bold px-2 py-1 bg-black/70 backdrop-blur-md text-white rounded-full">
                        {c.category_name || 'General'}
                      </span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 line-clamp-2 leading-snug group-hover:text-[#993318] transition-colors">
                        {c.title}
                      </h3>
                      {c.subtitle && (
                        <p className="text-xs text-slate-500 line-clamp-1 mt-1">
                          {c.subtitle}
                        </p>
                      )}
                    </div>

                    {/* Meta stats */}
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="bg-slate-50 p-2 rounded-xl">
                        <p className="font-extrabold text-slate-900">{c.total_students}</p>
                        <p className="text-[10px] text-slate-500 font-medium">Students</p>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-xl">
                        <p className="font-extrabold text-slate-900">{c.total_lectures}</p>
                        <p className="text-[10px] text-slate-500 font-medium">Lectures</p>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-xl">
                        <p className="font-extrabold text-[#993318]">{c.is_free ? 'FREE' : `₹${c.discounted_price}`}</p>
                        <p className="text-[10px] text-slate-500 font-medium">Price</p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="pt-2 flex items-center justify-between gap-2">
                      <Link
                        to={`/instructor/courses/${c.id}/edit`}
                        className="flex-1 py-2.5 px-3 bg-[#993318] hover:bg-[#822a13] text-white rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5 shadow-md shadow-[#993318]/15 transition-colors"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Manage Curriculum</span>
                      </Link>

                      <Link
                        to={`/learn/${c.slug}`}
                        target="_blank"
                        className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                        title="Student View"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>

                      <button
                        onClick={() => handleDeleteCourse(c.id, c.title)}
                        className="p-2.5 bg-slate-100 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-xl transition-colors"
                        title="Delete Course"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Quick Create Course Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Create New Course</h3>
                <p className="text-xs text-slate-500">Set basic info. You can upload lectures and curriculum next.</p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNewCourse} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Course Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Advanced System Design & Microservices"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Subtitle / Headline</label>
                <input
                  type="text"
                  placeholder="Brief one-line summary of what students will achieve"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Level</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  >
                    <option value="ALL">All Levels</option>
                    <option value="BEGINNER">Beginner</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="modalIsFree"
                  checked={isFree}
                  onChange={(e) => setIsFree(e.target.checked)}
                  className="h-4 w-4 text-[#993318] rounded"
                />
                <label htmlFor="modalIsFree" className="text-xs font-bold text-slate-700">
                  Make course Free for all students
                </label>
              </div>

              {!isFree && (
                <div className="grid grid-cols-2 gap-3">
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
                    <label className="text-xs font-bold text-slate-700 block mb-1">Offer Price (₹)</label>
                    <input
                      type="number"
                      value={discountedPrice}
                      onChange={(e) => setDiscountedPrice(Number(e.target.value))}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-emerald-700"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Thumbnail Cover URL</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={thumbnailUrl}
                  onChange={(e) => setThumbnailUrl(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2.5 bg-[#993318] text-white rounded-xl text-xs font-bold hover:bg-[#822a13] shadow-md shadow-[#993318]/20 flex items-center gap-1.5"
                >
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  <span>Create Course</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
