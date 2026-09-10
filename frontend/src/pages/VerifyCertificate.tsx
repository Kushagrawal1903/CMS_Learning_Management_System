import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Award, 
  Download, 
  CheckCircle2, 
  XCircle, 
  GraduationCap, 
  Calendar, 
  ExternalLink,
  Sparkles,
  User
} from 'lucide-react';
import { api } from '../api/client';
import { PublicCertificateVerify } from '../types';

export const VerifyCertificate: React.FC = () => {
  const { hash } = useParams<{ hash: string }>();
  const [cert, setCert] = useState<PublicCertificateVerify | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchVerification();
  }, [hash]);

  const fetchVerification = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(`/certificates/verify/${hash}`);
      setCert(res.data);
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Invalid or revoked certificate token');
    } finally {
      setLoading(false);
    }
  };

  const getDownloadUrl = () => {
    if (typeof window !== 'undefined') {
      return `http://${window.location.hostname}:8002/api/v1/certificates/${hash}/download`;
    }
    return `http://localhost:8002/api/v1/certificates/${hash}/download`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <ShieldCheck className="h-12 w-12 text-orange-500 mx-auto animate-pulse" />
          <p className="text-sm font-medium text-slate-400">Verifying Cryptographic Certificate Hash...</p>
        </div>
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-red-800/40 rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="p-4 bg-red-500/10 text-red-400 rounded-2xl inline-flex">
            <XCircle className="h-10 w-10" />
          </div>
          <h2 className="text-2xl font-bold text-white">Verification Failed</h2>
          <p className="text-xs text-red-400 leading-relaxed">
            {error || 'This certificate verification token could not be verified in the institutional registry.'}
          </p>
          <Link
            to="/"
            className="inline-block px-5 py-2.5 bg-[#993318] hover:bg-[#802912] text-white font-bold text-xs rounded-xl transition-all"
          >
            Visit Campus Active LMS
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-16 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-2xl w-full bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl p-8 sm:p-10 relative overflow-hidden">
        
        {/* Verification Verified Seal Ribbon */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-slate-800 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-[#993318] text-white rounded-2xl">
              <GraduationCap className="h-7 w-7" />
            </div>
            <div>
              <span className="text-xs font-bold text-orange-400 uppercase tracking-wider block">
                Official Credential Registry
              </span>
              <h1 className="text-lg font-black text-white">{cert.institution_name}</h1>
            </div>
          </div>

          <div className="px-3.5 py-1.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-bold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            <span>AUTHENTIC CREDENTIAL</span>
          </div>
        </div>

        {/* Certificate Card Content */}
        <div className="space-y-6 text-center sm:text-left">
          <div className="p-6 bg-slate-950 rounded-2xl border border-slate-800/80 space-y-4">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Student Recipient
              </span>
              <h2 className="text-2xl font-black text-white flex items-center justify-center sm:justify-start gap-2">
                <User className="h-5 w-5 text-orange-400" />
                {cert.student_name}
              </h2>
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Completed Course & Program
              </span>
              <h3 className="text-lg font-bold text-orange-400">
                {cert.course_title}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-800 text-xs">
              <div>
                <span className="text-slate-500 block">Certificate No</span>
                <span className="font-bold text-white">{cert.certificate_no}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Final Score</span>
                <span className="font-bold text-emerald-400">{cert.grade_percentage}% (Passed)</span>
              </div>
              <div>
                <span className="text-slate-500 block">Issue Date</span>
                <span className="font-bold text-white">{cert.issue_date}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-4 pt-4">
            <a
              href={getDownloadUrl()}
              target="_blank"
              rel="noreferrer"
              className="w-full sm:flex-1 py-3.5 px-6 bg-[#993318] hover:bg-[#802912] text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <Download className="h-4 w-4" /> Download Official PDF Certificate
            </a>

            <Link
              to="/"
              className="w-full sm:w-auto py-3.5 px-5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-all text-center"
            >
              Explore Academy
            </Link>
          </div>
        </div>

        {/* Security watermark footer */}
        <div className="mt-8 pt-6 border-t border-slate-800/80 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Cryptographically validated via SHA-256 Token: {cert.verification_hash.substring(0, 16)}...</span>
        </div>

      </div>
    </div>
  );
};
