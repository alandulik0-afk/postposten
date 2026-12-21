import React, { useMemo, useState } from 'react';
import { ShieldCheck, Check, RefreshCw } from 'lucide-react';

interface HumanCheckProps {
  verified: boolean;
  onVerifyChange: (ok: boolean) => void;
  honeypotValue: string;
  onHoneypotChange: (val: string) => void;
  idPrefix: string;
}

function makeChallenge(): { a: number; b: number; answer: number; options: number[] } {
  const a = 2 + Math.floor(Math.random() * 7);
  const b = 1 + Math.floor(Math.random() * 7);
  const answer = a + b;
  const wrong1 = answer + (Math.random() > 0.5 ? 1 : -1);
  const wrong2 = answer + 2;
  const options = Array.from(new Set([answer, wrong1, wrong2])).sort(() => Math.random() - 0.5);
  return { a, b, answer, options };
}

export const HumanCheck: React.FC<HumanCheckProps> = ({
  verified,
  onVerifyChange,
  honeypotValue,
  onHoneypotChange,
  idPrefix,
}) => {
  const [step, setStep] = useState<'idle' | 'challenge'>('idle');
  const [seed, setSeed] = useState(0);
  const [wrongMsg, setWrongMsg] = useState(false);

  const challenge = useMemo(() => makeChallenge(), [seed]);

  const handleToggle = () => {
    if (verified) {
      onVerifyChange(false);
      setStep('idle');
      return;
    }
    setWrongMsg(false);
    setSeed((s) => s + 1);
    setStep('challenge');
  };

  const handlePick = (val: number) => {
    if (val === challenge.answer) {
      setWrongMsg(false);
      onVerifyChange(true);
      setStep('idle');
    } else {
      setWrongMsg(true);
      setSeed((s) => s + 1);
    }
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
      {/* Invisible honeypot trap for automated spam bots */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor={`${idPrefix}-website`}>Lämna detta fält tomt</label>
        <input
          id={`${idPrefix}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypotValue}
          onChange={(e) => onHoneypotChange(e.target.value)}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleToggle}
          className="flex items-center gap-3 text-left cursor-pointer group"
          aria-pressed={verified}
        >
          <span
            className={`w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors shrink-0 ${
              verified
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-300 group-hover:border-[#0052CC]'
            }`}
          >
            {verified && <Check className="w-4 h-4" strokeWidth={3} />}
          </span>
          <span className="text-sm font-medium text-[#0B1220]">
            {verified ? 'Verifierad — du är inte en robot' : 'Jag är inte en robot'}
          </span>
        </button>

        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#0052CC]" />
          <span className="hidden sm:inline">Anti-bot</span>
        </div>
      </div>

      {step === 'challenge' && !verified && (
        <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#0B1220]">
            Snabb kontroll: vad är <span className="font-mono text-sm">{challenge.a} + {challenge.b}</span>?
          </span>
          <div className="flex items-center gap-1.5">
            {challenge.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => handlePick(opt)}
                className="h-8 min-w-[40px] px-2.5 rounded-lg bg-white border border-slate-300 text-xs font-mono font-bold text-[#0B1220] hover:border-[#0052CC] hover:text-[#0052CC] cursor-pointer"
              >
                {opt}
              </button>
            ))}
            <button
              type="button"
              aria-label="Ny kontrollfråga"
              onClick={() => {
                setWrongMsg(false);
                setSeed((s) => s + 1);
              }}
              className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          {wrongMsg && (
            <p className="w-full text-[11px] text-[#DC2626]">Fel svar — prova den nya frågan.</p>
          )}
        </div>
      )}
    </div>
  );
};
