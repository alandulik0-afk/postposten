import React, { useMemo, useState } from 'react';
import {
  PackagePlus,
  LogOut,
  ArrowRight,
  Clock,
  MapPin,
  KeyRound,
  Lock,
  Package,
  Printer,
  RotateCcw,
  Plus,
  Trash2,
} from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import { ShippingLabelModal, isReturnParcel } from './ShippingLabelModal';
import {
  PageRoute,
  ParcelRecord,
  TrackingEventRecord,
  formatDateSv,
  statusColorClass,
} from '../types/postposten';

interface CustomerViewProps {
  onNavigate: (r: PageRoute) => void;
  onTrackSubmit: (trackingNumber: string) => void;
  onOpenAuth: () => void;
  onStartReturn: (pkg: ParcelRecord) => void;
}

type FilterKey = 'alla' | 'pagaende' | 'levererade' | 'problem';

export const CustomerView: React.FC<CustomerViewProps> = ({
  onNavigate,
  onTrackSubmit,
  onOpenAuth,
  onStartReturn,
}) => {
  const {
    firebaseUser,
    profile,
    accountUnlocked,
    needsCodeSetup,
    changeAccountCode,
    lockAccount,
    customerPackages,
    savedTrackingSnapshots,
    addSavedPackageByTracking,
    removeSavedPackage,
    myApplications,
    logoutAll,
    fetchPackageEvents,
  } = usePostposten();

  const [filter, setFilter] = useState<FilterKey>('alla');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [eventsMap, setEventsMap] = useState<Record<string, TrackingEventRecord[]>>({});
  const [showChangeCode, setShowChangeCode] = useState(false);
  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newCodeConfirm, setNewCodeConfirm] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSaving, setCodeSaving] = useState(false);
  const [labelParcel, setLabelParcel] = useState<ParcelRecord | null>(null);
  const [addTrackingInput, setAddTrackingInput] = useState('');
  const [addTrackingError, setAddTrackingError] = useState<string | null>(null);
  const [addTrackingBusy, setAddTrackingBusy] = useState(false);

  const filtered = useMemo(() => {
    return customerPackages.filter((pkg) => {
      if (filter === 'levererade') return pkg.status === 'Levererat';
      if (filter === 'problem') return pkg.status === 'Leveransproblem';
      if (filter === 'pagaende') return pkg.status !== 'Levererat' && pkg.status !== 'Leveransproblem';
      return true;
    });
  }, [customerPackages, filter]);

  const toggleExpand = async (pkg: ParcelRecord) => {
    if (expandedId === pkg.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(pkg.id);
    const evts = await fetchPackageEvents(pkg.id);
    setEventsMap((prev) => ({ ...prev, [pkg.id]: evts }));
  };

  const handleChangeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    if (newCode.trim().length < 4 || newCode.trim().length > 12) {
      setCodeError('Välj en ny kod mellan 4 och 12 tecken.');
      return;
    }
    if (newCode !== newCodeConfirm) {
      setCodeError('De nya koderna matchar inte.');
      return;
    }
    setCodeSaving(true);
    try {
      const res = await changeAccountCode(currentCode.trim(), newCode.trim());
      if (!res.ok) {
        setCodeError(res.error || 'Kunde inte byta kod.');
      } else {
        setCurrentCode('');
        setNewCode('');
        setNewCodeConfirm('');
        setShowChangeCode(false);
      }
    } finally {
      setCodeSaving(false);
    }
  };

  if (!firebaseUser || !accountUnlocked) {
    return (
      <div className="max-w-xl mx-auto px-4 md:px-8 py-14 pb-24 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#0052CC] flex items-center justify-center mx-auto">
            {firebaseUser ? <Lock className="w-6 h-6" /> : <Package className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1220]">
              {needsCodeSetup
                ? 'Skapa din personliga kod'
                : firebaseUser
                  ? 'Lås upp ditt kundkonto'
                  : 'Ditt kundkonto'}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {needsCodeSetup
                ? 'Du har skapat ditt konto med Google. Välj nu en personlig kod för att logga in framöver.'
                : firebaseUser
                  ? 'Ange din personliga kod för att se dina paket och skicka nya försändelser.'
                  : 'Skapa konto med Google och välj din personliga kod. Logga därefter in med din kod för att hantera dina paket.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={onOpenAuth}
              className="h-11 px-6 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
            >
              {needsCodeSetup
                ? 'Skapa kod nu'
                : firebaseUser
                  ? 'Ange kod'
                  : 'Logga in / Skapa konto'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-8 md:py-10 space-y-6 pb-24">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#0B1220]">
            Mina paket
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span>{profile?.name || firebaseUser.email}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{customerPackages.length} försändelser</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('send')}
            className="h-10 px-4 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] inline-flex items-center gap-2 cursor-pointer"
          >
            <PackagePlus className="w-4 h-4" />
            Skicka paket
          </button>
          <button
            type="button"
            onClick={() => {
              setCodeError(null);
              setShowChangeCode((v) => !v);
            }}
            className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Byt kod
          </button>
          <button
            type="button"
            onClick={lockAccount}
            className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Lås
          </button>
          <button
            type="button"
            onClick={logoutAll}
            className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logga ut
          </button>
        </div>
      </div>

      {showChangeCode && (
        <form
          onSubmit={handleChangeCode}
          className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-4 max-w-2xl"
        >
          <div>
            <h2 className="text-base font-bold text-[#0B1220]">Byt personlig inloggningskod</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Koden lagras krypterad på servern och används varje gång du loggar in på ditt konto.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Nuvarande kod</span>
              <input
                type="password"
                required
                value={currentCode}
                onChange={(e) => setCurrentCode(e.target.value)}
                autoComplete="current-password"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Ny kod (4–12 tecken)</span>
              <input
                type="password"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                autoComplete="new-password"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Bekräfta ny kod</span>
              <input
                type="password"
                required
                value={newCodeConfirm}
                onChange={(e) => setNewCodeConfirm(e.target.value)}
                autoComplete="new-password"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
              />
            </label>
          </div>
          {codeError && (
            <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-lg px-3 py-2 text-xs">
              {codeError}
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={codeSaving}
              className="h-9 px-4 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] disabled:opacity-60 cursor-pointer"
            >
              {codeSaving ? 'Sparar...' : 'Spara ny kod'}
            </button>
            <button
              type="button"
              onClick={() => setShowChangeCode(false)}
              className="h-9 px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Avbryt
            </button>
          </div>
        </form>
      )}

      {/* Add existing package by tracking number */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setAddTrackingError(null);
          if (!addTrackingInput.trim()) {
            setAddTrackingError('Skriv in ett spårningsnummer först.');
            return;
          }
          setAddTrackingBusy(true);
          try {
            const res = await addSavedPackageByTracking(addTrackingInput);
            if (!res.ok) {
              setAddTrackingError(res.error || 'Kunde inte lägga till paketet.');
            } else {
              setAddTrackingInput('');
            }
          } finally {
            setAddTrackingBusy(false);
          }
        }}
        className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 space-y-3"
      >
        <div>
          <label
            htmlFor="add-tracking-input"
            className="block text-sm font-bold text-[#0B1220]"
          >
            Lägg till paket med spårningsnummer
          </label>
          <p className="text-xs text-slate-500 mt-0.5">
            Skriv in spårningsnumret för ett befintligt paket (t.ex. PP-SE-2026-12345) för att lägga till det i ditt kundkonto.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex-1 min-w-0">
            <input
              id="add-tracking-input"
              required
              value={addTrackingInput}
              onChange={(e) => {
                setAddTrackingInput(e.target.value);
                if (addTrackingError) setAddTrackingError(null);
              }}
              placeholder="Skriv in spårningsnummer, t.ex. PP-SE-2026-12345"
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 text-sm font-mono uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
            />
          </div>
          <button
            type="submit"
            disabled={addTrackingBusy}
            className="h-10 px-4 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-[#0052CC] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {addTrackingBusy ? 'Lägger till...' : 'Lägg till paket'}
          </button>
        </div>
        {addTrackingError && (
          <p className="text-xs text-[#DC2626]">{addTrackingError}</p>
        )}
      </form>

      {/* Segmented filter tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit overflow-x-auto max-w-full">
        {(
          [
            { id: 'alla', label: 'Alla' },
            { id: 'pagaende', label: 'Pågående' },
            { id: 'levererade', label: 'Levererade' },
            { id: 'problem', label: 'Problem' },
          ] as { id: FilterKey; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filter === tab.id ? 'bg-white text-[#0B1220] shadow-sm' : 'text-slate-600 hover:text-[#0B1220]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Packages list */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-base font-bold text-[#0B1220]">Inga paket i den här vyn ännu</div>
          <p className="text-sm text-slate-600">
            Registrera ett nytt paket för att få ett unikt spårningsnummer och följa hela leveransen.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('send')}
            className="h-10 px-5 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
          >
            Registrera paket
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
          {filtered.map((pkg) => {
            const expanded = expandedId === pkg.id;
            const evts = eventsMap[pkg.id] || [];
            return (
              <div key={pkg.id} className="p-5 md:p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-mono text-sm font-semibold text-[#0B1220] tabular-nums">
                        {pkg.trackingNumber}
                      </span>
                      {isReturnParcel(pkg) && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0B1220] text-white text-[10px] font-bold uppercase tracking-wide">
                          Retur
                        </span>
                      )}
                      {pkg.shipmentType && (
                        <span className="text-xs font-semibold text-[#0052CC]">
                          {pkg.shipmentType}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className={`text-sm font-bold ${statusColorClass(pkg.status)}`}>
                        {pkg.status}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-xs text-slate-500">
                        Godkännande: {pkg.approvalStatus}
                      </span>
                    </div>
                    <div className="text-sm text-slate-700">
                      {pkg.senderCity} → {pkg.recipientCity} ({pkg.recipientName})
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {pkg.lastLocationLabel}
                      </span>
                      <span>({pkg.lastPositionSource})</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDateSv(pkg.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLabelParcel(pkg)}
                      className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Fraktsedel
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartReturn(pkg)}
                      className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Skicka retur
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpand(pkg)}
                      className="h-9 px-3.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] cursor-pointer"
                    >
                      {expanded ? 'Dölj händelser' : 'Visa händelser'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTrackSubmit(pkg.trackingNumber)}
                      className="h-9 px-3.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-[#0052CC] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Spåra
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                    {evts.length === 0 ? (
                      <p className="text-xs text-slate-500">Inga händelser loggade ännu.</p>
                    ) : (
                      evts.map((ev) => (
                        <div key={ev.id} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                          <div>
                            <span className={`font-bold ${statusColorClass(ev.status)}`}>{ev.status}</span>
                            <span className="text-slate-600"> — {ev.location}</span>
                            {ev.comment && <span className="text-slate-500"> · {ev.comment}</span>}
                          </div>
                          <span className="font-mono text-slate-400 tabular-nums">{formatDateSv(ev.createdAt)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Saved / followed packages added manually by tracking number */}
      {savedTrackingSnapshots.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 md:px-6 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#0B1220]">
              Tillagda paket ({savedTrackingSnapshots.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Paket du lagt till via spårningsnummer. Privata gatuadresser visas inte här.
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {savedTrackingSnapshots.map((snap) => (
              <div key={snap.trackingNumber} className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-mono text-sm font-semibold text-[#0B1220] tabular-nums">
                      {snap.trackingNumber}
                    </span>
                    {snap.shipmentType && (
                      <span className="text-xs font-semibold text-[#0052CC]">{snap.shipmentType}</span>
                    )}
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className={`text-sm font-bold ${statusColorClass(snap.status)}`}>
                      {snap.status}
                    </span>
                  </div>
                  <div className="text-sm text-slate-700">
                    {snap.originCity} → {snap.destinationCity}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {snap.lastLocationLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      {formatDateSv(snap.updatedAt)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTrackSubmit(snap.trackingNumber)}
                    className="h-9 px-3.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-[#0052CC] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Spåra
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSavedPackage(snap.trackingNumber)}
                    aria-label={`Ta bort ${snap.trackingNumber} från listan`}
                    className="h-9 w-9 rounded-lg border border-slate-300 text-slate-600 hover:border-[#DC2626] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* My agent applications */}
      {myApplications.length > 0 && firebaseUser && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-[#0B1220]">Mina ombudsansökningar</h2>
          <div className="divide-y divide-slate-100">
            {myApplications.map((a) => (
              <div key={a.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-[#0B1220]">{a.name}</span>
                  <span className="text-slate-500"> · {a.city}</span>
                  {a.ownerNote && <div className="text-xs text-slate-600 mt-0.5">Ägarnotering: {a.ownerNote}</div>}
                </div>
                <span className="text-xs font-semibold text-[#0052CC]">{a.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <ShippingLabelModal parcel={labelParcel} onClose={() => setLabelParcel(null)} />
    </div>
  );
};
