import React, { useEffect, useState } from 'react';
import { WifiOff, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PostpostenProvider, usePostposten } from './context/PostpostenContext';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { TrackView } from './components/TrackView';
import { SendParcelView } from './components/SendParcelView';
import { CustomerView } from './components/CustomerView';
import { DriverView } from './components/DriverView';
import { AgentsView } from './components/AgentsView';
import { OwnerView } from './components/OwnerView';
import { AuthModal } from './components/AuthModal';
import { AiHelpChat } from './components/AiHelpChat';
import { BrandLogo } from './components/BrandLogo';
import { ThemeBanner, ThemeEffects } from './components/ThemeEffects';
import { CookieConsent } from './components/CookieConsent';
import { PageRoute, ParcelRecord, normalizeTrackingNumber } from './types/postposten';
import { useOnlineStatus } from './hooks/usePWAInstall';

const PostpostenShell: React.FC = () => {
  const [route, setRoute] = useState<PageRoute>('home');
  const [trackingQuery, setTrackingQuery] = useState('');
  const [returnSourceParcel, setReturnSourceParcel] = useState<ParcelRecord | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [cookieOpen, setCookieOpen] = useState(false);
  const { toast, clearToast, needsCodeSetup } = usePostposten();
  const isOnline = useOnlineStatus();

  useEffect(() => {
    if (needsCodeSetup) {
      setAuthOpen(true);
    }
  }, [needsCodeSetup]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const track = params.get('spara');
    if (track) {
      setTrackingQuery(normalizeTrackingNumber(track));
      setRoute('track');
    }
  }, []);

  const navigate = (r: PageRoute) => {
    if (r !== 'send') setReturnSourceParcel(null);
    setRoute(r);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartReturn = (pkg: ParcelRecord) => {
    setReturnSourceParcel(pkg);
    setRoute('send');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackSubmit = (trackingNumber: string) => {
    setTrackingQuery(normalizeTrackingNumber(trackingNumber));
    setRoute('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pp-app-shell min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <ThemeEffects />
      <ThemeBanner />
      <Navbar route={route} onNavigate={navigate} onOpenAuth={() => setAuthOpen(true)} />

      <main className="flex-1">
        {route === 'home' && (
          <HomeView
            onNavigate={navigate}
            onTrackSubmit={handleTrackSubmit}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
        {route === 'track' && <TrackView initialTracking={trackingQuery} />}
        {route === 'send' && (
          <SendParcelView
            onNavigate={navigate}
            onTrackSubmit={handleTrackSubmit}
            onOpenAuth={() => setAuthOpen(true)}
            returnSource={returnSourceParcel}
            onClearReturn={() => setReturnSourceParcel(null)}
          />
        )}
        {route === 'customer' && (
          <CustomerView
            onNavigate={navigate}
            onTrackSubmit={handleTrackSubmit}
            onOpenAuth={() => setAuthOpen(true)}
            onStartReturn={handleStartReturn}
          />
        )}
        {route === 'driver' && <DriverView onOpenAuth={() => setAuthOpen(true)} />}
        {route === 'agents' && <AgentsView onOpenAuth={() => setAuthOpen(true)} />}
        {route === 'owner' && <OwnerView />}
      </main>

      <footer className="hidden md:block bg-[#0B1220] text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo inverted />
            <p className="text-xs text-slate-400 max-w-sm">
              Svensk pakettjänst som webbsida och installerbar webbapp. Skapa konto med Google och logga in säkert med din personliga kod.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <button type="button" onClick={() => navigate('track')} className="hover:text-white cursor-pointer">Spåra paket</button>
            <button type="button" onClick={() => navigate('send')} className="hover:text-white cursor-pointer">Skicka paket</button>
            <button type="button" onClick={() => navigate('agents')} className="hover:text-white cursor-pointer">Paketombud</button>
            <button type="button" onClick={() => navigate('driver')} className="hover:text-white cursor-pointer">Chaufför</button>
            <button type="button" onClick={() => navigate('owner')} className="hover:text-white cursor-pointer">Ägarpanel</button>
            <button type="button" onClick={() => setCookieOpen(true)} className="hover:text-white underline underline-offset-2 cursor-pointer">Cookie-inställningar</button>
          </div>
        </div>
      </footer>

      <div className="md:hidden pb-20 pt-2 px-4 text-center">
        <button
          type="button"
          onClick={() => setCookieOpen(true)}
          className="text-xs font-medium text-slate-500 hover:text-[#0B1220] underline underline-offset-2 cursor-pointer"
        >
          Cookie-inställningar
        </button>
      </div>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} onNavigate={navigate} />
      <AiHelpChat />
      <CookieConsent forceOpen={cookieOpen} onCloseForce={() => setCookieOpen(false)} />

      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-6 left-4 z-50 bg-amber-600 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-lg inline-flex items-center gap-2">
          <WifiOff className="w-4 h-4" />
          Offline-läge — sparad information visas.
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-4 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-3 ${
            toast.type === 'error'
              ? 'bg-[#DC2626] text-white'
              : 'bg-[#0B1220] text-white'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={clearToast} aria-label="Stäng" className="opacity-75 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PostpostenProvider>
        <PostpostenShell />
      </PostpostenProvider>
    </ErrorBoundary>
  );
}
