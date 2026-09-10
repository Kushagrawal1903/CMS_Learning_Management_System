import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  Sparkles, 
  Search, 
  BookOpen, 
  Award, 
  ShieldCheck, 
  Users, 
  GraduationCap, 
  CheckCircle2, 
  ExternalLink,
  ArrowRight,
  TrendingUp,
  BrainCircuit,
  Code2,
  Cloud,
  Layers,
  Star,
  Play,
  Clock,
  Check,
  BarChart3,
  X
} from 'lucide-react';
import { api } from '../api/client';
import { CourseCard as CourseCardType, Category } from '../types';
import { CourseCard } from '../components/CourseCard';
import { useAuth } from '../context/AuthContext';

export const Home: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [courses, setCourses] = useState<CourseCardType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>(searchParams.get('category') || '');
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get('q') || '');
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    fetchCourses();
  }, [selectedCategory, searchQuery, selectedLevel]);

  const fetchInitialData = async () => {
    try {
      const catRes = await api.get('/courses/categories');
      setCategories(catRes.data);
    } catch (e) {
      console.error('Failed to load categories', e);
    }
  };

  const fetchCourses = async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (selectedCategory) params.category_slug = selectedCategory;
      if (searchQuery) params.search = searchQuery;
      if (selectedLevel !== 'ALL') params.level = selectedLevel;

      const res = await api.get('/courses', { params });
      setCourses(res.data);
    } catch (e) {
      console.error('Failed to load courses', e);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryClick = (slug: string, scroll: boolean = false) => {
    const nextSlug = selectedCategory === slug ? '' : slug;
    setSelectedCategory(nextSlug);
    if (nextSlug) {
      setSearchParams({ category: nextSlug });
    } else {
      setSearchParams({});
    }
    if (scroll) {
      setTimeout(() => {
        document.getElementById('all-courses')?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    }
  };

  const getErpUrl = () => {
    if (typeof window !== 'undefined') {
      return `http://${window.location.hostname}:3000`;
    }
    return 'http://localhost:3000';
  };

  // Mock featured fallback courses if list is short
  const defaultFeatured = [
    {
      id: 101,
      title: 'Full-Stack Web Development',
      slug: 'full-stack-web-development',
      level: 'Beginner',
      hours: '12h',
      rating: 4.8,
      thumbnail_url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=600',
      is_free: false,
      price: 499
    },
    {
      id: 102,
      title: 'Python for Data Science',
      slug: 'python-for-data-science',
      level: 'Beginner',
      hours: '10h',
      rating: 4.7,
      thumbnail_url: 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=600',
      is_free: false,
      price: 399
    },
    {
      id: 103,
      title: 'Machine Learning Basics',
      slug: 'machine-learning-basics',
      level: 'Intermediate',
      hours: '14h',
      rating: 4.6,
      thumbnail_url: 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=600',
      is_free: false,
      price: 599
    },
    {
      id: 104,
      title: 'Cloud & DevOps',
      slug: 'cloud-and-devops',
      level: 'Intermediate',
      hours: '16h',
      rating: 4.8,
      thumbnail_url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=600',
      is_free: true,
      price: 0
    }
  ];

  const featuredCoursesToDisplay = courses.length >= 4 
    ? courses.slice(0, 4).map((c, i) => ({
        id: c.id,
        title: c.title,
        slug: c.slug,
        level: c.level === 'ALL' ? 'Beginner' : c.level.charAt(0) + c.level.slice(1).toLowerCase(),
        hours: `${(c.total_lectures || 8) * 1.5}h`,
        rating: c.rating_avg || 4.8,
        thumbnail_url: c.thumbnail_url || defaultFeatured[i % defaultFeatured.length].thumbnail_url,
        is_free: c.is_free,
        price: c.discounted_price || c.price
      }))
    : defaultFeatured;

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col justify-between">
      <div>
        
        {/* ========================================================================= */}
        {/* HERO SECTION WITH CLEAN WARM BACKGROUND & STUDENT VISUAL */}
        {/* ========================================================================= */}
        <section className="relative overflow-hidden bg-[#FAF7F2] border-b border-orange-100/70 pt-10 pb-10 sm:pt-14 sm:pb-12">
          
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              
              {/* Left Column: Headlines & Call-to-actions */}
              <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
                
                {/* Main Headline */}
                <div className="space-y-1 pt-2">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-[#0B132B] tracking-tight leading-tight">
                    Build Skills
                  </h1>
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-[#C84B26] tracking-tight leading-tight">
                    For What's Next
                  </h1>
                </div>

                {/* Subheading */}
                <p className="text-base sm:text-lg text-slate-600 max-w-lg mx-auto lg:mx-0 font-normal leading-relaxed">
                  Industry-relevant courses. Real-world skills. Recognized certifications.
                </p>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
                  <a
                    href="#featured-courses"
                    className="px-6 py-3.5 bg-[#C84B26] hover:bg-[#b03d1b] text-white rounded-xl text-sm font-bold shadow-md shadow-[#C84B26]/20 flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-95"
                  >
                    <span>Explore Courses</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>

                  <button
                    onClick={() => setIsVideoModalOpen(true)}
                    className="px-5 py-3.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300/80 rounded-xl text-sm font-bold shadow-xs flex items-center gap-2 transition-colors active:scale-95"
                  >
                    <div className="h-5 w-5 rounded-full bg-slate-900 text-white flex items-center justify-center">
                      <Play className="h-2.5 w-2.5 fill-white ml-0.5" />
                    </div>
                    <span>Watch Video</span>
                  </button>
                </div>

                {/* College Student Pass Hero Feature Banner */}
                <div className="pt-6 border-t border-slate-200/80">
                  <div className="bg-gradient-to-r from-[#FFF5F0] via-[#FAF1E8] to-[#FFF8F5] border border-orange-200/90 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-[#C84B26] text-white flex items-center justify-center shrink-0 shadow-xs">
                        <GraduationCap className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900">College Student Pass</span>
                          <span className="bg-[#FFD54F] text-amber-950 font-black text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                            100% Free
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                          Enrolled university students unlock all masterclasses, coding labs & certificates via ERP SSO.
                        </p>
                      </div>
                    </div>

                    <a
                      href={getErpUrl()}
                      className="px-4 py-2 bg-[#C84B26] hover:bg-[#b03d1b] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs shrink-0 transition-all hover:scale-105 active:scale-95"
                    >
                      <span>Login</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

              </div>

              {/* Right Column: Exact Graphic Illustration from User */}
              <div className="lg:col-span-5 relative flex items-center justify-center pt-4 lg:pt-0">
                <div className="relative w-full max-w-md lg:max-w-lg flex items-center justify-center">
                  
                  {/* The Exact User Artwork Graphic */}
                  <img
                    src="/hero-student.png"
                    alt="Build Skills For What's Next - CampusActive"
                    className="w-full h-auto max-h-[460px] object-contain drop-shadow-md select-none relative z-10"
                  />

                  {/* Floating Glass Pill: Learn Grow Get Certified */}
                  <div className="absolute left-0 sm:left-4 bottom-8 sm:bottom-12 z-20 bg-white/95 backdrop-blur-md rounded-2xl p-3 shadow-xl border border-slate-100/90 flex items-center gap-3 animate-bounce [animation-duration:4s]">
                    <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                      <BarChart3 className="h-5 w-5" />
                    </div>
                    <div className="text-left leading-tight">
                      <p className="text-xs font-black text-slate-900">Learn</p>
                      <p className="text-[10px] font-bold text-slate-500">Grow &bull; Get Certified</p>
                    </div>
                  </div>

                </div>
              </div>

            </div>

            {/* Popular Categories Tabs in the lower part of Hero */}
            <div className="mt-10 pt-6 border-t border-orange-200/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#C84B26] bg-[#FFEFEA] px-2.5 py-0.5 rounded-full border border-orange-200/80">
                    Trending
                  </span>
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">
                    Popular Categories
                  </h3>
                </div>
                <a
                  href="#all-courses"
                  className="text-xs font-bold text-[#C84B26] hover:text-[#993318] flex items-center gap-1 transition-colors self-start sm:self-auto"
                >
                  <span>View All Categories</span>
                  <ArrowRight className="h-3 w-3" />
                </a>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {/* Category 1: AI */}
                <div 
                  onClick={() => handleCategoryClick('ai-machine-learning', true)}
                  className={`border rounded-2xl p-3.5 flex items-center gap-3 transition-all cursor-pointer group ${
                    selectedCategory === 'ai-machine-learning'
                      ? 'bg-white border-purple-500 shadow-md ring-2 ring-purple-400/20'
                      : 'bg-white/90 hover:bg-white border-purple-100/90 hover:border-purple-300 hover:shadow-md hover:-translate-y-0.5'
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <BrainCircuit className="h-5 w-5" />
                  </div>
                  <div className="overflow-hidden">
                    <h4 className="text-xs font-black text-slate-900 group-hover:text-purple-700 transition-colors truncate">
                      Artificial Intelligence
                    </h4>
                    <p className="text-[10px] text-slate-500 font-medium truncate">AI, ML & Data</p>
                  </div>
                </div>

                {/* Category 2: Full-Stack */}
                <div 
                  onClick={() => handleCategoryClick('web-development', true)}
                  className={`border rounded-2xl p-3.5 flex items-center gap-3 transition-all cursor-pointer group ${
                    selectedCategory === 'web-development'
                      ? 'bg-white border-orange-500 shadow-md ring-2 ring-orange-400/20'
                      : 'bg-white/90 hover:bg-white border-orange-100/90 hover:border-orange-300 hover:shadow-md hover:-translate-y-0.5'
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-orange-100 text-[#C84B26] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Code2 className="h-5 w-5" />
                  </div>
                  <div className="overflow-hidden">
                    <h4 className="text-xs font-black text-slate-900 group-hover:text-[#C84B26] transition-colors truncate">
                      Full-Stack Dev
                    </h4>
                    <p className="text-[10px] text-slate-500 font-medium truncate">React, Node, Web</p>
                  </div>
                </div>

                {/* Category 3: Cloud & DevOps */}
                <div 
                  onClick={() => handleCategoryClick('cloud-devops', true)}
                  className={`border rounded-2xl p-3.5 flex items-center gap-3 transition-all cursor-pointer group ${
                    selectedCategory === 'cloud-devops'
                      ? 'bg-white border-blue-500 shadow-md ring-2 ring-blue-400/20'
                      : 'bg-white/90 hover:bg-white border-blue-100/90 hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5'
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Cloud className="h-5 w-5" />
                  </div>
                  <div className="overflow-hidden">
                    <h4 className="text-xs font-black text-slate-900 group-hover:text-blue-700 transition-colors truncate">
                      Cloud & DevOps
                    </h4>
                    <p className="text-[10px] text-slate-500 font-medium truncate">AWS, Docker & CI/CD</p>
                  </div>
                </div>

                {/* Category 4: Cybersecurity */}
                <div 
                  onClick={() => handleCategoryClick('cybersecurity', true)}
                  className={`border rounded-2xl p-3.5 flex items-center gap-3 transition-all cursor-pointer group ${
                    selectedCategory === 'cybersecurity'
                      ? 'bg-white border-emerald-500 shadow-md ring-2 ring-emerald-400/20'
                      : 'bg-white/90 hover:bg-white border-emerald-100/90 hover:border-emerald-300 hover:shadow-md hover:-translate-y-0.5'
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div className="overflow-hidden">
                    <h4 className="text-xs font-black text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                      Cybersecurity
                    </h4>
                    <p className="text-[10px] text-slate-500 font-medium truncate">SecOps & Defense</p>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </section>


        {/* ========================================================================= */}
        {/* FEATURED COURSES SECTION (FULL WIDTH) */}
        {/* ========================================================================= */}
        <section id="featured-courses" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white/70 p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-xs space-y-6">
            
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  Featured Courses
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Learn in-demand skills from industry experts
                </p>
              </div>
              <a
                href="#all-courses"
                className="text-xs font-bold text-[#C84B26] hover:text-[#993318] flex items-center gap-1 transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            {/* 4 Cards Full Width Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredCoursesToDisplay.map((c) => (
                <Link
                  key={c.id}
                  to={`/course/${c.slug}`}
                  className="group bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-lg hover:border-orange-300 hover:-translate-y-1 transition-all flex flex-col overflow-hidden"
                >
                  {/* Thumbnail with Play Icon & Level Tag */}
                  <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
                    <img
                      src={c.thumbnail_url}
                      alt={c.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                      <div className="h-8 w-8 rounded-full bg-white/90 group-hover:bg-white text-slate-900 flex items-center justify-center shadow-md">
                        <Play className="h-3.5 w-3.5 fill-slate-900 ml-0.5" />
                      </div>
                    </div>
                    <div className="absolute top-2.5 right-2.5">
                      <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shadow-xs ${
                        c.level === 'Beginner' 
                          ? 'bg-emerald-100 text-emerald-800' 
                          : 'bg-sky-100 text-sky-800'
                      }`}>
                        {c.level}
                      </span>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <h4 className="text-sm font-bold text-slate-900 group-hover:text-[#C84B26] transition-colors line-clamp-2 leading-snug">
                      {c.title}
                    </h4>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {c.hours}
                      </span>
                      <span className="flex items-center gap-1 text-amber-600 font-bold">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {c.rating}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

          </div>
        </section>


        {/* ========================================================================= */}
        {/* FULL COURSE CATALOG WITH CATEGORY PILLS & SEARCH */}
        {/* ========================================================================= */}
        <section id="all-courses" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20">
          
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-slate-200/90 flex flex-col md:flex-row items-center justify-between gap-3 mb-8">
            <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
              <button
                onClick={() => handleCategoryClick('')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  selectedCategory === ''
                    ? 'bg-[#C84B26] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                All Courses ({courses.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => handleCategoryClick(cat.slug)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    selectedCategory === cat.slug
                      ? 'bg-[#C84B26] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 self-end md:self-auto bg-slate-100 p-1 rounded-xl">
              {(['ALL', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setSelectedLevel(lvl)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                    selectedLevel === lvl
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {lvl === 'ALL' ? 'All Levels' : lvl.charAt(0) + lvl.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-pulse">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="bg-white rounded-3xl h-80 border border-slate-200 shadow-xs"></div>
              ))}
            </div>
          ) : courses.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-sm max-w-md mx-auto space-y-3">
              <BookOpen className="h-10 w-10 text-slate-400 mx-auto" />
              <h3 className="font-bold text-base text-slate-900">No courses match this filter</h3>
              <p className="text-xs text-slate-500">Try choosing a different discipline or resetting filters.</p>
              <button
                onClick={() => {
                  setSelectedCategory('');
                  setSearchQuery('');
                  setSelectedLevel('ALL');
                }}
                className="px-4 py-2 bg-[#C84B26] text-white text-xs font-bold rounded-xl shadow-xs"
              >
                Reset Filters
              </button>
            </div>
          )}
        </section>

      </div>

      {/* Interactive Video Modal ("Watch Video") */}
      {isVideoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 max-w-2xl w-full shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-lg bg-orange-100 text-[#C84B26] flex items-center justify-center">
                  <Play className="h-3.5 w-3.5 fill-[#C84B26]" />
                </div>
                <h3 className="font-black text-sm text-slate-900">CampusActive Skill Academy Tour</h3>
              </div>
              <button
                onClick={() => setIsVideoModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-slate-900">
              <iframe
                className="w-full h-full"
                src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1"
                title="Skill Academy Intro Video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              ></iframe>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setIsVideoModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Close Video
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};



