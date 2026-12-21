import React, { useEffect, useMemo, useState } from 'react';
import { PackagePlus, CheckCircle2, ArrowRight, AlertCircle, Truck, Zap, Store, Home, Mail, Copy, Check, Printer, RotateCcw, Package } from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import { PageRoute, ParcelRecord, ServiceType, ShipmentType } from '../types/postposten';
import { ShippingLabelModal } from './ShippingLabelModal';
import { HumanCheck } from './HumanCheck';

const SHIPMENT_OPTIONS: {
  id: ShipmentType;
  title: string;
  subtitle: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'Brev',
    title: 'Brev',
    subtitle: 'Vanligt brev · 2–4 vardagar',
    icon: Mail,
  },
  {
    id: 'Prioritet brev',
    title: 'Prioritet brev',
    subtitle: 'Prioriterat brev · 1–2 vardagar',
    icon: Zap,
  },
  {
    id: 'Paket',
    title: 'Paket',
    subtitle: 'Spårbart paket · 1–3 vardagar',
    icon: Package,
  },
];

interface SendParcelViewProps {
  onNavigate: (r: PageRoute) => void;
  onTrackSubmit: (trackingNumber: string) => void;
  onOpenAuth: () => void;
  returnSource?: ParcelRecord | null;
  onClearReturn?: () => void;
}

const DELIVERY_OPTIONS: {
  id: ServiceType;
  title: string;
  subtitle: string;
  eta: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'Standard',
    title: 'Standard',
    subtitle: 'Trygg leverans mellan orter i Sverige',
    eta: '2–3 vardagar',
    icon: Truck,
  },
  {
    id: 'Express',
    title: 'Express',
    subtitle: 'Prioriterad transport och snabbast leverans',
    eta: 'Nästa vardag',
    icon: Zap,
  },
  {
    id: 'Ombudspaket',
    title: 'Ombudspaket',
    subtitle: 'Hämtas ut hos valt POSTPOSTEN-ombud',
    eta: '1–3 vardagar',
    icon: Store,
  },
  {
    id: 'Hemleverans',
    title: 'Hemleverans',
    subtitle: 'Levereras direkt till mottagarens dörr',
    eta: '1–3 vardagar',
    icon: Home,
  },
];

