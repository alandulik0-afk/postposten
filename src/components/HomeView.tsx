import React, { useState } from 'react';
import {
  ArrowRight,
  Search,
  PackagePlus,
  Store,
  Truck,
  Shield,
  Info,
  Download,
} from 'lucide-react';
import { PageRoute, normalizeTrackingNumber } from '../types/postposten';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { MobileRoleShortcut } from './Navbar';

interface HomeViewProps {
  onNavigate: (r: PageRoute) => void;
  onTrackSubmit: (trackingNumber: string) => void;
  onOpenAuth: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onTrackSubmit,
  onOpenAuth,
}) => {
  const [trackingInput, setTrackingInput] = useState('');
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeTrackingNumber(trackingInput);
    if (cleaned) {
      onTrackSubmit(cleaned);
    }
  };

  return (
    <div className="space-y-16 md:space-y-24 pb-16">
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 pt-6 md:pt-10">
        <div className="mb-4">
          <MobileRoleShortcut onNavigate={onNavigate} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-2 md:py-6">
            <h1 className="font-display text-[clamp(2.25rem,4.3vw,3.5rem)] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#0B1220] text-balance">
              Skicka och följ dina paket i hela Sverige
            </h1>
            <p className="mt-4 text-base md:text-lg text-slate-600 leading-relaxed max-w-xl">
              En enkel pakettjänst som fungerar direkt i mobilen och på webben.
              Skapa konto med Google, välj din personliga kod och logga in med koden för att skicka och följa dina paket.
            </p>

            {/* Primary tracking bar */}
            <form
              onSubmit={handleSubmit}
              className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                  placeholder="Ange ditt spårningsnummer, t.ex. PP-SE-2026-..."
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-white border border-slate-300 text-sm font-mono text-[#0B1220] placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </div>
              <button
                type="submit"
                className="h-12 px-6 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Spåra paket
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('send')}
                className="h-11 px-5 rounded-xl bg-[#0B1220] text-white text-sm font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                Skicka paket
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-11 px-5 rounded-xl bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:border-[#0052CC] hover:text-[#0052CC] transition-colors cursor-pointer"
              >
                Logga in / Skapa konto
              </button>
              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={install}
                  className="h-11 px-4 rounded-xl text-sm font-semibold text-[#0052CC] hover:bg-blue-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Installera app
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden bg-slate-200 min-h-[280px] lg:min-h-[430px] border border-slate-200">
            <img
              src="/src/assets/images/hero_postposten_courier_1797778547331.jpg"
              alt="POSTPOSTEN eldriven budbil i Stockholm"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/70 via-transparent to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white flex items-end justify-between gap-4">
              <div>
                <div className="text-xs text-slate-200">Webbsida &amp; installerbar mobilapp</div>
                <div className="text-lg font-bold tracking-tight">Svensk paketplattform byggd för enkelhet</div>
              </div>
              <span className="shrink-0 w-2.5 h-2.5 rounded-sm bg-[#DC2626]" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* Role Workflows Grid */}
      <section className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-2xl overflow-hidden bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {[
            {
              title: 'Kundkonto',
              desc: 'Skapa konto med Google, välj din personliga kod och logga in för att hantera dina paket.',
              action: 'Öppna Mina paket',
              icon: PackagePlus,
              target: 'customer' as PageRoute,
            },
            {
              title: 'Chaufförspanel',
              desc: 'Visa tilldelade stopp, karta, upphämtningsadresser och uppdatera leveransstatus.',
              action: 'Öppna Chaufför',
              icon: Truck,
              target: 'driver' as PageRoute,
            },
            {
              title: 'Paketombud',
              desc: 'Hitta aktiva ombud i Sverige eller ansök som företag eller privatperson.',
              action: 'Visa Ombud',
              icon: Store,
              target: 'agents' as PageRoute,
            },
            {
              title: 'Ägarpanel',
              desc: 'PIN-skyddad kontroll på servern med karta, statistik, godkännande och logg.',
              action: 'Lås upp Ägare',
              icon: Shield,
              target: 'owner' as PageRoute,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => onNavigate(item.target)}
                className="text-left p-6 hover:bg-slate-50 transition-colors flex flex-col justify-between gap-5 cursor-pointer group"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0052CC] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-lg font-bold text-[#0B1220]">{item.title}</h2>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0052CC] group-hover:translate-x-0.5 transition-transform">
                  {item.action}
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Editorial Feature Split */}
      <section className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src="/src/assets/images/parcel_agent_counter_1797778546084.jpg"
              alt="Modernt svenskt paketombud med tydlig utlämning"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#0052CC]">Paketombud i hela landet</p>
            <h2 className="font-display text-3xl md:text-4xl font-extrabold tracking-[-0.02em] text-[#0B1220] text-balance">
              Bli ett lokalt ombud för POSTPOSTEN
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-lg">
              Både företag och privatpersoner kan ansöka om att hantera utlämning och inlämning av paket.
              Ägaren granskar varje ansökan i ägarpanelen och kan godkänna, begära komplettering, pausa eller stänga ombud vid behov.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="h-11 px-5 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                Utforska ombud och ansök
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div className="space-y-4 order-2 lg:order-1">
            <p className="text-xs font-semibold text-[#DC2626]">Tydlighet kring positioner och status</p>
            <h2 className="font-display text-3xl md:text-4xl font-extrabold tracking-[-0.02em] text-[#0B1220] text-balance">
              Samma status i chaufförsapp, ägarpanel och kundspårning
            </h2>
            <p className="text-base text-slate-600 leading-relaxed max-w-lg">
              Varje position märks tydligt med sin verkliga källa: GPS, Manuell registrering eller Senast kända position.
              POSTPOSTEN hittar aldrig på GPS-koordinater.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('driver')}
                className="h-11 px-5 rounded-xl bg-[#0B1220] text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Visa chaufförspanel
              </button>
              <button
                type="button"
                onClick={() => onNavigate('owner')}
                className="h-11 px-5 rounded-xl bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:border-[#0052CC] transition-colors cursor-pointer"
              >
                Öppna ägarpanelens karta
              </button>
            </div>
          </div>
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 order-1 lg:order-2">
            <img
              src="/src/assets/images/driver_handover_1797778546618.jpg"
              alt="Chaufför som levererar paket till bostadsentrén"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Honest Transparency / External Integrations Notice */}
      <section className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0B1220] flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-bold text-[#0B1220]">
                Transparens: Vad som fungerar direkt och vad som kräver extern integration
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                Kontoskapande med Google, inloggning med personlig kod, molndatabas (Firestore), PIN-skydd på servern, paketregistrering, spårning, chaufförs- och ombudshantering, interaktiv OpenStreetMap-karta och AI-hjälpchatt fungerar direkt i appen.
                Riktiga försändelser via externa transportföretag (t.ex. PostNord, DHL eller Bring), riktig BankID-verifiering, kortbetalningar, SMS/e-postaviseringar och automatisk fordons-GPS kräver externa API-avtal innan de kan aktiveras skarpt.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
