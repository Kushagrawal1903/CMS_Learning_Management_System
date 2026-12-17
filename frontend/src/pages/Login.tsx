import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { GraduationCap, Lock, Hash, Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const redirectUrl = searchParams.get('redirect') || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError('');
      await login(email, password);
      navigate(redirectUrl);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid user code or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] bg-slate-50 flex items-center justify-center p-4 py-12">
      <div className="bg-white rounded-3xl p-8 sm:p-10 max-w-md w-full shadow-2xl border border-slate-200/80">
        
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-4">
            <div className="bg-[#993318] text-white p-2.5 rounded-2xl shadow-md">
              <GraduationCap className="h-7 w-7" />
            </div>
          </Link>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">Welcome Back</h2>
          <p className="text-xs text-slate-500 mt-1">Sign in to access your enrolled courses and assessments</p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700 text-center">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">User Code (or Email)</label>
            <div className="relative">
              <Hash className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                placeholder="e.g. 100, 101, 102, 103"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20 focus:border-[#993318]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Password</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#993318]/20 focus:border-[#993318]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 bg-[#993318] hover:bg-[#802912] active:bg-[#681f0b] text-white font-bold text-xs rounded-xl shadow-lg shadow-[#993318]/25 transition-all flex items-center justify-center gap-2 disabled:opacity-70 mt-6"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><span>Sign In to LMS</span> <ArrowRight className="h-4 w-4" /></>}
          </button>
        </form>

        {/* Demo Credentials Helper */}
        <div className="mt-6 p-3.5 bg-orange-50/60 rounded-xl border border-orange-200/60 text-[11px] text-slate-700 space-y-2">
          <p className="font-bold text-[#993318]">Quick Demo Accounts (Password: <code>123456</code>):</p>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { code: '100', label: 'Faculty (100)' },
              { code: '101', label: 'Student 1 (101)' },
              { code: '102', label: 'Student 2 (102)' },
              { code: '103', label: 'Student 3 (103)' },
            ].map((acc) => (
              <button
                key={acc.code}
                type="button"
                onClick={() => {
                  setEmail(acc.code);
                  setPassword('123456');
                }}
                className="px-2.5 py-1.5 bg-white hover:bg-orange-100/70 border border-orange-200/80 rounded-lg font-semibold text-left text-slate-800 transition cursor-pointer"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Register Link */}
        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-500">
            Don't have an account?{' '}
            <Link to="/register" className="font-bold text-[#993318] hover:underline">
              Join for free
            </Link>
          </p>
        </div>

      </div>
    </div>
  );
};
