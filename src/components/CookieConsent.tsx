import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, X } from 'lucide-react';

const STORAGE_KEY = 'pp_cookie_consent_v1';

export interface CookiePreferences {
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  savedAt: string;
}

export function loadCookieConsent(): CookiePreferences | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    if (typeof parsed.preferences !== 'boolean' || typeof parsed.analytics !== 'boolean') {
      return null;
    }
    return {
      necessary: true,
      preferences: parsed.preferences,
      analytics: parsed.analytics,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

function saveCookieConsent(prefs: Omit<CookiePreferences, 'necessary' | 'savedAt'>): CookiePreferences {
  const full: CookiePreferences = {
    necessary: true,
    preferences: prefs.preferences,
    analytics: prefs.analytics,
    savedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(full));
  } catch {
    // Ignore storage errors (e.g. private browsing)
  }
  return full;
}

interface CookieConsentProps {
  forceOpen?: boolean;
  onCloseForce?: () => void;
}

export const CookieConsent: React.FC<CookieConsentProps> = ({ forceOpen = false, onCloseForce }) => {
  const [visible, setVisible] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [allowPreferences, setAllowPreferences] = useState(true);
  const [allowAnalytics, setAllowAnalytics] = useState(false);

  useEffect(() => {
    const existing = loadCookieConsent();
    if (!existing) {
      setVisible(true);
    } else {
      setAllowPreferences(existing.preferences);
      setAllowAnalytics(existing.analytics);
    }
  }, []);

  useEffect(() => {
    if (forceOpen) {
      const existing = loadCookieConsent();
      if (existing) {
        setAllowPreferences(existing.preferences);
        setAllowAnalytics(existing.analytics);
      }
      setShowSettings(true);
      setVisible(true);
    }
  }, [forceOpen]);

  if (!visible) return null;

  const finish = (prefs: { preferences: boolean; analytics: boolean }) => {
    saveCookieConsent(prefs);
    setVisible(false);
    setShowSettings(false);
    onCloseForce?.();
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie-inställningar"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-5 md:right-auto md:max-w-md z-50 bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 space-y-4 pp-cookie-banner"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0052CC] flex items-center justify-center shrink-0">
            <Cookie className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0B1220]">Cookies & integritet</h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Vi använder nödvändiga cookies för inloggning, säkerhet och anti-bot-skydd. Du väljer själv om vi får spara inställningar och anonym statistik.
            </p>
          </div>
        </div>
        {forceOpen && (
          <button
            type="button"
            aria-label="Stäng"
            onClick={() => {
              setVisible(false);
              onCloseForce?.();
            }}
            className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showSettings && (
        <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-semibold text-[#0B1220] inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                Nödvändiga (alltid aktiva)
              </div>
              <div className="text-slate-500 mt-0.5">Krävs för inloggning, spårning och anti-bot-skydd.</div>
            </div>
            <input type="checkbox" checked disabled className="mt-0.5 rounded border-slate-300" />
          </div>
          <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200">
            <div>
              <div className="font-semibold text-[#0B1220]">Inställningar</div>
              <div className="text-slate-500 mt-0.5">Sparar dina lokala val för smidigare användning.</div>
            </div>
            <input
              type="checkbox"
              checked={allowPreferences}
              onChange={(e) => setAllowPreferences(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
          </label>
          <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200">
            <div>
              <div className="font-semibold text-[#0B1220]">Anonym statistik</div>
              <div className="text-slate-500 mt-0.5">Hjälper oss att förbättra POSTPOSTEN.</div>
            </div>
            <input
              type="checkbox"
              checked={allowAnalytics}
              onChange={(e) => setAllowAnalytics(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => finish({ preferences: true, analytics: true })}
          className="flex-1 min-w-[120px] h-9 px-3 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] cursor-pointer"
        >
          Acceptera alla
        </button>
        {showSettings ? (
          <button
            type="button"
            onClick={() => finish({ preferences: allowPreferences, analytics: allowAnalytics })}
            className="flex-1 min-w-[120px] h-9 px-3 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Spara val
          </button>
        ) : (
          <button
            type="button"
            onClick={() => finish({ preferences: false, analytics: false })}
            className="flex-1 min-w-[120px] h-9 px-3 rounded-lg border border-slate-300 text-[#0B1220] text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            Endast nödvändiga
          </button>
        )}
        {!showSettings && (
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#0B1220] cursor-pointer"
          >
            Anpassa
          </button>
        )}
      </div>
    </div>
  );
};
