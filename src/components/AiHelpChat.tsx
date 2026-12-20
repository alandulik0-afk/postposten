import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X, Send, Loader2, Sparkles } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'Hur spårar jag ett paket?',
  'Hur skapar jag konto och loggar in med kod?',
  'Hur fungerar ägarpanelens PIN-kod?',
  'Hur blir jag paketombud?',
];

export const AiHelpChat: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hej! Jag är POSTPOSTENs AI-hjälp. Fråga mig om paketspårning, att skicka paket, konto med Google och personlig kod, ägarpanelen eller paketombud.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const apiMessages = nextMessages.slice(-12);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Kunde inte få svar från AI-chatten.');
      }
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ett fel uppstod i AI-chatten.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Öppna AI-hjälpchatt"
          className="fixed right-4 bottom-20 md:bottom-6 z-40 inline-flex items-center gap-2.5 h-12 px-5 rounded-full bg-[#0052CC] text-white text-sm font-semibold shadow-lg hover:bg-[#003E99] active:scale-[0.98] transition-all cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span className="whitespace-nowrap">AI-hjälp</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="POSTPOSTEN AI-hjälpchatt"
          className="fixed inset-x-3 bottom-20 md:inset-x-auto md:right-6 md:bottom-6 md:w-[390px] z-50 bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[72vh] md:max-h-[560px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 bg-[#0B1220] text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#0052CC] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">POSTPOSTEN AI-hjälp</div>
                <div className="text-[11px] text-slate-300 leading-tight truncate">
                  Svar på svenska om tjänsten
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Stäng chatt"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#F8FAFC]">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0052CC] text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-[#0B1220] rounded-bl-sm'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {messages.length === 1 && (
              <div className="pt-2 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-500 px-1">Vanliga frågor</p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendMessage(s)}
                      className="text-left text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] transition-colors cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm text-slate-500 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0052CC]" />
                  <span>Skriver svar...</span>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 text-[#DC2626] rounded-xl px-3.5 py-2.5 text-xs">
                {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Skriv din fråga här..."
              maxLength={1200}
              className="flex-1 h-10 px-3.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0052CC]/30 focus:border-[#0052CC] bg-white text-[#0B1220]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Skicka fråga"
              className="h-10 w-10 rounded-lg bg-[#0052CC] text-white flex items-center justify-center hover:bg-[#003E99] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
