import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Loader2, GraduationCap, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const SSORedirect: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loginWithSSO } = useAuth();
  const [error, setError] = useState('');
  const hasRequestedRef = useRef(false);

  useEffect(() => {
    const token = searchParams.get('token');
    if (!token) {
      setError('No Single Sign-On token provided in URL.');
      return;
    }

    if (hasRequestedRef.current) {
      return;
    }
    hasRequestedRef.current = true;

    loginWithSSO(token)
      .then((userData) => {
        const queryRedirect = searchParams.get('redirect');
        if (queryRedirect) {
          navigate(queryRedirect, { replace: true });
        } else if (userData.role === 'INSTRUCTOR' || userData.role === 'ADMIN') {
          navigate('/instructor', { replace: true });
        } else {
          navigate('/my-courses', { replace: true });
        }
      })
      .catch((err) => {
        setError(err.response?.data?.detail || 'Single Sign-On authentication failed.');
      });
  }, [searchParams, loginWithSSO, navigate]);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
        {error ? (
          <>
            <div className="p-4 bg-red-500/10 text-red-400 rounded-2xl inline-flex">
              <AlertCircle className="h-10 w-10" />
            </div>
            <h2 className="text-xl font-bold text-white">SSO Authentication Failed</h2>
            <p className="text-xs text-red-400">{error}</p>
            <button
              onClick={() => navigate('/login')}
              className="px-5 py-2.5 bg-[#993318] text-white font-bold text-xs rounded-xl hover:bg-[#802a14] transition-colors"
            >
              Sign In with LMS Credentials
            </button>
          </>
        ) : (
          <>
            <div className="p-4 bg-orange-500/10 text-orange-400 rounded-2xl inline-flex animate-bounce">
              <GraduationCap className="h-10 w-10" />
            </div>
            <h2 className="text-xl font-bold text-white">Connecting College Portal</h2>
            <p className="text-xs text-slate-400">
              Validating your institutional session and provisioning student course privileges...
            </p>
            <Loader2 className="h-6 w-6 animate-spin text-orange-500 mx-auto mt-4" />
          </>
        )}
      </div>
    </div>
  );
};

