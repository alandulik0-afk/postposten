import React, { useState } from 'react';
import { Store, MapPin, Clock, CheckCircle2, Send } from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import { SwedenMap } from './SwedenMap';
import { HumanCheck } from './HumanCheck';

interface AgentsViewProps {
  onOpenAuth: () => void;
}

export const AgentsView: React.FC<AgentsViewProps> = ({ onOpenAuth }) => {
  const { publicAgents, firebaseUser, accountUnlocked, needsCodeSetup, submitAgentApplication } = usePostposten();
  const [tab, setTab] = useState<'list' | 'apply'>('list');

  const [applicantType, setApplicantType] = useState<'Företag' | 'Privatperson'>('Företag');
  const [name, setName] = useState('');
  const [orgNumber, setOrgNumber] = useState('');
  const [contactName, setContactName] = useState(firebaseUser?.displayName || '');
  const [email, setEmail] = useState(firebaseUser?.email || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [openingHours, setOpeningHours] = useState('Mån–Fre 09–19, Lör 10–16');
  const [spaceDescription, setSpaceDescription] = useState('');
  const [motivation, setMotivation] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [humanVerified, setHumanVerified] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [botError, setBotError] = useState<string | null>(null);

  const canSubmit = Boolean(firebaseUser && accountUnlocked);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      onOpenAuth();
      return;
    }
    if (honeypot.trim()) {
      setBotError('Ansökan blockerades av anti-bot-skyddet.');
      return;
    }
    if (!humanVerified) {
      setBotError('Bekräfta att du inte är en robot innan du skickar ansökan.');
      return;
    }
    setBotError(null);
    setSubmitting(true);
    try {
      await submitAgentApplication({
        applicantType,
        name,
        orgNumber: applicantType === 'Företag' ? orgNumber : undefined,
        contactName,
        email,
        phone,
        address,
        postalCode,
        city,
        openingHours,
        spaceDescription,
        motivation,
      });
      setHumanVerified(false);
      setHoneypot('');
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-10 space-y-6 pb-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#0B1220]">
            Paketombud
          </h1>
          <p className="mt-1.5 text-sm md:text-base text-slate-600">
            Hitta godkända ombud i Sverige eller ansök om att bli POSTPOSTEN-ombud som företag eller privatperson.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === 'list' ? 'bg-white text-[#0B1220] shadow-sm' : 'text-slate-600 hover:text-[#0B1220]'
            }`}
          >
            Hitta ombud ({publicAgents.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('apply')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === 'apply' ? 'bg-white text-[#0B1220] shadow-sm' : 'text-slate-600 hover:text-[#0B1220]'
            }`}
          >
            Ansök om att bli ombud
          </button>
        </div>
      </div>

      {tab === 'list' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
            {publicAgents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Inga aktiva paketombud registrerade ännu.
              </div>
            ) : (
              publicAgents.map((ag) => (
                <div key={ag.id} className="p-5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-[#0B1220]">{ag.name}</div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        ag.status === 'Aktiv' ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {ag.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {ag.businessType} · Kapacitet ca {ag.capacity ?? 100} paket
                  </div>
                  <div className="text-sm text-slate-700 flex items-center gap-1.5 pt-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0052CC] shrink-0" />
                    <span>
                      {ag.address}, {ag.postalCode} {ag.city}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{ag.openingHours}</span>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="lg:col-span-7">
            <SwedenMap
              packages={[]}
              agents={publicAgents}
              showAgents
              heightClass="h-[460px]"
            />
          </div>
        </div>
      ) : submitted ? (
        <div className="max-w-xl bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[#0B1220]">Tack för din ansökan</h2>
          <p className="text-sm text-slate-600">
            Din ansökan för <strong>{name}</strong> i {city} har registrerats och syns nu för granskning i ägarpanelen.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setName('');
              setAddress('');
              setMotivation('');
              setTab('list');
            }}
            className="h-10 px-5 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] cursor-pointer"
          >
            Tillbaka till ombud
          </button>
        </div>
      ) : (
        <form onSubmit={handleApply} className="max-w-3xl bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-6">
          {!canSubmit && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#003E99]">
              <span>
                {needsCodeSetup
                  ? 'Skapa din personliga kod för att kunna skicka in en ombudsansökan.'
                  : firebaseUser
                    ? 'Lås upp ditt konto med din personliga kod för att skicka ansökan.'
                    : 'Skapa konto med Google och välj din personliga kod för att skicka ansökan och följa status.'}
              </span>
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-8 px-3.5 rounded-lg bg-[#0052CC] text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {needsCodeSetup ? 'Skapa kod' : firebaseUser ? 'Ange kod' : 'Logga in / Skapa konto'}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            {(['Företag', 'Privatperson'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setApplicantType(t)}
                className={`h-10 px-4 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                  applicantType === t
                    ? 'bg-[#0B1220] text-white border-[#0B1220]'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-[#0052CC]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Store className="w-4 h-4" />
                  {t}
                </span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">
                {applicantType === 'Företag' ? 'Butiks- / företagsnamn *' : 'Namn på hemmaombud *'}
              </span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="T.ex. Kvartersbutiken AB"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            {applicantType === 'Företag' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Organisationsnummer</span>
                <input
                  value={orgNumber}
                  onChange={(e) => setOrgNumber(e.target.value)}
                  placeholder="559XXX-XXXX"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
            )}
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Kontaktperson *</span>
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">E-post *</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Telefon *</span>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Öppettider</span>
              <input
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-600">Gatuadress *</span>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Postnummer</span>
              <input
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Ort *</span>
              <input
                required
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="T.ex. Malmö"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">Beskrivning av förvaringsutrymme</span>
            <textarea
              rows={2}
              value={spaceDescription}
              onChange={(e) => setSpaceDescription(e.target.value)}
              placeholder="Låsbart rum, hyllmeter, tillgänglighet..."
              maxLength={400}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">Varför vill ni bli paketombud?</span>
            <textarea
              rows={2}
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              maxLength={500}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
            />
          </label>

          <HumanCheck
            verified={humanVerified}
            onVerifyChange={(ok) => {
              setHumanVerified(ok);
              if (ok) setBotError(null);
            }}
            honeypotValue={honeypot}
            onHoneypotChange={setHoneypot}
            idPrefix="agent-apply"
          />

          {botError && (
            <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-4 py-3 text-sm">
              {botError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !canSubmit || !humanVerified}
            className="h-11 px-6 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Skickar...' : 'Skicka ansökan'}
          </button>
        </form>
      )}
    </div>
  );
};
