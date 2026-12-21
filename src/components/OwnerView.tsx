import React, { useMemo, useState } from 'react';
import {
  Shield,
  Lock,
  BarChart3,
  Map as MapIcon,
  Package,
  Truck,
  Store,
  History,
  Check,
  X,
  Plus,
  RefreshCw,
  MapPin,
  Search,
  AlertTriangle,
  Printer,
  Trash2,
  Palette,
  Gift,
  Snowflake,
  Sparkles,
  Flower2,
  Sun,
  Flame,
  Mail,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { usePostposten } from '../context/PostpostenContext';
import { SwedenMap } from './SwedenMap';
import { ShippingLabelModal } from './ShippingLabelModal';
import { OwnerEmailPanel } from './OwnerEmailPanel';
import {
  AgentStatus,
  PACKAGE_STATUSES,
  PackageStatus,
  ParcelRecord,
  PositionSource,
  SITE_THEME_OPTIONS,
  ServiceType,
  ShipmentType,
  SiteThemeId,
  formatDateSv,
  statusColorClass,
} from '../types/postposten';

type OwnerTab = 'overview' | 'map' | 'packages' | 'people' | 'agents' | 'themes' | 'email' | 'logs';

export const OwnerView: React.FC = () => {
  const {
    firebaseUser,
    isGoogleAdmin,
    googleAuthError,
    signInGoogle,
    signInGoogleRedirect,
    ownerPinToken,
    ownerPinStatus,
    setupOwnerPin,
    verifyOwnerPin,
    lockOwnerPanel,
    ownerPackages,
    ownerDrivers,
    ownerAgents,
    ownerApplications,
    ownerUsers,
    ownerLogs,
    loadingData,
    reloadOwnerData,
    createParcel,
    updateParcelStatus,
    updateParcelDetails,
    approveOrRejectParcel,
    assignDriverToParcel,
    assignParcelToCustomer,
    assignParcelToCustomerByTracking,
    deleteParcel,
    syncAllPublicTracking,
    recordManualPosition,
    updateApplicationStatus,
    addAgentManual,
    updateAgentStatus,
    deleteAgent,
    addDriver,
    toggleDriverActive,
    siteTheme,
    updateSiteTheme,
  } = usePostposten();

  // PIN gate state
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  // Dashboard tabs
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [pkgSearch, setPkgSearch] = useState('');
  const [pkgStatusFilter, setPkgStatusFilter] = useState<string>('Alla');

  // Selected parcel for editing / map
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [labelParcel, setLabelParcel] = useState<ParcelRecord | null>(null);
  const [showAgentsOnMap, setShowAgentsOnMap] = useState(true);
  const [pickMode, setPickMode] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [posLabel, setPosLabel] = useState('');
  const [posSource, setPosSource] = useState<PositionSource>('Manuell registrering');
  const [posNote, setPosNote] = useState('');

  // Status edit state
  const [editStatus, setEditStatus] = useState<PackageStatus>('Registrerat');
  const [editComment, setEditComment] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editRecipientAddr, setEditRecipientAddr] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Add manual package modal
  const [showAddPkg, setShowAddPkg] = useState(false);
  const [newSenderName, setNewSenderName] = useState('');
  const [newSenderAddress, setNewSenderAddress] = useState('');
  const [newSenderCity, setNewSenderCity] = useState('Stockholm');
  const [newRecName, setNewRecName] = useState('');
  const [newRecAddress, setNewRecAddress] = useState('');
  const [newRecCity, setNewRecCity] = useState('Göteborg');
  const [newWeight, setNewWeight] = useState('2.0');
  const [newService, setNewService] = useState<ServiceType>('Standard');
  const [newShipmentType, setNewShipmentType] = useState<ShipmentType>('Paket');
  const [newCustomerId, setNewCustomerId] = useState('');
  const [newDriverId, setNewDriverId] = useState('');
  const [confirmDeletePkgId, setConfirmDeletePkgId] = useState<string | null>(null);
  const [linkCustomerUid, setLinkCustomerUid] = useState<string | null>(null);
  const [linkTrackingInput, setLinkTrackingInput] = useState('');
  const [linkTrackingError, setLinkTrackingError] = useState<string | null>(null);
  const [linkTrackingBusy, setLinkTrackingBusy] = useState(false);
  const [syncingTracking, setSyncingTracking] = useState(false);
  const [customBannerDraft, setCustomBannerDraft] = useState<string | null>(null);
  const [savingTheme, setSavingTheme] = useState(false);

  // Add driver state
  const [drvName, setDrvName] = useState('');
  const [drvEmail, setDrvEmail] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvVehicle, setDrvVehicle] = useState('');
  const [drvRegion, setDrvRegion] = useState('Stockholm');

  // Add agent manual state
  const [agName, setAgName] = useState('');
  const [agType, setAgType] = useState<'Företag' | 'Privatperson'>('Företag');
  const [agAddr, setAgAddr] = useState('');
  const [agPostal, setAgPostal] = useState('');
  const [agCity, setAgCity] = useState('Stockholm');
  const [agHours, setAgHours] = useState('Mån–Fre 09–18');

  // Application review note
  const [appNotes, setAppNotes] = useState<Record<string, string>>({});

  const selectedPkg: ParcelRecord | null = useMemo(() => {
    return ownerPackages.find((p) => p.id === selectedPkgId) || ownerPackages[0] || null;
  }, [ownerPackages, selectedPkgId]);

  const selectPackage = (pkg: ParcelRecord) => {
    setSelectedPkgId(pkg.id);
    setEditStatus(pkg.status);
    setEditLocation(pkg.lastLocationLabel);
    setEditComment('');
    setEditRecipientAddr(pkg.recipientAddress);
    setEditWeight(String(pkg.weightKg ?? ''));
    setEditDesc(pkg.description || '');
    setPosLabel(pkg.lastLocationLabel);
    if (typeof pkg.lastLat === 'number' && typeof pkg.lastLng === 'number') {
      setPickedCoords({ lat: pkg.lastLat, lng: pkg.lastLng });
    }
  };

  const filteredPackages = useMemo(() => {
    const q = pkgSearch.trim().toLowerCase();
    return ownerPackages.filter((p) => {
      const matchStatus = pkgStatusFilter === 'Alla' || p.status === pkgStatusFilter || (pkgStatusFilter === 'Väntar' && p.approvalStatus === 'Väntar');
      const matchQuery =
        !q ||
        p.trackingNumber.toLowerCase().includes(q) ||
        p.recipientName.toLowerCase().includes(q) ||
        p.senderName.toLowerCase().includes(q) ||
        p.recipientCity.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [ownerPackages, pkgSearch, pkgStatusFilter]);

  const chartData = useMemo(() => {
    return PACKAGE_STATUSES.map((st) => ({
      name: st.replace('Ankommit terminal', 'Terminal').replace('Ute för leverans', 'Ute lev.').replace('Leveransproblem', 'Problem'),
      antal: ownerPackages.filter((p) => p.status === st).length,
    }));
  }, [ownerPackages]);

  const kpis = useMemo(
    () => ({
      total: ownerPackages.length,
      pending: ownerPackages.filter((p) => p.approvalStatus === 'Väntar').length,
      problems: ownerPackages.filter((p) => p.status === 'Leveransproblem').length,
      delivered: ownerPackages.filter((p) => p.status === 'Levererat').length,
      activeDrivers: ownerDrivers.filter((d) => d.active).length,
      activeAgents: ownerAgents.filter((a) => a.status === 'Aktiv').length,
      newApps: ownerApplications.filter((a) => a.status === 'Ny ansökan').length,
    }),
    [ownerPackages, ownerDrivers, ownerAgents, ownerApplications]
  );

  // PIN gate handlers
  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    if (pinInput.trim().length < 4 || pinInput.trim().length > 12) {
      setPinError('Välj en PIN-kod mellan 4 och 12 tecken.');
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError('PIN-koderna matchar inte.');
      return;
    }
    setPinBusy(true);
    try {
      const res = await setupOwnerPin(pinInput.trim());
      if (!res.ok) setPinError(res.error || 'Kunde inte skapa PIN-kod.');
      else {
        setPinInput('');
        setPinConfirm('');
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinBusy(true);
    try {
      const res = await verifyOwnerPin(pinInput.trim());
      if (!res.ok) setPinError(res.error || 'Fel PIN-kod.');
      else setPinInput('');
    } finally {
      setPinBusy(false);
    }
  };

  // GATE 1: Must sign in with Google
  if (!firebaseUser) {
    return (
      <div className="max-w-md mx-auto px-4 md:px-8 py-14 pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#0B1220] text-white flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1220]">Ägarpanel</h1>
            <p className="mt-2 text-sm text-slate-600">
              För att skapa eller ange din PIN-kod måste du först logga in med ditt Google-konto.
              PIN-koden kontrolleras alltid säkert på servern.
            </p>
          </div>
          {googleAuthError && (
            <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs text-left space-y-2">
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
            onClick={signInGoogle}
            className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] transition-colors cursor-pointer"
          >
            Logga in med Google
          </button>
          <button
            type="button"
            onClick={() => signInGoogleRedirect()}
            className="w-full h-10 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] transition-colors cursor-pointer"
          >
            Problem med popup? Logga in via omdirigering
          </button>
        </div>
      </div>
    );
  }

  // GATE 2: Check owner Google account permission
  if (!isGoogleAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 md:px-8 py-14 pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-[#DC2626] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-extrabold text-[#0B1220]">Åtkomst begränsad</h1>
          <p className="text-sm text-slate-600">
            Du är inloggad som <strong>{firebaseUser.email}</strong>, men ägarpanelen kräver det registrerade ägarkontot för POSTPOSTEN.
          </p>
        </div>
      </div>
    );
  }

  // GATE 3: Server-side PIN setup or verification
  if (!ownerPinToken) {
    const isSetup = ownerPinStatus?.setupRequired === true;
    return (
      <div className="max-w-md mx-auto px-4 md:px-8 py-14 pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-[#0B1220] text-white flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1220]">
              {isSetup ? 'Skapa ägarens PIN-kod' : 'Lås upp ägarpanelen'}
            </h1>
            <p className="text-sm text-slate-600">
              Inloggad med Google som <strong>{firebaseUser.email}</strong>.
              {isSetup
                ? ' Välj en säker PIN-kod (4–12 tecken). Den krypteras och lagras endast på servern.'
                : ' Ange din PIN-kod för att låsa upp fullständig administration.'}
            </p>
          </div>

          <form onSubmit={isSetup ? handleSetupPin : handleVerifyPin} className="space-y-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">
                {isSetup ? 'Ny PIN-kod (4–12 tecken)' : 'PIN-kod'}
              </span>
              <input
                type="password"
                autoComplete="new-password"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••••"
                className="w-full h-12 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>

            {isSetup && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Bekräfta PIN-kod</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={pinConfirm}
                  onChange={(e) => setPinConfirm(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
            )}

            {pinError && (
              <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs">
                {pinError}
              </div>
            )}

            <button
              type="submit"
              disabled={pinBusy}
              className="w-full h-12 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 cursor-pointer"
            >
              {pinBusy ? 'Kontrollerar...' : isSetup ? 'Spara PIN-kod & öppna' : 'Verifiera PIN-kod'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#0B1220]">
            Ägarpanel
          </h1>
          <div className="mt-1 text-xs text-slate-500">
            Inloggad som {firebaseUser.email} · PIN-verifierad serversession
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reloadOwnerData}
            disabled={loadingData}
            className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#0B1220] hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Uppdatera
          </button>
          <button
            type="button"
            onClick={() => setShowAddPkg(true)}
            className="h-9 px-3.5 rounded-lg bg-[#0B1220] text-white text-xs font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nytt paket
          </button>
          <button
            type="button"
            onClick={lockOwnerPanel}
            className="h-9 px-3.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#DC2626] hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            Lås panel
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto max-w-full">
        {(
          [
            { id: 'overview', label: 'Översikt', icon: BarChart3 },
            { id: 'map', label: 'Karta & positioner', icon: MapIcon },
            { id: 'packages', label: `Paket (${ownerPackages.length})`, icon: Package },
            { id: 'people', label: 'Chaufförer & kunder', icon: Truck },
            { id: 'agents', label: `Ombud (${ownerApplications.filter((a) => a.status === 'Ny ansökan').length} nya)`, icon: Store },
            { id: 'themes', label: 'Teman', icon: Palette },
            { id: 'email', label: 'Mejl & Brevo', icon: Mail },
            { id: 'logs', label: 'Aktivitetslogg', icon: History },
          ] as { id: OwnerTab; label: string; icon: React.ElementType }[]
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'bg-white text-[#0B1220] shadow-sm' : 'text-slate-600 hover:text-[#0B1220]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Totalt paket', value: kpis.total, tone: 'text-[#0B1220]' },
              { label: 'Väntar godkänn.', value: kpis.pending, tone: 'text-[#0052CC]' },
              { label: 'Leveransproblem', value: kpis.problems, tone: 'text-[#DC2626]' },
              { label: 'Levererade', value: kpis.delivered, tone: 'text-emerald-700' },
              { label: 'Aktiva chaufförer', value: kpis.activeDrivers, tone: 'text-[#0B1220]' },
              { label: 'Nya ansökningar', value: kpis.newApps, tone: 'text-[#0052CC]' },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">{k.label}</div>
                <div className={`text-2xl font-extrabold tabular-nums mt-1 ${k.tone}`}>{k.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
              <h2 className="text-base font-bold text-[#0B1220] mb-4">Paketfördelning per status</h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="antal" fill="#0052CC" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-bold text-[#0B1220]">Senaste aktivitet</h2>
              {ownerLogs.length === 0 ? (
                <p className="text-sm text-slate-500">Inga händelser ännu.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {ownerLogs.slice(0, 6).map((lg) => (
                    <div key={lg.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B1220]">{lg.action}</span>
                        <span className="font-mono text-slate-400 tabular-nums">{formatDateSv(lg.createdAt)}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5">{lg.entityId} · {lg.details}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MAP & MANUAL POSITION TAB */}
      {tab === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAgentsOnMap}
                    onChange={(e) => setShowAgentsOnMap(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Visa ombud
                </label>
                <span aria-hidden="true">·</span>
                <span className="text-[#0052CC] font-semibold">Blå = Aktivt</span>
                <span className="text-[#DC2626] font-semibold">Röd = Problem</span>
                <span className="text-emerald-700 font-semibold">Grön = Levererat</span>
              </div>
              <button
                type="button"
                onClick={() => setPickMode((v) => !v)}
                className={`h-9 px-3.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  pickMode
                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                    : 'bg-white text-[#0B1220] border-slate-300 hover:border-[#0052CC]'
                }`}
              >
                {pickMode ? 'Avbryt kartval' : 'Välj position på karta'}
              </button>
            </div>
            <SwedenMap
              packages={ownerPackages}
              agents={ownerAgents}
              selectedPackageId={selectedPkg?.id}
              onSelectPackage={selectPackage}
              showAgents={showAgentsOnMap}
              pickMode={pickMode}
              pickedCoords={pickedCoords}
              onPickLocation={(lat, lng) => {
                setPickedCoords({ lat, lng });
                setPickMode(false);
              }}
              heightClass="h-[520px]"
            />
            <p className="text-xs text-slate-500">
              Kartan visar endast registrerade koordinater (OpenStreetMap). Ingen position hittar på GPS-data.
            </p>
          </div>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0B1220] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0052CC]" />
              Registrera / korrigera position
            </h2>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Välj paket</span>
              <select
                value={selectedPkg?.id || ''}
                onChange={(e) => {
                  const found = ownerPackages.find((p) => p.id === e.target.value);
                  if (found) selectPackage(found);
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono"
              >
                {ownerPackages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.trackingNumber} — {p.status}
                  </option>
                ))}
              </select>
            </label>

            {selectedPkg && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!pickedCoords || !posLabel.trim()) return;
                  await recordManualPosition(
                    selectedPkg,
                    pickedCoords.lat,
                    pickedCoords.lng,
                    posLabel.trim(),
                    posSource,
                    posNote.trim()
                  );
                  setPosNote('');
                }}
                className="space-y-3 text-xs"
              >
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                  <div className="font-semibold text-[#0B1220]">{selectedPkg.senderCity} → {selectedPkg.recipientCity}</div>
                  <div>Chaufför: {selectedPkg.assignedDriverName || 'Ej tilldelad'}</div>
                  <div>Nuvarande: {selectedPkg.lastLocationLabel}</div>
                  <div className="text-slate-500">Källa: {selectedPkg.lastPositionSource}</div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-slate-600">Latitud</span>
                    <input
                      type="number"
                      step="0.0001"
                      required
                      value={pickedCoords?.lat ?? ''}
                      onChange={(e) =>
                        setPickedCoords({ lat: Number(e.target.value), lng: pickedCoords?.lng ?? 18.0686 })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-600">Longitud</span>
                    <input
                      type="number"
                      step="0.0001"
                      required
                      value={pickedCoords?.lng ?? ''}
                      onChange={(e) =>
                        setPickedCoords({ lat: pickedCoords?.lat ?? 59.3293, lng: Number(e.target.value) })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-slate-600">Platsbeskrivning *</span>
                  <input
                    required
                    value={posLabel}
                    onChange={(e) => setPosLabel(e.target.value)}
                    placeholder="T.ex. Terminal Norrköping"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-600">Positionskälla</span>
                  <select
                    value={posSource}
                    onChange={(e) => setPosSource(e.target.value as PositionSource)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="Manuell registrering">Manuell registrering</option>
                    <option value="Senast kända position">Senast kända position</option>
                    <option value="GPS">GPS (endast verklig GPS)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-600">Notering</span>
                  <input
                    value={posNote}
                    onChange={(e) => setPosNote(e.target.value)}
                    placeholder="T.ex. skannat vid omlastning"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </label>

                <button
                  type="submit"
                  className="w-full h-10 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] cursor-pointer"
                >
                  Spara position
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* PACKAGES TAB */}
      {tab === 'packages' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={pkgSearch}
                onChange={(e) => setPkgSearch(e.target.value)}
                placeholder="Sök spårningsnummer, mottagare, avsändare eller ort..."
                className="w-full h-10 pl-9 pr-4 rounded-lg bg-white border border-slate-300 text-sm"
              />
            </div>
            <select
              value={pkgStatusFilter}
              onChange={(e) => setPkgStatusFilter(e.target.value)}
              className="h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm"
            >
              <option value="Alla">Alla statusar</option>
              <option value="Väntar">Väntar på godkännande</option>
              {PACKAGE_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={syncingTracking}
              onClick={async () => {
                setSyncingTracking(true);
                try {
                  await syncAllPublicTracking();
                } finally {
                  setSyncingTracking(false);
                }
              }}
              className="h-10 px-3.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingTracking ? 'animate-spin' : ''}`} />
              {syncingTracking ? 'Synkar...' : 'Synka spårning'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Spårning</th>
                    <th className="px-4 py-3 font-semibold">Rutt</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Chaufför</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPackages.map((pkg) => (
                    <tr
                      key={pkg.id}
                      onClick={() => selectPackage(pkg)}
                      className={`cursor-pointer transition-colors ${
                        selectedPkg?.id === pkg.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        {pkg.trackingNumber}
                        {pkg.approvalStatus === 'Väntar' && (
                          <div className="font-sans text-[11px] text-[#0052CC]">Väntar godkänn.</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {pkg.senderCity} → {pkg.recipientCity}
                      </td>
                      <td className={`px-4 py-3 text-xs font-bold whitespace-nowrap ${statusColorClass(pkg.status)}`}>
                        <span className="inline-flex items-center gap-1">
                          {pkg.status === 'Leveransproblem' && <AlertTriangle className="w-3.5 h-3.5" />}
                          {pkg.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {pkg.assignedDriverName || 'Ej tilldelad'}
                      </td>
                    </tr>
                  ))}
                  {filteredPackages.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                        Inga paket matchar filtret.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {selectedPkg && (
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="font-mono text-base font-bold text-[#0B1220] tabular-nums">
                      {selectedPkg.trackingNumber}
                    </div>
                    <div className="text-xs text-slate-500">
                      {selectedPkg.senderName} → {selectedPkg.recipientName}
                      {selectedPkg.shipmentType ? ` · ${selectedPkg.shipmentType}` : ''}
                    </div>
                    {(selectedPkg.recipientEmail || selectedPkg.recipientPhone || selectedPkg.senderEmail || selectedPkg.senderPhone) && (
                      <div className="text-[11px] text-slate-500 mt-1 space-y-0.5">
                        {(selectedPkg.recipientEmail || selectedPkg.recipientPhone) && (
                          <div>
                            Mottagare: {[selectedPkg.recipientPostalCode, selectedPkg.recipientCity, selectedPkg.recipientEmail, selectedPkg.recipientPhone].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {(selectedPkg.senderEmail || selectedPkg.senderPhone) && (
                          <div>
                            Avsändare: {[selectedPkg.senderPostalCode, selectedPkg.senderCity, selectedPkg.senderEmail, selectedPkg.senderPhone].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-xs font-semibold text-slate-600">{selectedPkg.approvalStatus}</span>
                    <button
                      type="button"
                      onClick={() => setLabelParcel(selectedPkg)}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-[#0B1220] hover:border-[#0052CC] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      Fraktsedel
                    </button>
                  </div>
                </div>

                {selectedPkg.approvalStatus === 'Väntar' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => approveOrRejectParcel(selectedPkg, 'Godkänd')}
                      className="flex-1 h-9 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Godkänn paket
                    </button>
                    <button
                      type="button"
                      onClick={() => approveOrRejectParcel(selectedPkg, 'Avslagen')}
                      className="flex-1 h-9 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Avslå
                    </button>
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Koppla till kundkonto</span>
                  <select
                    value={selectedPkg.customerId || ''}
                    onChange={(e) => {
                      const customer = ownerUsers.find((u) => u.uid === e.target.value);
                      if (customer) assignParcelToCustomer(selectedPkg, customer);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value={selectedPkg.customerId}>
                      {selectedPkg.customerEmail || selectedPkg.customerId}
                    </option>
                    {ownerUsers
                      .filter((u) => u.uid !== selectedPkg.customerId)
                      .map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Tilldela / byt chaufför</span>
                  <select
                    value={ownerDrivers.find((d) => d.email === selectedPkg.assignedDriverEmail)?.id || ''}
                    onChange={(e) => {
                      const drv = ownerDrivers.find((d) => d.id === e.target.value) || null;
                      assignDriverToParcel(selectedPkg, drv);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Ingen chaufför tilldelad</option>
                    {ownerDrivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} ({d.region})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-600">Status</span>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as PackageStatus)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      {PACKAGE_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-600">Plats</span>
                    <input
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Händelsekommentar</span>
                  <input
                    value={editComment}
                    onChange={(e) => setEditComment(e.target.value)}
                    placeholder="Skriv kommentar till spårning..."
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateParcelStatus(
                      selectedPkg,
                      editStatus,
                      editLocation || selectedPkg.lastLocationLabel,
                      editComment,
                      'Manuell registrering'
                    )
                  }
                  className="w-full h-10 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] cursor-pointer"
                >
                  Uppdatera status
                </button>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-500">Redigera paketinformation</div>
                  <input
                    value={editRecipientAddr}
                    onChange={(e) => setEditRecipientAddr(e.target.value)}
                    placeholder="Leveransadress"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={editWeight}
                      onChange={(e) => setEditWeight(e.target.value)}
                      placeholder="Vikt kg"
                      type="number"
                      step="0.1"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                    <input
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Beskrivning"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateParcelDetails(selectedPkg, {
                        recipientAddress: editRecipientAddr,
                        weightKg: Number(editWeight) || selectedPkg.weightKg,
                        description: editDesc,
                      })
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] cursor-pointer"
                  >
                    Spara ändringar
                  </button>
                </div>

                {/* Delete parcel (in-page two-step confirmation) */}
                <div className="pt-3 border-t border-slate-100">
                  {confirmDeletePkgId === selectedPkg.id ? (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 space-y-2">
                      <p className="text-xs font-medium text-[#DC2626]">
                        Ta bort <strong>{selectedPkg.trackingNumber}</strong> permanent?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteParcel(selectedPkg);
                            setConfirmDeletePkgId(null);
                            setSelectedPkgId(null);
                          }}
                          className="flex-1 h-8 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                        >
                          Ja, ta bort
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePkgId(null)}
                          className="flex-1 h-8 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Avbryt
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePkgId(selectedPkg.id)}
                      className="w-full h-9 rounded-lg border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Ta bort paket
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DRIVERS & CUSTOMERS TAB */}
      {tab === 'people' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0B1220]">Chaufförer ({ownerDrivers.length})</h2>
              <div className="divide-y divide-slate-100">
                {ownerDrivers.map((d) => (
                  <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-semibold text-[#0B1220]">{d.fullName}</div>
                      <div className="text-xs text-slate-500">{d.email} · {d.phone} · {d.region}</div>
                      <div className="text-xs text-slate-500">{d.vehicle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleDriverActive(d.id, !d.active)}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                        d.active
                          ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                          : 'border-slate-300 text-slate-600 bg-slate-50'
                      }`}
                    >
                      {d.active ? 'Aktiv' : 'Inaktiv'}
                    </button>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await addDriver({
                    fullName: drvName,
                    email: drvEmail,
                    phone: drvPhone,
                    vehicle: drvVehicle,
                    region: drvRegion,
                    active: true,
                  });
                  setDrvName('');
                  setDrvEmail('');
                  setDrvPhone('');
                  setDrvVehicle('');
                }}
                className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input required value={drvName} onChange={(e) => setDrvName(e.target.value)} placeholder="Namn *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                <input required type="email" value={drvEmail} onChange={(e) => setDrvEmail(e.target.value)} placeholder="Google e-post *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                <input required value={drvPhone} onChange={(e) => setDrvPhone(e.target.value)} placeholder="Telefon *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                <input required value={drvVehicle} onChange={(e) => setDrvVehicle(e.target.value)} placeholder="Fordon *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                <input value={drvRegion} onChange={(e) => setDrvRegion(e.target.value)} placeholder="Region" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                <button type="submit" className="h-10 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer">
                  Lägg till chaufför
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1220]">Registrerade konton ({ownerUsers.length})</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Välj ett konto och skriv in spårningsnummer för att lägga in ett paket i kundkontot.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {ownerUsers.map((u) => {
                const isLinking = linkCustomerUid === u.uid;
                return (
                  <div key={u.uid} className="py-3 space-y-2 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0B1220] truncate">{u.name}</div>
                        <div className="text-xs text-slate-500 truncate">{u.email} · Roll: {u.role}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLinkCustomerUid(isLinking ? null : u.uid);
                          setLinkTrackingInput('');
                          setLinkTrackingError(null);
                        }}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {isLinking ? 'Avbryt' : 'Lägg till paket'}
                      </button>
                    </div>
                    {isLinking && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setLinkTrackingError(null);
                          if (!linkTrackingInput.trim()) {
                            setLinkTrackingError('Skriv in ett spårningsnummer.');
                            return;
                          }
                          setLinkTrackingBusy(true);
                          try {
                            const res = await assignParcelToCustomerByTracking(linkTrackingInput, u);
                            if (!res.ok) {
                              setLinkTrackingError(res.error || 'Kunde inte lägga till paketet.');
                            } else {
                              setLinkTrackingInput('');
                              setLinkCustomerUid(null);
                            }
                          } finally {
                            setLinkTrackingBusy(false);
                          }
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2"
                      >
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600">
                            Spårningsnummer som ska läggas in i {u.email}
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              required
                              value={linkTrackingInput}
                              onChange={(e) => {
                                setLinkTrackingInput(e.target.value);
                                if (linkTrackingError) setLinkTrackingError(null);
                              }}
                              placeholder="PP-SE-2026-12345"
                              className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs font-mono uppercase placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                            />
                            <button
                              type="submit"
                              disabled={linkTrackingBusy}
                              className="h-9 px-3 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {linkTrackingBusy ? 'Lägger till...' : 'Lägg till'}
                            </button>
                          </div>
                        </label>
                        {linkTrackingError && (
                          <p className="text-[11px] text-[#DC2626]">{linkTrackingError}</p>
                        )}
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AGENTS & APPLICATIONS TAB */}
      {tab === 'agents' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0B1220]">Ombudsansökningar ({ownerApplications.length})</h2>
            {ownerApplications.length === 0 ? (
              <p className="text-sm text-slate-500">Inga ansökningar ännu.</p>
            ) : (
              <div className="divide-y divide-slate-200">
                {ownerApplications.map((a) => (
                  <div key={a.id} className="py-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0B1220]">{a.name}</div>
                        <div className="text-xs text-slate-500">
                          {a.applicantType} · {a.contactName} · {a.email} · {a.phone}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {a.address}, {a.postalCode} {a.city} · {a.openingHours}
                        </div>
                        {a.motivation && <p className="text-xs text-slate-600 mt-1">{a.motivation}</p>}
                      </div>
                      <span className="text-xs font-bold text-[#0052CC]">{a.status}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={appNotes[a.id] ?? a.ownerNote ?? ''}
                        onChange={(e) => setAppNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                        placeholder="Notering eller begärd komplettering..."
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => updateApplicationStatus(a, 'Godkänd', appNotes[a.id] || 'Godkänd')}
                        className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        Godkänn
                      </button>
                      <button
                        type="button"
                        onClick={() => updateApplicationStatus(a, 'Komplettering begärd', appNotes[a.id] || 'Skicka kompletterande uppgifter.')}
                        className="h-9 px-3 rounded-lg border border-[#0052CC] text-[#0052CC] text-xs font-semibold hover:bg-blue-50 cursor-pointer"
                      >
                        Begär komplettering
                      </button>
                      <button
                        type="button"
                        onClick={() => updateApplicationStatus(a, 'Avslagen', appNotes[a.id] || 'Avslagen')}
                        className="h-9 px-3 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Avslå
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0B1220]">Godkända paketombud ({ownerAgents.length})</h2>
            <div className="divide-y divide-slate-100">
              {ownerAgents.map((ag) => (
                <div key={ag.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-semibold text-[#0B1220]">{ag.name}</div>
                    <div className="text-xs text-slate-500">
                      {ag.address}, {ag.city} · {ag.openingHours}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={ag.status}
                      onChange={(e) => updateAgentStatus(ag.id, e.target.value as AgentStatus)}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="Aktiv">Aktiv</option>
                      <option value="Pausad">Pausad</option>
                      <option value="Stängd">Stängd</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteAgent(ag.id)}
                      className="h-8 px-2.5 rounded-lg text-xs text-[#DC2626] hover:bg-red-50 cursor-pointer"
                    >
                      Ta bort
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await addAgentManual({
                  name: agName,
                  businessType: agType,
                  address: agAddr,
                  postalCode: agPostal,
                  city: agCity,
                  openingHours: agHours,
                  capacity: 120,
                  status: 'Aktiv',
                });
                setAgName('');
                setAgAddr('');
                setAgPostal('');
              }}
              className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input required value={agName} onChange={(e) => setAgName(e.target.value)} placeholder="Ombudsnamn *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
              <select value={agType} onChange={(e) => setAgType(e.target.value as 'Företag' | 'Privatperson')} className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm">
                <option value="Företag">Företag</option>
                <option value="Privatperson">Privatperson</option>
              </select>
              <input required value={agAddr} onChange={(e) => setAgAddr(e.target.value)} placeholder="Adress *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
              <input value={agPostal} onChange={(e) => setAgPostal(e.target.value)} placeholder="Postnr" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
              <input required type="text" value={agCity} onChange={(e) => setAgCity(e.target.value)} placeholder="Ort *" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
              <button type="submit" className="h-10 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer">
                Lägg till ombud
              </button>
            </form>
          </div>
        </div>
      )}

      {/* LOGS TAB */}
      {tab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Tidpunkt</th>
                <th className="px-4 py-3 font-semibold">Händelse</th>
                <th className="px-4 py-3 font-semibold">Aktör</th>
                <th className="px-4 py-3 font-semibold">Objekt</th>
                <th className="px-4 py-3 font-semibold">Detaljer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {ownerLogs.map((lg) => (
                <tr key={lg.id}>
                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap text-slate-500">{formatDateSv(lg.createdAt)}</td>
                  <td className="px-4 py-3 font-semibold text-[#0B1220] whitespace-nowrap">{lg.action}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{lg.actorName} ({lg.actorRole})</td>
                  <td className="px-4 py-3 font-mono whitespace-nowrap">{lg.entityId}</td>
                  <td className="px-4 py-3 text-slate-600">{lg.details}</td>
                </tr>
              ))}
              {ownerLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Inga logghändelser registrerade ännu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* THEMES TAB */}
      {tab === 'themes' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0B1220]">Säsongs- & högtidsteman</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Starta Jultema, Vinter, Nyår eller andra teman direkt — ändringen syns omedelbart för alla besökare på mobil och dator.
                </p>
              </div>
              {siteTheme.themeId !== 'default' && (
                <button
                  type="button"
                  disabled={savingTheme}
                  onClick={async () => {
                    setSavingTheme(true);
                    try {
                      await updateSiteTheme({ themeId: 'default', bannerText: '' });
                      setCustomBannerDraft(null);
                    } finally {
                      setSavingTheme(false);
                    }
                  }}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Återställ till Standard
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SITE_THEME_OPTIONS.map((opt) => {
                const active = siteTheme.themeId === opt.id;
                const IconMap: Record<SiteThemeId, React.ElementType> = {
                  default: Palette,
                  christmas: Gift,
                  winter: Snowflake,
                  newyear: Sparkles,
                  easter: Flower2,
                  midsummer: Sun,
                  halloween: Flame,
                };
                const ThemeIcon = IconMap[opt.id];
                return (
                  <div
                    key={opt.id}
                    className={`rounded-2xl border p-4 space-y-3 transition-all ${
                      active
                        ? 'border-[#0052CC] bg-blue-50/40 ring-2 ring-[#0052CC]/20'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: opt.primaryColor }}
                        >
                          <ThemeIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-[#0B1220]">{opt.label}</div>
                          {opt.effectLabel && (
                            <div className="text-[11px] text-slate-500">Effekt: {opt.effectLabel}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-1">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-slate-200"
                          style={{ backgroundColor: opt.primaryColor }}
                          aria-hidden="true"
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-slate-200"
                          style={{ backgroundColor: opt.accentColor }}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-slate-600">{opt.description}</p>
                    <button
                      type="button"
                      disabled={savingTheme || active}
                      onClick={async () => {
                        setSavingTheme(true);
                        try {
                          await updateSiteTheme({ themeId: opt.id, bannerText: '' });
                          setCustomBannerDraft(null);
                        } finally {
                          setSavingTheme(false);
                        }
                      }}
                      className={`w-full h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white cursor-default'
                          : 'bg-[#0B1220] text-white hover:bg-[#0052CC]'
                      }`}
                    >
                      {active ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Aktivt just nu
                        </>
                      ) : (
                        `Aktivera ${opt.label}`
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={siteTheme.showEffects}
                    onChange={(e) => updateSiteTheme({ showEffects: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="block text-[#0B1220]">Visa effekter (snöfall / guldglitter)</strong>
                    <span className="text-xs text-slate-500">
                      Gäller Jultema, Vinter och Nyår. Döljs automatiskt vid utskrift av fraktsedel.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={siteTheme.showBanner}
                    onChange={(e) => updateSiteTheme({ showBanner: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    <strong className="block text-[#0B1220]">Visa hälsningsrad högst upp</strong>
                    <span className="text-xs text-slate-500">
                      Visar en smal färgad rad överst på sidan när ett högtidstema är aktivt.
                    </span>
                  </span>
                </label>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingTheme(true);
                  try {
                    await updateSiteTheme({
                      bannerText: customBannerDraft ?? siteTheme.bannerText ?? '',
                    });
                    setCustomBannerDraft(null);
                  } finally {
                    setSavingTheme(false);
                  }
                }}
                className="space-y-2"
              >
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600">
                    Egen hälsningstext (valfritt)
                  </span>
                  <input
                    maxLength={160}
                    value={customBannerDraft ?? siteTheme.bannerText ?? ''}
                    onChange={(e) => setCustomBannerDraft(e.target.value)}
                    placeholder={
                      SITE_THEME_OPTIONS.find((o) => o.id === siteTheme.themeId)?.defaultBanner ||
                      'Lämna tomt för temats standardtext'
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingTheme}
                  className="h-9 px-4 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] disabled:opacity-60 cursor-pointer"
                >
                  Spara hälsning
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* EMAIL & BREVO DIAGNOSTICS TAB */}
      {tab === 'email' && ownerPinToken && firebaseUser && (
        <OwnerEmailPanel
          getIdToken={() => firebaseUser.getIdToken()}
          ownerPinToken={ownerPinToken}
          defaultTestEmail={firebaseUser.email || ''}
        />
      )}

      {/* Add Manual Parcel Modal */}
      {showAddPkg && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1220]">Lägg till paket manuellt</h2>
              <button type="button" onClick={() => setShowAddPkg(false)} className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const targetCustomer = ownerUsers.find((u) => u.uid === newCustomerId);
                await createParcel(
                  {
                    senderName: newSenderName,
                    senderAddress: newSenderAddress,
                    senderCity: newSenderCity,
                    recipientName: newRecName,
                    recipientAddress: newRecAddress,
                    recipientCity: newRecCity,
                    weightKg: Number(newWeight) || 1,
                    serviceType: newService,
                    shipmentType: newShipmentType,
                    status: 'Godkänt',
                    approvalStatus: 'Godkänd',
                    assignedDriverId: newDriverId || undefined,
                    customerId: targetCustomer?.uid,
                    customerEmail: targetCustomer?.email,
                  },
                  true
                );
                setShowAddPkg(false);
                setNewSenderName('');
                setNewSenderAddress('');
                setNewRecName('');
                setNewRecAddress('');
                setNewCustomerId('');
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm"
            >
              <input required value={newSenderName} onChange={(e) => setNewSenderName(e.target.value)} placeholder="Avsändare *" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input required type="text" value={newSenderCity} onChange={(e) => setNewSenderCity(e.target.value)} placeholder="Avsändarort *" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input required value={newSenderAddress} onChange={(e) => setNewSenderAddress(e.target.value)} placeholder="Upphämtningsadress *" className="h-10 px-3 rounded-lg border border-slate-300 sm:col-span-2" />
              <input required value={newRecName} onChange={(e) => setNewRecName(e.target.value)} placeholder="Mottagare *" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input required type="text" value={newRecCity} onChange={(e) => setNewRecCity(e.target.value)} placeholder="Mottagarort *" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input required value={newRecAddress} onChange={(e) => setNewRecAddress(e.target.value)} placeholder="Leveransadress *" className="h-10 px-3 rounded-lg border border-slate-300 sm:col-span-2" />
              <input type="number" step="0.1" value={newWeight} onChange={(e) => setNewWeight(e.target.value)} placeholder="Vikt kg" className="h-10 px-3 rounded-lg border border-slate-300" />
              <select value={newShipmentType} onChange={(e) => setNewShipmentType(e.target.value as ShipmentType)} className="h-10 px-3 rounded-lg border border-slate-300 bg-white">
                <option value="Brev">Brev</option>
                <option value="Prioritet brev">Prioritet brev</option>
                <option value="Paket">Paket</option>
              </select>
              <select value={newService} onChange={(e) => setNewService(e.target.value as ServiceType)} className="h-10 px-3 rounded-lg border border-slate-300 bg-white sm:col-span-2">
                <option value="Standard">Standard</option>
                <option value="Express">Express</option>
                <option value="Ombudspaket">Ombudspaket</option>
                <option value="Hemleverans">Hemleverans</option>
              </select>
              <select value={newCustomerId} onChange={(e) => setNewCustomerId(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 bg-white sm:col-span-2">
                <option value="">Koppla till kundkonto (valfritt)</option>
                {ownerUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
              <select value={newDriverId} onChange={(e) => setNewDriverId(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 bg-white sm:col-span-2">
                <option value="">Tilldela chaufför (valfritt)</option>
                {ownerDrivers.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.region})</option>)}
              </select>
              <button type="submit" className="sm:col-span-2 h-11 rounded-xl bg-[#0052CC] text-white font-semibold hover:bg-[#003E99] cursor-pointer">
                Skapa paket
              </button>
            </form>
          </div>
        </div>
      )}
      <ShippingLabelModal parcel={labelParcel} onClose={() => setLabelParcel(null)} />
    </div>
  );
};
