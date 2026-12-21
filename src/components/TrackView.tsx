import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Truck,
  Package,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import {
  PublicTrackingRecord,
  formatDateOnlySv,
  formatDateSv,
  normalizeTrackingNumber,
  statusColorClass,
} from '../types/postposten';

interface TrackViewProps {
  initialTracking?: string;
}

const ORDERED_MILESTONES = [
  'Registrerat',
  'Godkänt',
  'Hämtat',
  'På väg',
  'Ankommit terminal',
  'Ute för leverans',
  'Levererat',
];

export const TrackView: React.FC<TrackViewProps> = ({ initialTracking = '' }) => {
  const { lookupPublicTrackingWithStatus } = usePostposten();
  const [queryText, setQueryText] = useState(initialTracking);
  const [lastSearched, setLastSearched] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicTrackingRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const runSearch = useCallback(
    async (code: string) => {
      const cleaned = normalizeTrackingNumber(code);
      if (!cleaned) return;
      setLoading(true);
      setSearched(true);
      setLookupError(null);
      setLastSearched(cleaned);
      const { record, error } = await lookupPublicTrackingWithStatus(cleaned);
      setResult(record);
      setLookupError(error || null);
      setLoading(false);
    },
    [lookupPublicTrackingWithStatus]
  );

  useEffect(() => {
    if (initialTracking) {
      setQueryText(initialTracking);
      runSearch(initialTracking);
    }
  }, [initialTracking, runSearch]);

  const activeIdx = result ? ORDERED_MILESTONES.indexOf(result.status) : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-8 pb-24">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#0B1220]">
          Spåra paket
        </h1>
        <p className="mt-2 text-sm md:text-base text-slate-600">
          Ange ditt unika POSTPOSTEN-spårningsnummer för att se status, tidslinje och senast registrerad plats.
          Inga privata gatuadresser, telefonnummer eller e-postadresser visas publikt.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(queryText);
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="T.ex. PP-SE-2026-84101"
            className="w-full h-12 pl-10 pr-4 rounded-xl bg-white border border-slate-300 font-mono text-sm text-[#0B1220] placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-12 px-6 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Sök försändelse
        </button>
      </form>

      {loading && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          Hämtar spårningsinformation...
        </div>
      )}

      {!loading && searched && !result && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <Package className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="text-base font-bold text-[#0B1220]">
            {lookupError ? 'Kunde inte hämta spårningen' : 'Inget paket hittades'}
          </h2>
          <p className="text-sm text-slate-600">
            {lookupError ? (
              lookupError
            ) : (
              <>
                Kontrollera att spårningsnumret <span className="font-mono">{lastSearched || queryText.toUpperCase()}</span> stämmer.
                Om paketet just skapades kan ägaren klicka på <strong>Synka spårning</strong> i Ägarpanelen.
              </>
            )}
          </p>
        </div>
      )}

      {!loading && result && (
        <div className="space-y-6">
          {/* Status Summary */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Spårningsnummer</div>
                <div className="font-mono text-xl md:text-2xl font-semibold text-[#0B1220] tabular-nums mt-0.5">
                  {result.trackingNumber}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{result.originCity} → {result.destinationCity}</span>
                  <span aria-hidden="true">·</span>
                  <span>{result.serviceType || 'Standard'}</span>
                  {typeof result.weightKg === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{result.weightKg} kg</span>
                    </>
                  )}
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-500">Aktuell status</div>
                <div className={`text-lg font-bold mt-0.5 inline-flex items-center gap-1.5 ${statusColorClass(result.status)}`}>
                  {result.status === 'Leveransproblem' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : result.status === 'Levererat' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Truck className="w-5 h-5" />
                  )}
                  {result.status}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-sm">
              <div>
                <div className="text-xs text-slate-500 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  Senast registrerade plats
                </div>
                <div className="mt-1 font-semibold text-[#0B1220]">{result.lastLocationLabel}</div>
                <div className="text-xs text-slate-500 mt-0.5">Källa: {result.lastPositionSource}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Beräknad leverans
                </div>
                <div className="mt-1 font-semibold text-[#0B1220]">
                  {formatDateOnlySv(result.estimatedDelivery)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Senast uppdaterad
                </div>
                <div className="mt-1 font-semibold text-[#0B1220] tabular-nums">
                  {formatDateSv(result.updatedAt)}
                </div>
              </div>
            </div>

            {/* Progress bar */}
            {result.status !== 'Leveransproblem' && (
              <div className="pt-2">
                <div className="grid grid-cols-7 gap-1.5">
                  {ORDERED_MILESTONES.map((step, i) => {
                    const reached = activeIdx >= i;
                    return (
                      <div key={step} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            reached ? 'bg-[#0052CC]' : 'bg-slate-200'
                          }`}
                        />
                        <div className={`hidden sm:block text-[10px] leading-tight truncate ${reached ? 'text-[#0B1220] font-semibold' : 'text-slate-400'}`}>
                          {step}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {result.status === 'Leveransproblem' && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-[#DC2626] flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Leveransproblem rapporterat</div>
                  <div className="text-red-700 mt-0.5">
                    Kontrollera senaste händelsen i tidslinjen nedan för mer information.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Timeline */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8">
            <h2 className="text-lg font-bold text-[#0B1220] mb-5">Tidslinje och händelser</h2>
            {!result.timeline || result.timeline.length === 0 ? (
              <p className="text-sm text-slate-500">Inga detaljerade händelser har registrerats ännu.</p>
            ) : (
              <ol className="space-y-5 relative">
                {[...result.timeline].reverse().map((entry, idx) => (
                  <li key={`${entry.createdAt}-${idx}`} className="flex gap-4">
                    <div className="flex flex-col items-center shrink-0">
                      <div
                        className={`w-3 h-3 rounded-full mt-1.5 ${
                          idx === 0
                            ? entry.status === 'Leveransproblem'
                              ? 'bg-[#DC2626]'
                              : 'bg-[#0052CC]'
                            : 'bg-slate-300'
                        }`}
                      />
                      {idx < result.timeline!.length - 1 && (
                        <div className="w-px flex-1 bg-slate-200 mt-1.5" />
                      )}
                    </div>
                    <div className="pb-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className={`text-sm font-bold ${statusColorClass(entry.status)}`}>
                          {entry.status}
                        </span>
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatDateSv(entry.createdAt)}
                        </span>
                      </div>
                      <div className="text-sm text-[#0B1220] mt-0.5">{entry.location}</div>
                      {entry.comment && (
                        <p className="text-sm text-slate-600 mt-1">{entry.comment}</p>
                      )}
                      {entry.source && (
                        <div className="text-xs text-slate-500 mt-1">Källa: {entry.source}</div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
