import React, { useMemo } from 'react';
import { Printer, X, RotateCcw } from 'lucide-react';
import { ParcelRecord, formatDateSv } from '../types/postposten';

interface ShippingLabelModalProps {
  parcel: ParcelRecord | null;
  onClose: () => void;
}

// Standard Code 39 bar/space width patterns (9 elements: bar, space, bar, space, bar, space, bar, space, bar)
// 'n' = narrow (1u), 'w' = wide (3u)
const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  '*': 'nwnnwnwnn',
};

function buildCode39Bars(value: string): { rects: { x: number; w: number }[]; width: number } {
  const sanitized = value
    .toUpperCase()
    .split('')
    .filter((ch) => Boolean(CODE39_MAP[ch]))
    .join('');
  const encoded = `*${sanitized}*`;
  const narrow = 2;
  const wide = 5;
  const rects: { x: number; w: number }[] = [];
  let cursor = 10; // quiet zone

  for (let i = 0; i < encoded.length; i += 1) {
    const pattern = CODE39_MAP[encoded[i]];
    for (let j = 0; j < pattern.length; j += 1) {
      const width = pattern[j] === 'w' ? wide : narrow;
      if (j % 2 === 0) {
        rects.push({ x: cursor, w: width });
      }
      cursor += width;
    }
    cursor += narrow; // inter-character narrow gap
  }

  return { rects, width: cursor + 10 };
}

export function isReturnParcel(pkg: ParcelRecord): boolean {
  return Boolean(pkg.description && /^retur\b/i.test(pkg.description.trim()));
}

