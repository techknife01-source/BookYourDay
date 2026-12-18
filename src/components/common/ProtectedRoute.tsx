import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, ShieldAlert, Loader2, LogIn, Home } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: Array<'user' | 'partner' | 'admin'>;
  title?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  title = 'Protected Page'
}) => {
  const { user, isAuthenticated, isLoading, openAuthModal } = useAuth();

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <span className="text-xs font-bold uppercase tracking-wider">Verifying Session...</span>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="p-8 bg-slate-900/70 border border-slate-800 rounded-3xl text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 bg-rose-600/20 border border-rose-500/30 rounded-2xl flex items-center justify-center text-rose-400 mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-white">Sign In Required</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Please sign in to access {title}. Your session and permissions are verified securely with the server.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-rose-900/30 transition-all"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all"
            >
              <Home className="w-4 h-4" />
              <span>Back Home</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (allowedRoles && (!user.role || !allowedRoles.includes(user.role))) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="p-8 bg-slate-900/70 border border-rose-900/40 rounded-3xl text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 bg-rose-500/20 border border-rose-500/30 rounded-2xl flex items-center justify-center text-rose-400 mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-white">Access Forbidden (403)</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your account ({user.email}) has role{' '}
              <span className="uppercase font-bold text-slate-200">{user.role || 'user'}</span>, which is not authorized to access {title}.
              Required role: <span className="uppercase font-bold text-rose-400">{allowedRoles.join(' or ')}</span>.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl border border-slate-700 transition-all"
            >
              <Home className="w-4 h-4" />
              <span>Return to Home</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
