import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  Star, 
  Clock, 
  BookOpen, 
  Award, 
  CheckCircle2, 
  PlayCircle, 
  FileText, 
  HelpCircle, 
  ShieldCheck, 
  Users, 
  ChevronDown, 
  ChevronUp, 
  Lock, 
  Share2,
  Sparkles,
  ArrowRight,
  GraduationCap
} from 'lucide-react';
import { api } from '../api/client';
import { CourseDetail } from '../types';
import { useAuth } from '../context/AuthContext';

export const CourseDetails: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openSections, setOpenSections] = useState<Record<number, boolean>>({});
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    fetchCourse();
  }, [slug]);

  const fetchCourse = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(`/courses/${slug}`);
      setCourse(res.data);
      // Open first 2 sections by default
      const initialOpen: Record<number, boolean> = {};
      if (res.data.sections) {
        res.data.sections.forEach((s: any, idx: number) => {
          if (idx < 2) initialOpen[s.id] = true;
        });
      }
      setOpenSections(initialOpen);
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to load course details');
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (sectionId: number) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const handleEnrollOrBuy = () => {
    if (!user) {
      navigate(`/login?redirect=/course/${slug}`);
      return;
    }

    if (course?.is_enrolled) {
      navigate(`/learn/${course.slug}`);
      return;
    }

    // If course is free
    if (course?.is_free) {
      api.post('/payments/free-enroll', { course_id: course.id })
        .then(() => navigate(`/learn/${course.slug}`))
        .catch((err) => alert(err.response?.data?.detail || 'Failed to enroll'));
      return;
    }

    // Go to PayU Checkout
    navigate(`/checkout/${course?.id}`);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center animate-pulse">
        <div className="h-8 bg-slate-200 rounded-xl w-1/2 mx-auto mb-4"></div>
        <div className="h-4 bg-slate-200 rounded-xl w-1/3 mx-auto mb-12"></div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 h-96 bg-slate-200 rounded-3xl"></div>
          <div className="h-96 bg-slate-200 rounded-3xl"></div>
        </div>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center">
        <BookOpen className="h-16 w-16 text-slate-300 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Course Not Found</h2>
        <p className="text-sm text-slate-500 mb-6">{error || 'The requested course does not exist.'}</p>
        <Link to="/" className="px-5 py-2.5 bg-[#993318] text-white font-bold text-xs rounded-xl">
          Browse Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Dark Header */}
      <section className="bg-slate-900 text-white pt-10 pb-16 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            <div className="lg:col-span-8 space-y-4">
              {/* Breadcrumb */}
              <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
                <Link to="/" className="hover:underline">Courses</Link>
                <span>&bull;</span>
                <span>{course.category_name}</span>
                <span>&bull;</span>
                <span className="text-slate-400">{course.level} Level</span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight">
                {course.title}
              </h1>

              <p className="text-base text-slate-300 font-normal leading-relaxed">
                {course.subtitle}
              </p>

              {/* Rating & Instructor */}
              <div className="flex flex-wrap items-center gap-4 text-xs pt-2">
                <div className="flex items-center gap-1 text-amber-400 font-bold bg-amber-400/10 px-2.5 py-1 rounded-lg border border-amber-400/20">
                  <span>{course.rating_avg.toFixed(1)}</span>
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  <span className="text-slate-400 font-normal">({course.rating_count} reviews)</span>
                </div>

                <div className="text-slate-300">
                  Created by <strong className="text-white">{course.instructor?.full_name || 'Campus Faculty'}</strong>
                </div>

                <div className="text-slate-400">&bull;</div>

                <div className="text-slate-300 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{course.total_duration_minutes} mins total duration</span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Main Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          
          {/* Left Column (What you'll learn, Curriculum, Description, Reviews) */}
          <div className="lg:col-span-8 space-y-10">
            
            {/* What you'll learn box */}
            {course.what_you_will_learn && course.what_you_will_learn.length > 0 && (
              <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm">
                <h3 className="text-xl font-bold text-slate-900 mb-5 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-orange-500" />
                  What you will master in this course
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {course.what_you_will_learn.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Course Curriculum Accordion */}
            <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Course Syllabus & Curriculum</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {course.sections.length} sections &bull; {course.total_lectures} lectures &bull; Interactive quizzes
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {course.sections.map((sec, secIdx) => {
                  const isOpen = !!openSections[sec.id];
                  return (
                    <div key={sec.id} className="border border-slate-200 rounded-2xl overflow-hidden">
                      <button
                        onClick={() => toggleSection(sec.id)}
                        className="w-full p-4 bg-slate-50/80 hover:bg-slate-100 flex items-center justify-between text-left transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          {isOpen ? <ChevronUp className="h-4 w-4 text-slate-600" /> : <ChevronDown className="h-4 w-4 text-slate-600" />}
                          <span className="font-bold text-sm text-slate-800">{sec.title}</span>
                        </div>
                        <span className="text-xs text-slate-500">{sec.lectures.length} lectures</span>
                      </button>

                      {isOpen && (
                        <div className="p-3 bg-white divide-y divide-slate-100">
                          {sec.lectures.map((lec) => (
                            <div key={lec.id} className="py-2.5 px-3 flex items-center justify-between hover:bg-slate-50 rounded-xl transition-colors">
                              <div className="flex items-center gap-3">
                                {lec.content_type === 'VIDEO' ? (
                                  <PlayCircle className="h-4 w-4 text-orange-600 shrink-0" />
                                ) : lec.content_type === 'QUIZ' ? (
                                  <HelpCircle className="h-4 w-4 text-purple-600 shrink-0" />
                                ) : (
                                  <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                                )}
                                <span className="text-xs font-semibold text-slate-700">{lec.title}</span>
                              </div>

                              <div className="flex items-center gap-3">
                                {lec.is_previewable && (
                                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                    Free Preview
                                  </span>
                                )}
                                {lec.video_duration_seconds > 0 && (
                                  <span className="text-[11px] text-slate-400 font-medium">
                                    {Math.round(lec.video_duration_seconds / 60)} min
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Course Description */}
            <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900 mb-4">Course Overview</h3>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {course.description}
              </p>
            </div>

            {/* Student Reviews */}
            <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                Student Feedback ({course.reviews.length} reviews)
              </h3>

              <div className="space-y-4">
                {course.reviews.length > 0 ? (
                  course.reviews.map((rev) => (
                    <div key={rev.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-xs text-slate-900">{rev.user?.full_name || 'Verified Scholar'}</span>
                        <div className="flex items-center text-amber-400">
                          {[...Array(rev.rating)].map((_, i) => (
                            <Star key={i} className="h-3 w-3 fill-amber-400" />
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600">{rev.review_text}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500 italic">No reviews submitted yet for this course.</p>
                )}
              </div>
            </div>

          </div>

          {/* Right Floating Purchase Box */}
          <div className="lg:col-span-4 lg:-mt-32 relative z-30">
            <div className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 sticky top-24">
              {/* Thumbnail / Trailer */}
              <div
                onClick={() => {
                  if (course.preview_video_url) {
                    setPreviewVideoUrl(course.preview_video_url);
                  } else {
                    handleEnrollOrBuy();
                  }
                }}
                className="relative aspect-video rounded-2xl overflow-hidden mb-6 bg-black shadow-md group cursor-pointer"
              >
                <img
                  src={course.thumbnail_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800'}
                  alt={course.title}
                  className="w-full h-full object-cover group-hover:opacity-80 transition-opacity"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="p-3 bg-white/90 backdrop-blur-md rounded-full shadow-lg text-[#993318] group-hover:scale-110 transition-transform">
                    <PlayCircle className="h-8 w-8" />
                  </div>
                </div>
              </div>

              {/* Pricing Box */}
              <div className="mb-6">
                {course.is_free ? (
                  <div className="text-3xl font-black text-emerald-600">FREE</div>
                ) : (
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-black text-slate-900">
                      ₹{course.discounted_price > 0 ? course.discounted_price : course.price}
                    </span>
                    {course.discounted_price > 0 && course.discounted_price < course.price && (
                      <>
                        <span className="text-base text-slate-400 line-through">
                          ₹{course.price}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          {Math.round(((course.price - course.discounted_price) / course.price) * 100)}% OFF
                        </span>
                      </>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-slate-500 mt-1">One-time payment &bull; Full lifetime access</p>
              </div>

              {/* Action Button */}
              <button
                onClick={handleEnrollOrBuy}
                className="w-full py-4 px-6 rounded-2xl font-bold text-sm text-white bg-[#993318] hover:bg-[#802912] active:bg-[#681f0b] shadow-xl shadow-[#993318]/25 transition-all flex items-center justify-center gap-2 mb-4 hover:scale-[1.02]"
              >
                {course.is_enrolled ? (
                  <>
                    <span>Go to Learning Player</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                ) : course.is_free ? (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Enroll for Free</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Buy Now with PayU</span>
                  </>
                )}
              </button>

              {/* Course Inclusions List */}
              <div className="space-y-3 pt-4 border-t border-slate-100 text-xs text-slate-600">
                <div className="flex items-center gap-2 font-medium">
                  <PlayCircle className="h-4 w-4 text-[#993318]" />
                  <span>{course.total_duration_minutes} minutes on-demand YouTube video</span>
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <BookOpen className="h-4 w-4 text-[#993318]" />
                  <span>{course.total_lectures} downloadable articles & resources</span>
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <HelpCircle className="h-4 w-4 text-[#993318]" />
                  <span>Module quizzes & final certification assessment</span>
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <Award className="h-4 w-4 text-[#993318]" />
                  <span>Accredited certificate with dynamic QR code verification</span>
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>

      {/* Preview Video Modal */}
      {previewVideoUrl && (
        <div
          onClick={() => setPreviewVideoUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden max-w-3xl w-full shadow-2xl"
          >
            <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between text-white">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
                Course Preview: {course.title}
              </span>
              <button
                onClick={() => setPreviewVideoUrl(null)}
                className="text-slate-400 hover:text-white text-sm font-bold"
              >
                ✕
              </button>
            </div>
            <div className="aspect-video bg-black">
              {(() => {
                const match = previewVideoUrl.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
                const ytId = match ? match[1] : (/^[a-zA-Z0-9_-]{11}$/.test(previewVideoUrl.trim()) ? previewVideoUrl.trim() : null);
                if (ytId) {
                  return (
                    <iframe
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1`}
                      title="Course Preview"
                      className="w-full h-full border-0"
                      allow="autoplay; encrypted-media"
                      allowFullScreen
                    />
                  );
                }
                return <video src={previewVideoUrl} controls autoPlay className="w-full h-full" />;
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