export const ShippingLabelModal: React.FC<ShippingLabelModalProps> = ({ parcel, onClose }) => {
  const barcode = useMemo(
    () => (parcel ? buildCode39Bars(parcel.trackingNumber) : { rects: [], width: 100 }),
    [parcel]
  );

  if (!parcel) return null;

  const isReturn = isReturnParcel(parcel);
  const trackingLink = `${typeof window !== 'undefined' ? window.location.origin : 'https://postposten.onrender.com'}/?spara=${encodeURIComponent(parcel.trackingNumber)}`;

  return (
    <div
      role="dialog"
      aria-label={`Fraktsedel för ${parcel.trackingNumber}`}
      className="pp-print-label-overlay fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="pp-print-label-shell bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 my-auto">
        {/* Non-printing modal toolbar */}
        <div className="print:hidden px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1220]">
              {isReturn ? 'Returfraktsedel' : 'Fraktsedel'} · {parcel.trackingNumber}
            </h2>
            <p className="text-xs text-slate-500">
              Anpassad för utskrift på A4 eller etikett (ca 10 × 15 cm).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng fraktsedel"
            className="w-9 h-9 rounded-lg hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Shipping Label Root */}
        <div className="p-5 print:p-0">
          <div className="pp-print-label-root border-2 border-[#0B1220] rounded-lg bg-white text-[#0B1220] overflow-hidden print:rounded-none">
            {/* Top Header */}
            <div className="px-4 py-3 border-b-2 border-[#0B1220] flex items-center justify-between gap-3">
              <div>
                <div className="font-display text-2xl font-black tracking-tight leading-none">
                  POST<span className="text-[#0052CC] print:text-[#0B1220]">POSTEN</span>
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mt-1">
                  Svensk pakettransport
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span
                  className={`px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider border-2 rounded inline-flex items-center gap-1 ${
                    isReturn
                      ? 'bg-[#0B1220] text-white border-[#0B1220]'
                      : 'bg-[#0052CC] text-white border-[#0052CC] print:bg-white print:text-[#0B1220] print:border-[#0B1220]'
                  }`}
                >
                  {isReturn && <RotateCcw className="w-3 h-3" />}
                  {isReturn ? 'RETUR' : (parcel.shipmentType || 'PAKET').toUpperCase()}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide">
                  {isReturn ? `${parcel.shipmentType || 'Paket'} · ` : ''}{parcel.serviceType || 'Standard'}
                </span>
              </div>
            </div>

            {/* Meta Strip */}
            <div className="grid grid-cols-3 border-b-2 border-[#0B1220] divide-x divide-[#0B1220] text-[11px]">
              <div className="px-3 py-2">
                <div className="text-[9px] uppercase font-bold text-slate-500">Vikt</div>
                <div className="font-mono font-bold tabular-nums">
                  {typeof parcel.weightKg === 'number' ? `${parcel.weightKg.toFixed(1)} kg` : '—'}
                </div>
              </div>
              <div className="px-3 py-2">
                <div className="text-[9px] uppercase font-bold text-slate-500">Mått</div>
                <div className="font-mono font-semibold truncate">{parcel.dimensions || 'Standard'}</div>
              </div>
              <div className="px-3 py-2">
                <div className="text-[9px] uppercase font-bold text-slate-500">Registrerad</div>
                <div className="font-mono font-semibold tabular-nums">
                  {formatDateSv(parcel.createdAt).split(' ')[0]}
                </div>
              </div>
            </div>

            {/* Recipient (TILL) */}
            <div className="px-4 py-3.5 border-b-2 border-[#0B1220]">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 mb-1">
                {isReturn ? 'Till (Mottagande företag)' : 'Till (Mottagare)'}
              </div>
              <div className="text-lg font-extrabold leading-snug">{parcel.recipientName}</div>
              <div className="text-sm font-medium mt-0.5">{parcel.recipientAddress}</div>
              <div className="text-base font-extrabold mt-0.5">
                {[parcel.recipientPostalCode, parcel.recipientCity.toUpperCase()].filter(Boolean).join(' ')}
              </div>
              {(parcel.recipientPhone || parcel.recipientEmail) && (
                <div className="text-[11px] text-slate-700 mt-1.5 space-y-0.5">
                  {parcel.recipientPhone && <div>Tel: {parcel.recipientPhone}</div>}
                  {parcel.recipientEmail && <div className="break-all">E-post: {parcel.recipientEmail}</div>}
                </div>
              )}
            </div>

            {/* Sender (FRÅN) */}
            <div className="px-4 py-2.5 border-b-2 border-[#0B1220] bg-slate-50 print:bg-white">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 mb-0.5">
                Från (Avsändare)
              </div>
              <div className="text-xs font-bold">{parcel.senderName}</div>
              <div className="text-xs">
                {parcel.senderAddress}, {[parcel.senderPostalCode, parcel.senderCity].filter(Boolean).join(' ')}
              </div>
              {(parcel.senderPhone || parcel.senderEmail) && (
                <div className="text-[10px] text-slate-600 mt-0.5">
                  {[parcel.senderPhone ? `Tel: ${parcel.senderPhone}` : '', parcel.senderEmail || '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>

            {/* Reference / Content */}
            {parcel.description && (
              <div className="px-4 py-2 border-b border-[#0B1220] text-[11px]">
                <span className="font-bold uppercase text-[9px] text-slate-500 mr-2">Referens / Innehåll:</span>
                <span className="font-semibold">{parcel.description}</span>
              </div>
            )}

            {/* Barcode + Tracking Number */}
            <div className="px-4 py-4 text-center space-y-2">
              <div className="flex justify-center">
                <svg
                  viewBox={`0 0 ${barcode.width} 64`}
                  className="w-full max-w-[360px] h-16"
                  role="img"
                  aria-label={`Streckkod för ${parcel.trackingNumber}`}
                  preserveAspectRatio="xMidYMid meet"
                >
                  <rect x="0" y="0" width={barcode.width} height="64" fill="#FFFFFF" />
                  {barcode.rects.map((r, idx) => (
                    <rect key={idx} x={r.x} y="4" width={r.w} height="56" fill="#000000" />
                  ))}
                </svg>
              </div>
              <div className="font-mono text-xl font-black tracking-[0.08em] tabular-nums">
                {parcel.trackingNumber}
              </div>
              <div className="text-[9px] text-slate-500 font-mono break-all">
                Spåra: {trackingLink}
              </div>
            </div>
          </div>
        </div>

        {/* Non-printing actions */}
        <div className="print:hidden px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row gap-2.5 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0B1220] hover:bg-slate-100 cursor-pointer"
          >
            Stäng
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-5 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Skriv ut fraktsedel
          </button>
        </div>
      </div>
    </div>
  );
};
