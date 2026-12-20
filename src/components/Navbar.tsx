import React, { useState } from 'react';
import {
  Search,
  PackagePlus,
  Store,
  Truck,
  Shield,
  User,
  Download,
  Home,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PageRoute } from '../types/postposten';
import { usePostposten } from '../context/PostpostenContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface NavbarProps {
  route: PageRoute;
  onNavigate: (r: PageRoute) => void;
  onOpenAuth: () => void;
}

const NAV_LINKS: { id: PageRoute; label: string }[] = [
  { id: 'track', label: 'Spåra' },
  { id: 'send', label: 'Skicka' },
  { id: 'agents', label: 'Ombud' },
  { id: 'driver', label: 'Chaufför' },
  { id: 'owner', label: 'Ägare' },
];

export const Navbar: React.FC<NavbarProps> = ({ route, onNavigate, onOpenAuth }) => {
  const { firebaseUser, accountUnlocked, profile } = usePostposten();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const accountLabel =
    firebaseUser && accountUnlocked
      ? profile?.name?.split(' ')[0] || 'Konto'
      : firebaseUser && !accountUnlocked
      ? 'Ange kod'
      : 'Logga in';

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0052CC] rounded-md"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: Clean single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {NAV_LINKS.map((link) => {
              const active = route === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-[#0052CC] font-semibold' : 'hover:text-[#0B1220]'
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#0052CC]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                title="Installera POSTPOSTEN som app"
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Installera app
              </button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                App på iPhone
              </button>
            )}
            <button
              type="button"
              onClick={() => (firebaseUser && accountUnlocked ? onNavigate('customer') : onOpenAuth())}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#0B1220] text-white text-sm font-semibold hover:bg-[#0052CC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-4 h-4 shrink-0" />
              <span className="max-w-[120px] truncate">{accountLabel}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile fixed bottom thumb tab bar */}
      <nav
        aria-label="Mobilmeny"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {[
            { id: 'home' as PageRoute, label: 'Hem', icon: Home },
            { id: 'track' as PageRoute, label: 'Spåra', icon: Search },
            { id: 'send' as PageRoute, label: 'Skicka', icon: PackagePlus },
            { id: 'agents' as PageRoute, label: 'Ombud', icon: Store },
            { id: 'owner' as PageRoute, label: 'Ägare', icon: Shield },
          ].map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-[#0052CC]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile floating quick switch to Driver view if on Home/Customer? Kept inside pages for cleanliness */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-slate-200 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0B1220]">Lägg till som app på iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-sm text-slate-600 space-y-2 list-decimal list-inside">
              <li>Tryck på knappen <strong>Dela</strong> i Safari.</li>
              <li>Scrolla ned och välj <strong>Lägg till på hemskärmen</strong>.</li>
              <li>Bekräfta genom att trycka på <strong>Lägg till</strong>.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full h-11 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
            >
              Stäng
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const MobileRoleShortcut: React.FC<{ onNavigate: (r: PageRoute) => void }> = ({ onNavigate }) => (
  <div className="md:hidden flex items-center gap-2 overflow-x-auto pb-1">
    <button
      type="button"
      onClick={() => onNavigate('driver')}
      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0B1220] whitespace-nowrap shrink-0"
    >
      <Truck className="w-3.5 h-3.5 text-[#0052CC]" />
      Chaufförspanel
    </button>
    <button
      type="button"
      onClick={() => onNavigate('customer')}
      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0B1220] whitespace-nowrap shrink-0"
    >
      <User className="w-3.5 h-3.5 text-[#0052CC]" />
      Mina paket
    </button>
  </div>
);
