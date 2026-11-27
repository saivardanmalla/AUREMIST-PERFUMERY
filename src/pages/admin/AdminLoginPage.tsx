import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

export function AdminLoginPage() {
  const { user, isAdmin, authError, signInWithGoogle, logout } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/admin/dashboard';

  useDocumentMeta({
    title: 'Owner Portal Sign In — AUREMIST Perfumery',
    description: 'Protected operations sign-in for authorized AUREMIST Perfumery administrators.',
  });

  useEffect(() => {
    if (user && isAdmin) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAdmin, navigate, redirectTo, user]);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      const ok = await signInWithGoogle();
      if (ok) {
        navigate(redirectTo, { replace: true });
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F3EB] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-[#FFFCF7] border border-[#E6DDD0] p-8 sm:p-10 space-y-6">
        <div className="space-y-2 pb-5 border-b border-[#E6DDD0]">
          <p className="text-xs tracking-[0.16em] uppercase text-[#7A6338]">VIRELEO Operations</p>
          <h1 className="font-serif text-3xl text-[#252321]">AUREMIST Owner Portal</h1>
          <p className="text-sm text-[#57514C] leading-relaxed">
            Sign in with your authorized Google administrator account to manage orders, verify
            Easypaisa/JazzCash screenshots, and update inventory.
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="bg-[#FFF5F5] border border-[#B91C1C] p-3.5 text-xs text-[#7F1D1D]"
          >
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={signingIn}
          onClick={handleLogin}
          className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-5 bg-[#422638] text-[#FFFCF7] text-sm font-medium hover:bg-[#331C2B] disabled:opacity-60 transition-colors"
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          <span>{signingIn ? 'Authenticating...' : 'Sign In with Google'}</span>
        </button>

        {user && !isAdmin && (
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full py-2.5 border border-[#D4C7B4] text-xs font-medium text-[#252321] hover:bg-[#F7F3EB]"
          >
            Sign Out ({user.email})
          </button>
        )}

        <div className="pt-4 border-t border-[#E6DDD0] flex items-center justify-between text-xs text-[#57514C]">
          <span>Protected by Firestore RBAC</span>
          <Link to="/" className="text-[#422638] underline">
            Return to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
