import React from 'react';
import { Link } from 'react-router-dom';
import { Star, BookOpen, Award, Sparkles, ArrowRight, CheckCircle2 } from 'lucide-react';
import { CourseCard as CourseCardType } from '../types';

interface Props {
  course: CourseCardType;
}

export const CourseCard: React.FC<Props> = ({ course }) => {
  const discountPercent = course.price > 0 && course.discounted_price > 0 && course.discounted_price < course.price
    ? Math.round(((course.price - course.discounted_price) / course.price) * 100)
    : 0;

  return (
    <Link
      to={`/course/${course.slug}`}
      className="group bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-2xl hover:shadow-orange-950/10 hover:border-orange-300 hover:-translate-y-1.5 transition-all duration-300 flex flex-col overflow-hidden"
    >
      {/* Thumbnail Banner */}
      <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
        <img
          src={course.thumbnail_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800'}
          alt={course.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-60 group-hover:opacity-80 transition-opacity"></div>

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span className="bg-slate-900/80 backdrop-blur-md text-slate-200 text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider border border-white/10 shadow-sm">
            {course.level}
          </span>
          {course.is_free ? (
            <span className="bg-emerald-500/90 backdrop-blur-md text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm flex items-center gap-1">
              <Sparkles className="h-3 w-3" /> FREE
            </span>
          ) : discountPercent > 0 ? (
            <span className="bg-orange-600/90 backdrop-blur-md text-white text-[10px] font-black px-2 py-1 rounded-full uppercase tracking-wider shadow-sm">
              {discountPercent}% OFF
            </span>
          ) : null}
        </div>

        {course.has_certificate && (
          <div className="absolute bottom-3 right-3 bg-slate-950/80 backdrop-blur-md text-amber-300 text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border border-amber-500/30 shadow-md">
            <Award className="h-3 w-3 text-amber-400" /> Accredited Cert
          </div>
        )}
      </div>

      {/* Content Body */}
      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] font-extrabold text-[#993318] bg-orange-50 border border-orange-200/60 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              {course.category_name || 'Technology & Skills'}
            </span>
            <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
              <BookOpen className="h-3 w-3 text-slate-400" />
              <span>{course.total_lectures || 10} lectures</span>
            </div>
          </div>

          <h3 className="font-extrabold text-slate-900 text-base leading-snug group-hover:text-[#993318] transition-colors line-clamp-2">
            {course.title}
          </h3>

          {course.subtitle && (
            <p className="text-xs text-slate-500 line-clamp-2 mt-1.5 leading-relaxed">
              {course.subtitle}
            </p>
          )}
        </div>

        <div>
          {/* Instructor Row */}
          <div className="flex items-center gap-2 mb-3 pb-3 border-b border-slate-100">
            <div className="h-6 w-6 rounded-full bg-slate-100 border border-slate-200 text-[#993318] flex items-center justify-center text-[10px] font-bold">
              {course.instructor?.full_name?.charAt(0) || 'F'}
            </div>
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-xs font-semibold text-slate-700 truncate">
                {course.instructor?.full_name || 'Campus Faculty'}
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-blue-500 shrink-0" />
            </div>
          </div>

          {/* Rating & Pricing Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 text-xs font-black text-amber-600 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-lg">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span>{(course.rating_avg || 4.8).toFixed(1)}</span>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">({course.rating_count || 120})</span>
            </div>

            {/* Price */}
            <div>
              {course.is_free ? (
                <span className="text-base font-black text-emerald-600">FREE</span>
              ) : (
                <div className="flex items-baseline gap-1.5 text-right">
                  <span className="text-base font-black text-slate-900">
                    ₹{course.discounted_price || course.price}
                  </span>
                  {course.discounted_price > 0 && course.discounted_price < course.price && (
                    <span className="text-xs text-slate-400 line-through">
                      ₹{course.price}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action Strip */}
          <div className="pt-3 mt-1 flex items-center justify-between text-xs font-bold text-[#993318]">
            <span className="group-hover:underline">Explore Syllabus</span>
            <div className="h-7 w-7 rounded-xl bg-orange-50 group-hover:bg-[#993318] group-hover:text-white text-[#993318] flex items-center justify-center transition-all duration-200">
              <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

        </div>
      </div>
    </Link>
  );
};
