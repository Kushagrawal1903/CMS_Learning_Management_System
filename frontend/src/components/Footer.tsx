import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ShieldCheck, Award, Heart, ExternalLink } from 'lucide-react';

export const Footer: React.FC = () => {
  const getErpUrl = () => {
    if (typeof window !== 'undefined') {
      return `http://${window.location.hostname}:3000`;
    }
    return 'http://localhost:3000';
  };

  return (
    <footer className="bg-white text-slate-600 border-t border-slate-200 pt-14 pb-8 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-slate-100">
          {/* Col 1: Brand & Description */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="bg-[#993318] text-white p-2 rounded-xl shadow-xs">
                <GraduationCap className="h-6 w-6" />
              </div>
              <span className="font-extrabold text-xl text-slate-900 tracking-tight">
                Campus<span className="text-[#993318]">Active</span> LMS
              </span>
            </div>
            <p className="text-xs text-slate-500 max-w-sm leading-relaxed font-normal">
              Institutional open learning management system and skill development academy. Providing accredited masterclasses, interactive coding labs, and verifiable credentials to students worldwide.
            </p>
            <div className="flex items-center gap-3 text-xs text-slate-500 font-semibold">
              <span className="flex items-center gap-1"><ShieldCheck className="h-4 w-4 text-emerald-600" /> PayU Secured</span>
              <span>&bull;</span>
              <span className="flex items-center gap-1"><Award className="h-4 w-4 text-amber-600" /> Verifiable QR Certs</span>
            </div>
          </div>

          {/* Col 2: Categories */}
          <div>
            <h4 className="text-slate-900 font-extrabold text-xs uppercase tracking-wider mb-3">Top Disciplines</h4>
            <ul className="space-y-2 text-xs font-medium text-slate-600">
              <li><Link to="/?category=ai-machine-learning" className="hover:text-[#993318] transition-colors">Generative AI & ML</Link></li>
              <li><Link to="/?category=web-development" className="hover:text-[#993318] transition-colors">Full-Stack Web Dev</Link></li>
              <li><Link to="/?category=cloud-devops" className="hover:text-[#993318] transition-colors">Cloud & DevOps</Link></li>
              <li><Link to="/?category=cybersecurity" className="hover:text-[#993318] transition-colors">Cybersecurity</Link></li>
            </ul>
          </div>

          {/* Col 3: Portal Links */}
          <div>
            <h4 className="text-slate-900 font-extrabold text-xs uppercase tracking-wider mb-3">Institutional</h4>
            <ul className="space-y-2 text-xs font-medium text-slate-600">
              <li><Link to="/my-courses" className="hover:text-[#993318] transition-colors">Student Dashboard</Link></li>
              <li><Link to="/certificates" className="hover:text-[#993318] transition-colors">Certificate Verification</Link></li>
              <li><Link to="/instructor" className="hover:text-[#993318] transition-colors">Instructor Studio</Link></li>
              <li>
                <a 
                  href={getErpUrl()} 
                  className="text-[#993318] hover:text-[#822912] flex items-center gap-1 transition-colors font-bold"
                >
                  College ERP Portal <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <p>&copy; {new Date().getFullYear()} Campus Active Skill Academy. All rights reserved.</p>
          <p className="flex items-center gap-1 font-medium">
            Empowered with institutional learning excellence <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" />
          </p>
        </div>
      </div>
    </footer>
  );
};
