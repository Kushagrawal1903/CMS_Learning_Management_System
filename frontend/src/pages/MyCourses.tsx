import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  BookOpen, 
  Play, 
  Award, 
  Clock, 
  CheckCircle2, 
  Sparkles, 
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { api } from '../api/client';
import { EnrolledCourseCard } from '../types';
import { useAuth } from '../context/AuthContext';

export const MyCourses: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<EnrolledCourseCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate('/login?redirect=/my-courses');
      return;
    }
    fetchMyCourses();
  }, [user?.id]);

  const fetchMyCourses = async () => {
    try {
      setLoading(true);
      const res = await api.get('/player/my-courses');
      setCourses(res.data);
    } catch (e) {
      console.error('Failed to load enrolled courses', e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 animate-pulse">
        <div className="h-8 bg-slate-200 rounded-xl w-64 mb-8"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-3xl h-64 border border-slate-200"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-10">
          <div>
            <span className="text-xs font-bold text-orange-600 uppercase tracking-wider block">
              Student Dashboard
            </span>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight">
              My Learning Programs
            </h1>
          </div>

          <Link
            to="/"
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all shadow"
          >
            Explore More Courses
          </Link>
        </div>

        {courses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {courses.map((course) => (
              <div
                key={course.enrollment_id}
                className="bg-white rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col overflow-hidden"
              >
                {/* Thumbnail */}
                <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
                  <img
                    src={course.thumbnail_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800'}
                    alt={course.title}
                    className="w-full h-full object-cover"
                  />
                  {course.progress_percentage === 100 && (
                    <div className="absolute top-3 right-3 bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-full shadow flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 line-clamp-2 mb-1">
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Instructor: {course.instructor_name}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2">
                    {/* Progress Bar */}
                    <div>
                      <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                        <span>Course Progress</span>
                        <span>{course.progress_percentage}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-500"
                          style={{ width: `${course.progress_percentage}%` }}
                        ></div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 pt-2">
                      <Link
                        to={`/learn/${course.slug}`}
                        className="flex-1 py-2.5 px-4 bg-[#993318] hover:bg-[#802912] text-white font-bold text-xs rounded-xl text-center shadow-md transition-all flex items-center justify-center gap-1.5"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Continue Learning</span>
                      </Link>

                      {course.certificate_hash && (
                        <Link
                          to={`/verify/${course.certificate_hash}`}
                          className="p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl transition-colors"
                          title="View Certificate"
                        >
                          <Award className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-16 text-center border border-slate-200 shadow-sm max-w-lg mx-auto space-y-4">
            <BookOpen className="h-14 w-14 text-orange-400 mx-auto" />
            <h3 className="text-xl font-bold text-slate-900">No Enrolled Courses Yet</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              You haven't enrolled in any courses yet. Browse our curated catalog of masterclasses and start building your future skills today!
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#993318] hover:bg-[#802912] text-white font-bold text-xs rounded-xl shadow-lg transition-all"
            >
              <Sparkles className="h-4 w-4" /> Explore Course Catalog
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
