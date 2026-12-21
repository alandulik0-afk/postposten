import React, { useCallback, useEffect, useState } from 'react';
import {
  Mail,
  RefreshCw,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Info,
} from 'lucide-react';

interface BrevoSenderInfo {
  email: string;
  name: string;
  active: boolean;
}

interface BrevoEventItem {
  date: string;
  email: string;
  event: string;
  subject: string;
  reason?: string;
}

interface EmailDiagnosticsResponse {
  configured: boolean;
  provider: 'brevo' | 'smtp' | 'resend' | null;
  fromEmail: string | null;
  fromDomain: string | null;
  isConsumerDomain: boolean;
  isSandbox: boolean;
  brevo?: {
    keyValid: boolean;
    keyError?: string;
    accountEmail?: string;
    planType?: string;
    credits?: number | null;
    sendersLoaded: boolean;
    sendersError?: string;
    senderMatched: boolean;
    senderActive: boolean;
    senders: BrevoSenderInfo[];
    eventsLoaded: boolean;
    eventsError?: string;
    events: BrevoEventItem[];
  };
}

interface OwnerEmailPanelProps {
  getIdToken: () => Promise<string>;
  ownerPinToken: string;
  defaultTestEmail: string;
}

function eventLabelSv(event: string): { label: string; cls: string } {
  switch (event) {
    case 'delivered':
      return { label: 'Levererat (enligt Brevo)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'opened':
    case 'uniqueOpened':
    case 'firstOpening':
      return { label: 'Öppnat', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'clicks':
      return { label: 'Klickat', cls: 'bg-blue-50 text-[#0052CC] border-blue-200' };
    case 'requests':
    case 'request':
      return { label: 'Mottaget av Brevo (väntar)', cls: 'bg-blue-50 text-[#0052CC] border-blue-200' };
    case 'deferred':
      return { label: 'Fördröjt (deferred)', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'softBounces':
    case 'softBounce':
      return { label: 'Mjuk studs (soft bounce)', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'hardBounces':
    case 'hardBounce':
      return { label: 'Hård studs (hard bounce)', cls: 'bg-red-50 text-[#DC2626] border-red-200' };
    case 'blocked':
      return { label: 'Blockerat', cls: 'bg-red-50 text-[#DC2626] border-red-200' };
    case 'spam':
      return { label: 'Rapporterat som spam', cls: 'bg-red-50 text-[#DC2626] border-red-200' };
    case 'invalid':
      return { label: 'Ogiltig adress', cls: 'bg-red-50 text-[#DC2626] border-red-200' };
    case 'error':
      return { label: 'Fel', cls: 'bg-red-50 text-[#DC2626] border-red-200' };
    default:
      return { label: event, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
}

export const OwnerEmailPanel: React.FC<OwnerEmailPanelProps> = ({
  getIdToken,
  ownerPinToken,
  defaultTestEmail,
}) => {
  const [diag, setDiag] = useState<EmailDiagnosticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [testTo, setTestTo] = useState(defaultTestEmail);
  const [sending, setSending] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    providerId?: string;
    statusCode?: number;
  } | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const resp = await fetch('/api/owner/email-diagnostics', {
        headers: {
          Authorization: `Bearer ${idToken}`,
          'x-owner-session': ownerPinToken,
        },
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        setError(data?.error || 'Kunde inte hämta mejldiagnos från servern.');
        setDiag(null);
        return;
      }
      setDiag(data as EmailDiagnosticsResponse);
    } catch {
      setError('Nätverksfel vid kontroll av mejlinställningar.');
      setDiag(null);
    } finally {
      setLoading(false);
    }
  }, [getIdToken, ownerPinToken]);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTo.trim()) return;
    setSending(true);
    setTestResult(null);
    try {
      const idToken = await getIdToken();
      const resp = await fetch('/api/owner/email-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'x-owner-session': ownerPinToken,
        },
        body: JSON.stringify({ to: testTo.trim() }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        setTestResult({
          ok: false,
          message: data?.error || 'Testutskicket misslyckades.',
        });
        return;
      }
      setTestResult({
        ok: Boolean(data.sent),
        message: data.message || (data.sent ? 'Mejltjänsten tog emot testmejlet.' : 'Testmejlet nekades.'),
        providerId: data.providerId,
        statusCode: data.statusCode,
      });
      // Refresh Brevo logs shortly after test send
      setTimeout(() => {
        void loadDiagnostics();
      }, 2500);
    } catch {
      setTestResult({ ok: false, message: 'Kunde inte nå servern för testmejl.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0B1220] flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#0052CC]" />
              Mejl & Brevo-diagnos
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Läser kontostatus, verifierade avsändare och riktiga leveransloggar direkt från Brevo.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDiagnostics}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1220] hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Hämtar...' : 'Uppdatera status & loggar'}
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {diag && (
          <div className="space-y-5">
            {/* Summary cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs font-medium text-slate-500">Aktiv mejltjänst</div>
                <div className="text-sm font-bold text-[#0B1220] uppercase">
                  {diag.provider || 'Ej konfigurerad'}
                </div>
                {diag.brevo && (
                  <div className="text-xs text-slate-600 flex items-center gap-1">
                    {diag.brevo.keyValid ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        API-nyckel giltig
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                        API-nyckel nekades
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs font-medium text-slate-500">Avsändare (EMAIL_FROM)</div>
                <div className="text-xs font-mono font-semibold text-[#0B1220] break-all">
                  {diag.fromEmail || 'Saknas'}
                </div>
                {diag.brevo && diag.brevo.sendersLoaded && (
                  <div className="text-xs text-slate-600 flex items-center gap-1">
                    {diag.brevo.senderMatched && diag.brevo.senderActive ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        Verifierad & aktiv i Brevo
                      </>
                    ) : diag.brevo.senderMatched ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        Finns i Brevo men inte aktiv
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                        Inte verifierad i Brevo!
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs font-medium text-slate-500">Brevo-krediter / plan</div>
                <div className="text-sm font-bold text-[#0B1220]">
                  {diag.brevo?.credits !== null && diag.brevo?.credits !== undefined
                    ? `${diag.brevo.credits} mejl kvar`
                    : diag.brevo?.planType || '—'}
                </div>
                {diag.brevo?.accountEmail && (
                  <div className="text-xs text-slate-500 truncate">{diag.brevo.accountEmail}</div>
                )}
              </div>
            </div>

            {/* Warnings */}
            {diag.brevo && !diag.brevo.keyValid && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900 flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">BREVO_API_KEY fungerar inte</div>
                  <p className="mt-0.5">{diag.brevo.keyError || 'Kontrollera att nyckeln börjar med xkeysib- under API Keys i Brevo.'}</p>
                </div>
              </div>
            )}

            {diag.brevo && diag.brevo.sendersLoaded && (!diag.brevo.senderMatched || !diag.brevo.senderActive) && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Avsändaradressen är inte aktiv i Brevo</div>
                  <p>
                    Lägg till och bekräfta <strong>{diag.fromEmail}</strong> under{' '}
                    <strong>Brevo → Settings → Senders & IP → Senders</strong>.
                  </p>
                  {diag.brevo.senders.length > 0 && (
                    <p>
                      Aktiva/registrerade avsändare i ditt Brevo-konto:{' '}
                      <span className="font-mono">
                        {diag.brevo.senders.map((s) => `${s.email} (${s.active ? 'aktiv' : 'inaktiv'})`).join(', ')}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {diag.isConsumerDomain && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Privat avsändardomän ({diag.fromDomain})</div>
                  <p>
                    Eftersom du skickar via Brevo från en <strong>{diag.fromDomain}</strong>-adress kan Gmail/Outlook
                    ändå filtrera mejlet till <strong>Skräppost</strong> eller <strong>Uppdateringar</strong>. För pålitlig
                    inkorgsleverans behöver du antingen verifiera en <strong>egen domän</strong> i Brevo eller skicka via
                    en riktig företagsadress.
                  </p>
                </div>
              </div>
            )}

            {/* Send test email */}
            <form onSubmit={handleSendTest} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="text-sm font-bold text-[#0B1220]">Skicka testmejl</div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="mottagare@exempel.se"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="h-10 px-4 rounded-lg bg-[#0052CC] text-white text-xs font-semibold hover:bg-[#003E99] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Skickar...' : 'Skicka testmejl'}
                </button>
              </div>
              {testResult && (
                <div
                  className={`rounded-lg border px-3 py-2.5 text-xs space-y-1 ${
                    testResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-[#DC2626]'
                  }`}
                >
                  <div className="font-semibold">{testResult.message}</div>
                  {testResult.providerId && (
                    <div className="font-mono text-[11px] opacity-80">ID: {testResult.providerId}</div>
                  )}
                </div>
              )}
            </form>

            {/* Real Brevo Events Log */}
            {diag.brevo && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0B1220] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-500" />
                    Senaste händelser direkt från Brevo
                  </h3>
                  {diag.brevo.eventsError && (
                    <span className="text-xs text-[#DC2626]">{diag.brevo.eventsError}</span>
                  )}
                </div>

                {diag.brevo.events.length === 0 ? (
                  <div className="border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                    Inga händelser hittades i Brevos transaktionslogg ännu. Skicka ett testmejl ovan och vänta några sekunder.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Tid</th>
                          <th className="px-3 py-2.5 font-semibold">Mottagare</th>
                          <th className="px-3 py-2.5 font-semibold">Status i Brevo</th>
                          <th className="px-3 py-2.5 font-semibold">Orsak / ämne</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {diag.brevo.events.map((ev, i) => {
                          const badge = eventLabelSv(ev.event);
                          return (
                            <tr key={`${ev.date}-${ev.email}-${ev.event}-${i}`}>
                              <td className="px-3 py-2.5 font-mono whitespace-nowrap text-slate-500">
                                {ev.date ? new Date(ev.date).toLocaleString('sv-SE') : '—'}
                              </td>
                              <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#0B1220]">
                                {ev.email}
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span className={`inline-block px-2 py-0.5 rounded-md border font-semibold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-slate-600 max-w-xs truncate" title={ev.reason || ev.subject}>
                                {ev.reason || ev.subject || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
