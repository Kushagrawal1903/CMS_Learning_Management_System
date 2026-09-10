import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, Download, ExternalLink, CheckCircle2, ShieldCheck, Sparkles, Share2 } from 'lucide-react';
import { api } from '../api/client';
import { Certificate } from '../types';
import { useAuth } from '../context/AuthContext';

export const Certificates: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate('/login?redirect=/certificates');
      return;
    }
    fetchCertificates();
  }, [user]);

  const fetchCertificates = async () => {
    try {
      setLoading(true);
      const res = await api.get('/certificates/my');
      setCerts(res.data);
    } catch (e) {
      console.error('Failed to load certificates', e);
    } finally {
      setLoading(false);
    }
  };

  const getDownloadUrl = (hash: string) => {
    if (typeof window !== 'undefined') {
      return `http://${window.location.hostname}:8002/api/v1/certificates/${hash}/download`;
    }
    return `http://localhost:8002/api/v1/certificates/${hash}/download`;
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center animate-pulse">
        <div className="h-8 bg-slate-200 rounded-xl w-64 mx-auto mb-8"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white rounded-3xl h-64 border border-slate-200"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center max-w-xl mx-auto mb-12 space-y-2">
          <div className="inline-flex p-3 bg-amber-100 text-amber-800 rounded-2xl mb-2">
            <Award className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            My Accredited Certificates
          </h1>
          <p className="text-xs text-slate-500">
            All certificates issued by Campus Active Skill Academy are backed with cryptographic hashes and verifiable via dynamic QR codes.
          </p>
        </div>

        {certs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {certs.map((cert) => (
              <div
                key={cert.id}
                className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-md hover:shadow-xl transition-all duration-300 flex flex-col justify-between relative overflow-hidden"
              >
                {/* Top Accent Strip */}
                <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-orange-500 via-amber-500 to-[#993318]"></div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      {cert.certificate_no}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Score {cert.grade_percentage}%
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-black text-slate-900 line-clamp-2">
                      {cert.course_title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      Awarded to <strong>{cert.student_name}</strong> on {cert.issue_date}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Lead Faculty: {cert.instructor_name}
                    </p>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100 mt-6 flex items-center gap-3">
                  <a
                    href={getDownloadUrl(cert.verification_hash)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2.5 px-4 bg-[#993318] hover:bg-[#802912] text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <Download className="h-4 w-4" /> Download PDF
                  </a>

                  <Link
                    to={`/verify/${cert.verification_hash}`}
                    className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                    title="Public Verification Page"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-16 text-center border border-slate-200 shadow-sm max-w-md mx-auto space-y-4">
            <Award className="h-12 w-12 text-slate-300 mx-auto" />
            <h3 className="text-lg font-bold text-slate-800">No Certificates Earned Yet</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Complete 100% of your course lectures and pass the final certification assessment with 70% or higher to unlock your verifiable certificate.
            </p>
            <Link
              to="/my-courses"
              className="inline-flex px-5 py-2.5 bg-[#993318] text-white font-bold text-xs rounded-xl shadow"
            >
              Continue Learning
            </Link>
          </div>
        )}

      </div>
    </div>
  );
};