export const SendParcelView: React.FC<SendParcelViewProps> = ({
  onNavigate,
  onTrackSubmit,
  onOpenAuth,
  returnSource,
  onClearReturn,
}) => {
  const { firebaseUser, accountUnlocked, profile, publicAgents, createParcel } = usePostposten();
  const isReady = Boolean(firebaseUser && accountUnlocked);

  // 01. Mottagare (leverans)
  const [recipientName, setRecipientName] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [recipientPostalCode, setRecipientPostalCode] = useState('');
  const [recipientCity, setRecipientCity] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');

  // 02. Välj försändelsetyp, leveranssätt & paketuppgifter
  const [shipmentType, setShipmentType] = useState<ShipmentType>('Paket');
  const [serviceType, setServiceType] = useState<ServiceType>('Standard');
  const [agentId, setAgentId] = useState('');
  const [weightKg, setWeightKg] = useState('2.0');
  const [dimensions, setDimensions] = useState('35 × 25 × 15 cm');
  const [description, setDescription] = useState('');

  // 03. Avsändare (upphämtning)
  const [senderName, setSenderName] = useState(profile?.name || firebaseUser?.displayName || '');
  const [senderAddress, setSenderAddress] = useState('');
  const [senderPostalCode, setSenderPostalCode] = useState('');
  const [senderCity, setSenderCity] = useState('');
  const [senderEmail, setSenderEmail] = useState(profile?.email || firebaseUser?.email || '');
  const [senderPhone, setSenderPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ParcelRecord | null>(null);
  const [labelParcel, setLabelParcel] = useState<ParcelRecord | null>(null);
  const [isReturnMode, setIsReturnMode] = useState(false);
  const [returnRefNumber, setReturnRefNumber] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [humanVerified, setHumanVerified] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [emailStatus, setEmailStatus] = useState<{
    loading: boolean;
    sent: boolean;
    configured: boolean;
    deliveryWarning?: boolean;
    trackingUrl: string;
    mailtoUrl?: string;
    message: string;
  } | null>(null);

  const applyReturnFromParcel = (pkg: ParcelRecord) => {
    setCreated(null);
    setEmailStatus(null);
    setCopiedLink(false);
    setError(null);
    // Swap: original sender/company becomes the new recipient, original recipient becomes sender
    setRecipientName(pkg.senderName || '');
    setRecipientAddress(pkg.senderAddress || '');
    setRecipientPostalCode(pkg.senderPostalCode || '');
    setRecipientCity(pkg.senderCity || '');
    setRecipientEmail(pkg.senderEmail || '');
    setRecipientPhone(pkg.senderPhone || '');

    setSenderName(pkg.recipientName || profile?.name || firebaseUser?.displayName || '');
    setSenderAddress(pkg.recipientAddress || '');
    setSenderPostalCode(pkg.recipientPostalCode || '');
    setSenderCity(pkg.recipientCity || '');
    setSenderEmail(pkg.recipientEmail || profile?.email || firebaseUser?.email || '');
    setSenderPhone(pkg.recipientPhone || '');

    setShipmentType(pkg.shipmentType || 'Paket');
    setServiceType(pkg.serviceType || 'Standard');
    setWeightKg(typeof pkg.weightKg === 'number' ? String(pkg.weightKg) : '2.0');
    setDimensions(pkg.dimensions || '35 × 25 × 15 cm');
    setDescription(`Retur av ${pkg.trackingNumber}`);
    setIsReturnMode(true);
    setReturnRefNumber(pkg.trackingNumber);
  };

  useEffect(() => {
    if (returnSource) {
      applyReturnFromParcel(returnSource);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnSource?.id]);

  const sortedActiveAgents = useMemo(() => {
    const cityNorm = recipientCity.trim().toLowerCase();
    return publicAgents
      .filter((a) => a.status === 'Aktiv')
      .sort((a, b) => {
        const aMatch = cityNorm && a.city.trim().toLowerCase() === cityNorm ? 0 : 1;
        const bMatch = cityNorm && b.city.trim().toLowerCase() === cityNorm ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return a.name.localeCompare(b.name, 'sv');
      });
  }, [publicAgents, recipientCity]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (
      !recipientName.trim() ||
      !recipientAddress.trim() ||
      !recipientPostalCode.trim() ||
      !recipientCity.trim() ||
      !recipientEmail.trim() ||
      !recipientPhone.trim()
    ) {
      setError('Fyll i mottagarens namn, gatuadress, postnummer, ort, e-post och telefonnummer.');
      return;
    }
    if (
      !senderName.trim() ||
      !senderAddress.trim() ||
      !senderPostalCode.trim() ||
      !senderCity.trim() ||
      !senderEmail.trim() ||
      !senderPhone.trim()
    ) {
      setError('Fyll i avsändarens namn, gatuadress, postnummer, ort, e-post och telefonnummer.');
      return;
    }
    if (honeypot.trim()) {
      setError('Begäran blockerades av anti-bot-skyddet.');
      return;
    }
    if (!humanVerified) {
      setError('Bekräfta att du inte är en robot innan du registrerar paketet.');
      return;
    }
    setSubmitting(true);
    try {
      const pkg = await createParcel({
        recipientName: recipientName.trim(),
        recipientEmail: recipientEmail.trim(),
        recipientPhone: recipientPhone.trim(),
        recipientAddress: recipientAddress.trim(),
        recipientPostalCode: recipientPostalCode.trim(),
        recipientCity,
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        senderPhone: senderPhone.trim(),
        senderAddress: senderAddress.trim(),
        senderPostalCode: senderPostalCode.trim(),
        senderCity,
        weightKg: Number(weightKg) || 1,
        dimensions: dimensions.trim(),
        serviceType,
        shipmentType,
        agentId: serviceType === 'Ombudspaket' && agentId ? agentId : undefined,
        description: description.trim(),
      });
      setCreated(pkg);
      const fallbackUrl = `${window.location.origin}/?spara=${encodeURIComponent(pkg.trackingNumber)}`;
      const fallbackSubject = `Ditt paket från ${pkg.senderName} är på väg (${pkg.trackingNumber})`;
      const fallbackBody = `Hej ${pkg.recipientName}!\n\n${pkg.senderName} har registrerat ett paket till dig via POSTPOSTEN.\nSpårningsnummer: ${pkg.trackingNumber}\n\nSpåra ditt paket här:\n${fallbackUrl}`;
      const fallbackMailto = `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(fallbackSubject)}&body=${encodeURIComponent(fallbackBody)}`;

      setEmailStatus({
        loading: true,
        sent: false,
        configured: false,
        trackingUrl: fallbackUrl,
        mailtoUrl: fallbackMailto,
        message: `Förbereder mejl med spårningslänk till ${recipientEmail.trim()}...`,
      });

      try {
        const idToken = firebaseUser ? await firebaseUser.getIdToken() : '';
        const resp = await fetch('/api/parcels/notify-recipient', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            trackingNumber: pkg.trackingNumber,
            recipientEmail: recipientEmail.trim(),
            recipientName: recipientName.trim(),
            senderName: senderName.trim(),
            originCity: senderCity,
            destinationCity: recipientCity,
            serviceType,
            website: honeypot,
          }),
        });
        const data = (await resp.json().catch(() => null)) as {
          sent?: boolean;
          configured?: boolean;
          deliveryWarning?: boolean;
          trackingUrl?: string;
          mailtoUrl?: string;
          message?: string;
          error?: string;
        } | null;

        if (!resp.ok || !data) {
          setEmailStatus({
            loading: false,
            sent: false,
            configured: false,
            trackingUrl: fallbackUrl,
            mailtoUrl: fallbackMailto,
            message:
              data?.error ||
              'Kunde inte skicka mejl automatiskt just nu. Använd knapparna nedan för att skicka spårningslänken.',
          });
        } else {
          setEmailStatus({
            loading: false,
            sent: Boolean(data.sent),
            configured: Boolean(data.configured),
            deliveryWarning: Boolean(data.deliveryWarning),
            trackingUrl: data.trackingUrl || fallbackUrl,
            mailtoUrl: data.mailtoUrl || fallbackMailto,
            message:
              data.message ||
              (data.sent
                ? `Mejl skickades till mejltjänsten för ${recipientEmail.trim()}. Kontrollera även skräppost.`
                : 'Skicka spårningslänken manuellt med knapparna nedan.'),
          });
        }
      } catch {
        setEmailStatus({
          loading: false,
          sent: false,
          configured: false,
          trackingUrl: fallbackUrl,
          mailtoUrl: fallbackMailto,
          message:
            'Kunde inte nå mejltjänsten just nu. Du kan kopiera eller skicka spårningslänken manuellt nedan.',
        });
      }
    } catch {
      setError('Kunde inte registrera paketet. Kontrollera din inloggning och försök igen.');
    } finally {
      setSubmitting(false);
    }
  };

  if (created) {
    return (
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-12 pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1220]">
              Paketet är registrerat
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Ditt paket inväntar nu godkännande i ägarpanelen. Spara spårningsnumret nedan.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Unikt spårningsnummer</div>
            <div className="font-mono text-2xl font-semibold text-[#0052CC] tabular-nums mt-1">
              {created.trackingNumber}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {created.senderCity} → {created.recipientCity} · {created.shipmentType || 'Paket'} · {created.serviceType}
            </div>
          </div>

          {emailStatus && (
            <div
              className={`text-left rounded-xl border p-4 space-y-3 ${
                emailStatus.sent && !emailStatus.deliveryWarning
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : emailStatus.loading
                    ? 'bg-blue-50/70 border-blue-200 text-[#0B1220]'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5 text-sm">
                <Mail
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    emailStatus.sent && !emailStatus.deliveryWarning
                      ? 'text-emerald-700'
                      : emailStatus.loading
                        ? 'text-[#0052CC]'
                        : 'text-amber-700'
                  }`}
                />
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold">
                    {emailStatus.loading
                      ? 'Skickar e-post till mottagaren...'
                      : emailStatus.sent && emailStatus.deliveryWarning
                        ? `Mejl mottaget av mejltjänsten för ${created.recipientEmail} — kontrollera leveransen`
                        : emailStatus.sent
                          ? `Mejl skickat till ${created.recipientEmail} (inkorgen garanteras ej)`
                          : `Kunde inte skicka mejl automatiskt till ${created.recipientEmail}`}
                  </div>
                  <p className="text-xs text-slate-700">{emailStatus.message}</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 font-mono text-[11px] text-slate-700 break-all">
                {emailStatus.trackingUrl}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(emailStatus.trackingUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    } catch {
                      setCopiedLink(false);
                    }
                  }}
                  className="h-9 px-3.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#0B1220] hover:border-[#0052CC] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Kopierad!' : 'Kopiera spårningslänk'}
                </button>
                {emailStatus.mailtoUrl && (!emailStatus.sent || emailStatus.deliveryWarning) && (
                  <a
                    href={emailStatus.mailtoUrl}
                    className="h-9 px-3.5 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Öppna färdigt mejl
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 justify-center pt-2">
            <button
              type="button"
              onClick={() => setLabelParcel(created)}
              className="h-11 px-5 rounded-xl bg-[#0B1220] text-white text-sm font-semibold hover:bg-slate-800 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Skriv ut fraktsedel
            </button>
            <button
              type="button"
              onClick={() => applyReturnFromParcel(created)}
              className="h-11 px-5 rounded-xl bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:border-[#0052CC] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Skicka retur till samma företag
            </button>
            <button
              type="button"
              onClick={() => onTrackSubmit(created.trackingNumber)}
              className="h-11 px-6 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Öppna spårningssida
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreated(null);
                setEmailStatus(null);
                setCopiedLink(false);
                setIsReturnMode(false);
                setReturnRefNumber(null);
                onClearReturn?.();
                setRecipientName('');
                setRecipientAddress('');
                setRecipientPostalCode('');
                setRecipientEmail('');
                setRecipientPhone('');
                setDescription('');
                setHumanVerified(false);
                setHoneypot('');
              }}
              className="h-11 px-5 rounded-xl bg-white border border-slate-300 text-[#0B1220] text-sm font-semibold hover:border-[#0052CC] cursor-pointer"
            >
              Registrera ett till paket
            </button>
            <button
              type="button"
              onClick={() => onNavigate('customer')}
              className="h-11 px-5 rounded-xl text-sm font-semibold text-slate-600 hover:text-[#0B1220] cursor-pointer"
            >
              Mina paket
            </button>
          </div>
        </div>
        <ShippingLabelModal parcel={labelParcel} onClose={() => setLabelParcel(null)} />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-6 pb-24">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#0B1220]">
          {isReturnMode ? 'Skicka returpaket' : 'Skicka paket'}
        </h1>
        <p className="mt-2 text-sm md:text-base text-slate-600">
          {isReturnMode
            ? 'Mottagare och avsändare har vänts automatiskt så att paketet går tillbaka till samma företag. Kontrollera uppgifterna och registrera för att få spårningsnummer och fraktsedel.'
            : 'Fyll först i mottagarens uppgifter, välj leveranssätt och ange sedan avsändarens uppgifter för att få ditt unika spårningsnummer.'}
        </p>
      </div>

      {isReturnMode && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#003E99]">
          <div className="flex items-start gap-2.5">
            <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Retur av paket <strong>{returnRefNumber}</strong> — adresserna är förifyllda tillbaka till <strong>{recipientName || 'företaget'}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsReturnMode(false);
              setReturnRefNumber(null);
              setDescription('');
              onClearReturn?.();
            }}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Skicka vanligt paket istället
          </button>
        </div>
      )}

      {!isReady && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#0052CC] shrink-0 mt-0.5" />
            <div className="text-sm">
              <div className="font-bold text-[#0B1220]">Logga in för att skicka paket</div>
              <div className="text-slate-600 mt-0.5">
                Skapa konto med Google och välj din personliga kod, eller logga in med din befintliga kod.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="h-10 px-5 rounded-lg bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Logga in
          </button>
        </div>
      )}

      {isReady && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-8">
          {/* 01. Mottagare */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#0B1220] border-b border-slate-100 pb-2">
              01. Mottagarens uppgifter
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-600">Mottagarens namn *</span>
                <input
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="För- och efternamn"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-600">Gatuadress *</span>
                <input
                  required
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  placeholder="T.ex. Kungsportsavenyen 21"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Postnummer *</span>
                <input
                  required
                  value={recipientPostalCode}
                  onChange={(e) => setRecipientPostalCode(e.target.value)}
                  placeholder="411 36"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Ort *</span>
                <input
                  required
                  type="text"
                  value={recipientCity}
                  onChange={(e) => setRecipientCity(e.target.value)}
                  placeholder="T.ex. Göteborg"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">E-post *</span>
                <input
                  required
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="mottagare@exempel.se"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Telefonnummer *</span>
                <input
                  required
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="070-987 65 43"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
            </div>
          </div>

          {/* 02. Välj försändelsetyp & leveransalternativ */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#0B1220] border-b border-slate-100 pb-2">
              02. Välj typ & leveranssätt
            </h2>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600">Försändelsetyp</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Välj försändelsetyp">
                {SHIPMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = shipmentType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setShipmentType(opt.id)}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                        selected
                          ? 'border-[#0052CC] bg-blue-50/60 ring-2 ring-[#0052CC]/20'
                          : 'border-slate-200 bg-white hover:border-[#0052CC]/50'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          selected ? 'bg-[#0052CC] text-white' : 'bg-slate-100 text-[#0B1220]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0B1220]">{opt.title}</div>
                        <div className="text-[11px] text-slate-600">{opt.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="text-xs font-medium text-slate-600 pt-1">Leveranssätt</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Välj leveranssätt">
              {DELIVERY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = serviceType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setServiceType(opt.id)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                      selected
                        ? 'border-[#0052CC] bg-blue-50/60 ring-2 ring-[#0052CC]/20'
                        : 'border-slate-200 bg-white hover:border-[#0052CC]/50'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                        selected ? 'bg-[#0052CC] text-white' : 'bg-slate-100 text-[#0B1220]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0B1220]">{opt.title}</span>
                        <span className="text-xs font-semibold text-[#0052CC] whitespace-nowrap">{opt.eta}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{opt.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {serviceType === 'Ombudspaket' && (
              <div className="space-y-2 pt-1">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Välj paketombud</span>
                  {sortedActiveAgents.length === 0 ? (
                    <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
                      Inga aktiva ombud finns registrerade ännu — ägaren kan tilldela ombud vid godkännande.
                    </div>
                  ) : (
                    <select
                      value={agentId}
                      onChange={(e) => setAgentId(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                    >
                      <option value="">Välj ombud (valfritt)</option>
                      {sortedActiveAgents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} — {a.address}, {a.city}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Vikt (kg)</span>
                <input
                  type="number"
                  min="0.1"
                  max="500"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Mått (L × B × H)</span>
                <input
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  placeholder="35 × 25 × 15 cm"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Innehåll / notering till chaufför</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="T.ex. böcker, ömtåligt eller portkod..."
                maxLength={400}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
              />
            </label>
          </div>

          {/* 03. Avsändare (skickarens uppgifter) */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#0B1220] border-b border-slate-100 pb-2">
              03. Skickarens uppgifter (avsändare)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-600">Avsändarens namn *</span>
                <input
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="För- och efternamn eller företag"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-600">Gatuadress *</span>
                <input
                  required
                  value={senderAddress}
                  onChange={(e) => setSenderAddress(e.target.value)}
                  placeholder="T.ex. Sveavägen 88"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Postnummer *</span>
                <input
                  required
                  value={senderPostalCode}
                  onChange={(e) => setSenderPostalCode(e.target.value)}
                  placeholder="113 59"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Ort *</span>
                <input
                  required
                  type="text"
                  value={senderCity}
                  onChange={(e) => setSenderCity(e.target.value)}
                  placeholder="T.ex. Stockholm"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">E-post *</span>
                <input
                  required
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="din@epost.se"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Telefonnummer *</span>
                <input
                  required
                  type="tel"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="070-123 45 67"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC]"
                />
              </label>
            </div>
          </div>

          <HumanCheck
            verified={humanVerified}
            onVerifyChange={(ok) => {
              setHumanVerified(ok);
              if (ok) setError(null);
            }}
            honeypotValue={honeypot}
            onHoneypotChange={setHoneypot}
            idPrefix="send-parcel"
          />

          {error && (
            <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-4 py-3 text-sm">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Skyddat med anti-bot-kontroll. Betalning och extern fraktsedels-API kräver integration innan skarpa paket kan skickas.
            </p>
            <button
              type="submit"
              disabled={submitting || !humanVerified}
              className="h-12 px-7 rounded-xl bg-[#0052CC] text-white text-sm font-semibold hover:bg-[#003E99] disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4" />
              {submitting ? 'Registrerar...' : 'Registrera paket'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
