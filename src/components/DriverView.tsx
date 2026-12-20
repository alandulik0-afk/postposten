import React, { useState } from 'react';
import { Truck, MapPin, Phone, CheckCircle2, LogOut, Lock, AlertTriangle } from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import { SwedenMap } from './SwedenMap';
import {
  PACKAGE_STATUSES,
  PackageStatus,
  ParcelRecord,
  PositionSource,
  formatDateSv,
  statusColorClass,
} from '../types/postposten';

interface DriverViewProps {
  onOpenAuth: () => void;
}

export const DriverView: React.FC<DriverViewProps> = ({ onOpenAuth }) => {
  const {
    firebaseUser,
    accountUnlocked,
    needsCodeSetup,
    lockAccount,
    logoutAll,
    driverPackages,
    updateParcelStatus,
  } = usePostposten();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<PackageStatus>('Ute för leverans');
  const [locationLabel, setLocationLabel] = useState('');
  const [source, setSource] = useState<PositionSource>('Manuell registrering');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const isDriverActive = Boolean(firebaseUser && accountUnlocked);
  const selectedPkg: ParcelRecord | null =
    driverPackages.find((p) => p.id === selectedId) || driverPackages[0] || null;

  const handleSelect = (pkg: ParcelRecord) => {
    setSelectedId(pkg.id);
    setNewStatus(pkg.status);
    setLocationLabel(pkg.lastLocationLabel);
    setSource(pkg.lastPositionSource);
    setComment('');
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg || saving) return;
    setSaving(true);
    try {
      await updateParcelStatus(
        selectedPkg,
        newStatus,
        locationLabel.trim() || selectedPkg.lastLocationLabel,
        comment.trim(),
        source
      );
      setComment('');
    } finally {
      setSaving(false);
    }
  };

  if (!isDriverActive) {
    return (
      <div className="max-w-xl mx-auto px-4 md:px-8 py-12 pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#0052CC] flex items-center justify-center mx-auto">
            {firebaseUser ? <Lock className="w-6 h-6" /> : <Truck className="w-6 h-6" />}
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1220]">Chaufförspanel</h1>
            <p className="text-sm text-slate-600">
              {needsCodeSetup
                ? 'Välj din personliga kod för att slutföra kontot och komma åt dina tilldelade paket.'
                : firebaseUser
                  ? 'Ange din personliga kod för att låsa upp chaufförspanelen.'
                  : 'Varje chaufför har ett eget konto. Skapa konto med Google och välj din personliga kod, eller logga in med din kod för att se tilldelade paket.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full h-11 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
          >
            {needsCodeSetup
              ? 'Skapa personlig kod'
              : firebaseUser
                ? 'Ange kod'
                : 'Logga in / Skapa konto'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-6 pb-24">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#0B1220]">
            Chaufförspanel
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span>{firebaseUser?.email}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{driverPackages.length} tilldelade paket</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={lockAccount}
            className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-sm font-semibold text-[#0B1220] hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Lås
          </button>
          <button
            type="button"
            onClick={logoutAll}
            className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-sm font-semibold text-[#0B1220] hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logga ut
          </button>
        </div>
      </div>

      {driverPackages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Truck className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-base font-bold text-[#0B1220]">Inga tilldelade paket</div>
          <p className="text-sm text-slate-600">
            När ägaren tilldelar paket till din chaufförse-post visas de automatiskt här.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Assigned parcels list */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              Dina tilldelade försändelser
            </div>
            {driverPackages.map((pkg) => {
              const active = selectedPkg?.id === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => handleSelect(pkg)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#0B1220] tabular-nums">
                      {pkg.trackingNumber}
                    </span>
                    <span className={`text-xs font-bold inline-flex items-center gap-1 ${statusColorClass(pkg.status)}`}>
                      {pkg.status === 'Leveransproblem' && <AlertTriangle className="w-3.5 h-3.5" />}
                      {pkg.status}
                    </span>
                  </div>
                  <div className="text-sm text-slate-800 mt-1">
                    {pkg.recipientName} · {pkg.recipientCity}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    Hämta: {pkg.senderAddress}, {pkg.senderCity}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    Leverera: {pkg.recipientAddress}, {pkg.recipientCity}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail + Map + Status update */}
          {selectedPkg && (
            <div className="lg:col-span-7 space-y-6">
              <SwedenMap
                packages={driverPackages}
                selectedPackageId={selectedPkg.id}
                onSelectPackage={handleSelect}
                heightClass="h-[300px]"
              />

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="font-mono text-lg font-bold text-[#0B1220] tabular-nums">
                      {selectedPkg.trackingNumber}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Uppdaterad: {formatDateSv(selectedPkg.updatedAt)} · Vikt: {selectedPkg.weightKg ?? '—'} kg · {selectedPkg.dimensions || 'Standard'}
                    </div>
                  </div>
                  <span className={`text-sm font-bold ${statusColorClass(selectedPkg.status)}`}>
                    {selectedPkg.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                    <div className="text-xs font-semibold text-[#0052CC]">Upphämtningsplats</div>
                    <div className="font-bold text-[#0B1220]">{selectedPkg.senderName}</div>
                    <div className="text-slate-700">{selectedPkg.senderAddress}</div>
                    <div className="text-slate-600">
                      {selectedPkg.senderPostalCode} {selectedPkg.senderCity}
                    </div>
                    {selectedPkg.senderEmail && (
                      <div className="text-xs text-slate-500 break-all">{selectedPkg.senderEmail}</div>
                    )}
                    {selectedPkg.senderPhone && (
                      <div className="text-xs text-slate-500 inline-flex items-center gap-1 pt-1">
                        <Phone className="w-3.5 h-3.5" />
                        {selectedPkg.senderPhone}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                    <div className="text-xs font-semibold text-[#0B1220]">Leveransadress</div>
                    <div className="font-bold text-[#0B1220]">{selectedPkg.recipientName}</div>
                    <div className="text-slate-700">{selectedPkg.recipientAddress}</div>
                    <div className="text-slate-600">
                      {selectedPkg.recipientPostalCode} {selectedPkg.recipientCity}
                    </div>
                    {selectedPkg.recipientEmail && (
                      <div className="text-xs text-slate-500 break-all">{selectedPkg.recipientEmail}</div>
                    )}
                    {selectedPkg.recipientPhone && (
                      <div className="text-xs text-slate-500 inline-flex items-center gap-1 pt-1">
                        <Phone className="w-3.5 h-3.5" />
                        {selectedPkg.recipientPhone}
                      </div>
                    )}
                  </div>
                </div>

                {selectedPkg.description && (
                  <div className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3.5 py-2.5 border border-slate-200">
                    <strong>Innehåll / notering:</strong> {selectedPkg.description}
                  </div>
                )}

                <form onSubmit={handleUpdate} className="space-y-4 pt-2 border-t border-slate-100">
                  <h2 className="text-base font-bold text-[#0B1220]">Uppdatera status och leveranskommentar</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600">Ny status</span>
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value as PackageStatus)}
                        className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                      >
                        {PACKAGE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600">Positionskälla</span>
                      <select
                        value={source}
                        onChange={(e) => setSource(e.target.value as PositionSource)}
                        className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                      >
                        <option value="Manuell registrering">Manuell registrering</option>
                        <option value="Senast kända position">Senast kända position</option>
                        <option value="GPS">GPS (endast om verklig GPS finns)</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-600 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      Aktuell plats
                    </span>
                    <input
                      value={locationLabel}
                      onChange={(e) => setLocationLabel(e.target.value)}
                      placeholder={selectedPkg.lastLocationLabel}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-600">Kommentar om leveransen</span>
                    <textarea
                      rows={2}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="T.ex. lämnat vid dörr, portkod saknas eller kvitterat hos ombud..."
                      maxLength={500}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-11 px-6 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {saving ? 'Sparar...' : 'Spara uppdatering'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
