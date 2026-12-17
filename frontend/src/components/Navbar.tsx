import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  GraduationCap, 
  Search, 
  BookOpen, 
  Award, 
  User as UserIcon, 
  LogOut, 
  Layers, 
  ChevronDown, 
  Sparkles,
  PlusCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      {/* Top Notification Strip (commented out)
      <div className="bg-[#FAF9F6] text-slate-600 text-[11px] font-medium py-1.5 px-4 border-b border-slate-100">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-amber-500 font-bold">✨ Trusted by 15,000+ learners</span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-600 font-semibold flex items-center gap-1">
              🎓 Accredited by CampusActive
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500 font-medium">
            <span>Learn</span>
            <span className="text-orange-400">&bull;</span>
            <span>Practice</span>
            <span className="text-orange-400">&bull;</span>
            <span>Get Certified</span>
            <span className="text-orange-400">&bull;</span>
            <span>Grow</span>
          </div>
        </div>
      </div>
      */}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Logo & Brand */}
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="bg-[#C84B26] text-white p-2 rounded-xl shadow-xs group-hover:scale-105 transition-transform">
              <GraduationCap className="h-6 w-6" strokeWidth={2.2} />
            </div>
            <div>
              <span className="font-black text-xl text-slate-900 tracking-tight block leading-tight">
                Campus<span className="text-[#C84B26]">Active</span>
              </span>
              <span className="text-[9px] font-extrabold text-[#C84B26] tracking-widest uppercase block">
                Institute of Engineering & Science
              </span>
            </div>
          </Link>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex-1 max-w-md hidden md:block">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search for courses, skills or certifications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200/90 rounded-full text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C84B26]/20 focus:border-[#C84B26] transition-all"
            />
          </div>
        </form>

        {/* Navigation Actions */}
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="text-xs font-bold text-slate-700 hover:text-[#C84B26] px-2.5 py-2 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <Layers className="h-4 w-4 text-slate-500" />
            <span>Explore</span>
          </Link>

          {user ? (
            <>
              <Link
                to="/my-courses"
                className="text-xs font-bold text-slate-700 hover:text-[#C84B26] px-2.5 py-2 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <BookOpen className="h-4 w-4 text-[#C84B26]" />
                <span className="hidden sm:inline">My Learning</span>
              </Link>

              <Link
                to="/certificates"
                className="text-xs font-bold text-slate-700 hover:text-[#C84B26] px-2.5 py-2 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <Award className="h-4 w-4 text-amber-600" />
                <span className="hidden md:inline">Certificates</span>
              </Link>

              {(user.role === 'INSTRUCTOR' || user.role === 'ADMIN') && (
                <Link
                  to="/instructor"
                  className="text-xs font-bold text-[#C84B26] bg-orange-50/70 border border-[#C84B26]/80 px-3 py-1.5 rounded-full hover:bg-orange-100/80 transition-colors flex items-center gap-1.5 shadow-xs"
                >
                  <PlusCircle className="h-3.5 w-3.5 text-[#C84B26]" />
                  <span>Faculty Studio</span>
                </Link>
              )}

              {/* User Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="flex items-center gap-2 p-1 rounded-full hover:bg-slate-100 transition-colors"
                >
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.full_name}
                      className="h-8 w-8 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-[#C84B26] text-white flex items-center justify-center font-black text-xs shadow-xs">
                      {user.full_name.charAt(0)}
                    </div>
                  )}
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                </button>

                {isDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-in fade-in">
                    <div className="px-4 py-3 border-b border-slate-100">
                      <p className="text-sm font-bold text-slate-900 truncate">{user.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">{user.email}</p>
                      {user.role === 'ADMIN' || user.role === 'INSTRUCTOR' ? (
                        <span className="inline-block mt-1 text-[11px] font-semibold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
                          👨‍🏫 {user.role === 'ADMIN' ? 'Administrator' : 'Faculty / Instructor'}
                        </span>
                      ) : user.is_college_student ? (
                        <span className="inline-block mt-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          🎓 Verified College Student
                        </span>
                      ) : (
                        <span className="inline-block mt-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full">
                          Learner
                        </span>
                      )}
                    </div>

                    {(user.role === 'INSTRUCTOR' || user.role === 'ADMIN') && (
                      <Link
                        to="/instructor"
                        onClick={() => setIsDropdownOpen(false)}
                        className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#993318] hover:bg-orange-50"
                      >
                        <PlusCircle className="h-4 w-4 text-[#993318]" />
                        Faculty Course Studio
                      </Link>
                    )}

                    <Link
                      to="/my-courses"
                      onClick={() => setIsDropdownOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <BookOpen className="h-4 w-4 text-slate-400" />
                      My Enrolled Courses
                    </Link>

                    <Link
                      to="/certificates"
                      onClick={() => setIsDropdownOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Award className="h-4 w-4 text-slate-400" />
                      My Certificates
                    </Link>

                    <button
                      onClick={() => {
                        setIsDropdownOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 text-left border-t border-slate-100"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="text-sm font-semibold text-slate-700 hover:text-slate-900 px-3.5 py-2 rounded-xl transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="text-sm font-semibold text-white bg-[#993318] hover:bg-[#822a13] px-4 py-2 rounded-xl shadow-md shadow-[#993318]/20 transition-all hover:scale-[1.02]"
              >
                Join for Free
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
