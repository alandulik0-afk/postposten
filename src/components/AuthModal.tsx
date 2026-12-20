import React, { useState } from 'react';
import { X, KeyRound, CheckCircle2, Lock } from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import { PageRoute } from '../types/postposten';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (r: PageRoute) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onNavigate }) => {
  const {
    firebaseUser,
    needsCodeSetup,
    hasAccountCode,
    accountCodeChecked,
    accountSessionToken,
    codeVerifiedEmail,
    googleAuthError,
    clearGoogleAuthError,
    signInGoogle,
    signInGoogleRedirect,
    refreshAccountCodeStatus,
    setupAccountCode,
    verifyAccountCode,
    logoutAll,
  } = usePostposten();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleGoogleCreate = async () => {
    setError(null);
    setBusy(true);
    try {
      const user = await signInGoogle();
      if (!user) return;
      // Modal automatically stays open for step 2 (create code or enter code)
    } finally {
      setBusy(false);
    }
  };

  const handleSetupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.trim().length < 4 || code.trim().length > 12) {
      setError('Koden måste vara mellan 4 och 12 tecken.');
      return;
    }
    if (code !== confirmCode) {
      setError('Koderna matchar inte.');
      return;
    }
    setBusy(true);
    try {
      const res = await setupAccountCode(code.trim());
      if (!res.ok) {
        setError(res.error || 'Kunde inte spara koden.');
      } else {
        setCode('');
        setConfirmCode('');
        onClose();
        onNavigate('customer');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!firebaseUser && !email.trim()) {
      setError('Ange e-postadressen som hör till ditt konto.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifyAccountCode(code.trim(), firebaseUser ? undefined : email.trim());
      if (!res.ok) {
        setError(res.error || 'Fel kod.');
      } else {
        setCode('');
        if (firebaseUser) {
          onClose();
          onNavigate('customer');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const awaitingGoogleConfirmAfterCode = Boolean(!firebaseUser && accountSessionToken && codeVerifiedEmail);

  return (
    <div
      role="dialog"
      aria-label="Logga in eller skapa konto på POSTPOSTEN"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1220]">
              {needsCodeSetup
                ? 'Skapa din personliga kod'
                : firebaseUser && hasAccountCode && !accountSessionToken
                ? 'Lås upp ditt konto'
                : 'Konto & inloggning'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Skapa konto med Google · Logga in med din personliga kod
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng"
            className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Case A: Signed in with Google, MUST create personal account code */}
          {needsCodeSetup && firebaseUser && (
            <form onSubmit={handleSetupCode} className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#003E99]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Google-konto skapat: <strong>{firebaseUser.email}</strong>. Välj nu en personlig kod (4–12 tecken) som du använder när du loggar in.
                </span>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Ny personlig kod *</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Bekräfta kod *</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmCode}
                  onChange={(e) => setConfirmCode(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>

              {error && (
                <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Sparar kod...' : 'Spara kod & fortsätt'}
              </button>
            </form>
          )}

          {/* Case B: Signed in with Google & already has a code, locked session -> enter code */}
          {!needsCodeSetup && firebaseUser && hasAccountCode && !accountSessionToken && (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-slate-700">
                <Lock className="w-4 h-4 text-[#0B1220] shrink-0 mt-0.5" />
                <span>
                  Konto: <strong>{firebaseUser.email}</strong>. Ange din personliga kod för att logga in.
                </span>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Din personliga kod</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>

              {error && (
                <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Verifierar...' : 'Logga in med kod'}
              </button>
              <button
                type="button"
                onClick={logoutAll}
                className="w-full text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
              >
                Byt Google-konto
              </button>
            </form>
          )}

          {/* Case B2: Signed in with Google, status check still loading or server temporarily unreachable */}
          {!needsCodeSetup && firebaseUser && hasAccountCode === null && !accountSessionToken && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed">
                {accountCodeChecked
                  ? 'Kunde inte kontrollera om ditt konto redan har en personlig kod just nu. Försök igen om ett ögonblick — du behöver inte skapa någon ny kod.'
                  : 'Kontrollerar ditt konto och din sparade kod...'}
              </div>
              {accountCodeChecked && (
                <button
                  type="button"
                  onClick={() => refreshAccountCodeStatus(firebaseUser)}
                  className="w-full h-11 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
                >
                  Försök igen
                </button>
              )}
              <button
                type="button"
                onClick={logoutAll}
                className="w-full text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
              >
                Logga ut / byt Google-konto
              </button>
            </div>
          )}

          {/* Case C: Code verified in fresh browser -> 1-click Google confirmation for Firestore access */}
          {awaitingGoogleConfirmAfterCode && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-800 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Koden för <strong>{codeVerifiedEmail}</strong> är godkänd. Bekräfta nu med Google en gång för att öppna dina molnpaket på den här enheten.
                </span>
              </div>
              <button
                type="button"
                onClick={handleGoogleCreate}
                disabled={busy}
                className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
              >
                Bekräfta med Google ({codeVerifiedEmail})
              </button>
              {googleAuthError && (
                <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs space-y-2">
                  <p>{googleAuthError.message}</p>
                  {googleAuthError.canUseRedirect && (
                    <button
                      type="button"
                      onClick={() => signInGoogleRedirect()}
                      className="text-[#0052CC] font-semibold underline cursor-pointer"
                    >
                      Fortsätt med omdirigering istället (Edge/mobil)
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  clearGoogleAuthError();
                  signInGoogleRedirect();
                }}
                disabled={busy}
                className="w-full text-xs text-slate-600 hover:text-[#0052CC] underline cursor-pointer"
              >
                Fungerar inte popup-fönstret? Använd omdirigering
              </button>
            </div>
          )}

          {/* Case D: Signed out -> Tabs: Logga in med kod | Skapa konto med Google */}
          {!firebaseUser && !awaitingGoogleConfirmAfterCode && (
            <>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'login' ? 'bg-white text-[#0B1220] shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Logga in med kod
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signup' ? 'bg-white text-[#0B1220] shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Skapa konto (Google)
                </button>
              </div>

              {mode === 'login' ? (
                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-600">E-postadress</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="namn@exempel.se"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-600">Din personliga kod</span>
                    <input
                      type="password"
                      autoComplete="current-password"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="••••••"
                      className="w-full h-12 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                    />
                  </label>

                  {error && (
                    <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {busy ? 'Kontrollerar...' : 'Logga in med kod'}
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    Har du inget konto ännu?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('signup')}
                      className="text-[#0052CC] font-semibold hover:underline cursor-pointer"
                    >
                      Skapa konto med Google
                    </button>
                  </p>
                </form>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Skapa ditt POSTPOSTEN-konto säkert med Google. Direkt efteråt får du välja din personliga kod som du sedan loggar in med.
                  </p>
                  {googleAuthError && (
                    <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs space-y-2">
                      <p>{googleAuthError.message}</p>
                      {googleAuthError.code === 'auth/unauthorized-domain' && googleAuthError.hostname && (
                        <div className="bg-white border border-red-200 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-[#0B1220] select-all break-all">
                          {googleAuthError.hostname}
                        </div>
                      )}
                      {googleAuthError.canUseRedirect && (
                        <button
                          type="button"
                          onClick={() => signInGoogleRedirect()}
                          className="text-[#0052CC] font-semibold underline cursor-pointer"
                        >
                          Fortsätt med omdirigering istället (Edge/mobil)
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleGoogleCreate}
                    disabled={busy}
                    className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#FFFFFF"
                        d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.5z"
                      />
                      <path
                        fill="#E6F0FF"
                        d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H3v2.7A10 10 0 0 0 12 22z"
                      />
                      <path
                        fill="#FFFFFF"
                        d="M6.3 13.8a6 6 0 0 1 0-3.6V7.5H3a10 10 0 0 0 0 9l3.3-2.7z"
                      />
                      <path
                        fill="#DCEAFF"
                        d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3 7.5l3.3 2.7C7.1 7.8 9.4 6 12 6z"
                      />
                    </svg>
                    {busy ? 'Ansluter till Google...' : 'Skapa konto med Google'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearGoogleAuthError();
                      signInGoogleRedirect();
                    }}
                    disabled={busy}
                    className="w-full h-10 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] transition-colors cursor-pointer"
                  >
                    Problem med popup? Logga in via omdirigering (Edge/Chrome)
                  </button>
                  <p className="text-center text-xs text-slate-500">
                    Har du redan ett konto och en kod?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className="text-[#0052CC] font-semibold hover:underline cursor-pointer"
                    >
                      Logga in med kod
                    </button>
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
