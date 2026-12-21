import React, { useMemo } from 'react';
import { Gift, Snowflake, Sparkles, Sun, Flower2, Flame } from 'lucide-react';
import { usePostposten } from '../context/PostpostenContext';
import { SITE_THEME_OPTIONS, SiteThemeId } from '../types/postposten';

function getThemeIcon(themeId: SiteThemeId): React.ElementType {
  switch (themeId) {
    case 'christmas':
      return Gift;
    case 'winter':
      return Snowflake;
    case 'newyear':
      return Sparkles;
    case 'easter':
      return Flower2;
    case 'midsummer':
      return Sun;
    case 'halloween':
      return Flame;
    default:
      return Sparkles;
  }
}

export const ThemeBanner: React.FC = () => {
  const { siteTheme } = usePostposten();
  if (!siteTheme.showBanner || siteTheme.themeId === 'default') return null;

  const meta = SITE_THEME_OPTIONS.find((o) => o.id === siteTheme.themeId);
  if (!meta) return null;
  const text = (siteTheme.bannerText || '').trim() || meta.defaultBanner;
  if (!text) return null;

  const Icon = getThemeIcon(siteTheme.themeId);

  return (
    <div
      role="region"
      aria-label="Säsongshälsning"
      className="pp-theme-banner px-4 py-2 text-center text-xs sm:text-sm font-semibold text-white flex items-center justify-center gap-2"
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span>{text}</span>
    </div>
  );
};

interface ParticleSpec {
  id: number;
  left: string;
  size: string;
  duration: string;
  delay: string;
  opacity: number;
  drift: string;
}

export const ThemeEffects: React.FC = () => {
  const { siteTheme } = usePostposten();

  const particles = useMemo<ParticleSpec[]>(() => {
    const count = 24;
    return Array.from({ length: count }, (_, idx) => {
      const seed = (idx * 37 + 13) % 100;
      const sizePx = 5 + (idx % 5) * 2.5;
      const durationSec = 8 + (idx % 7) * 2.2;
      const delaySec = -((idx * 1.7) % 12);
      const opacity = 0.45 + ((idx % 4) * 0.13);
      const driftPx = ((idx % 2 === 0 ? 1 : -1) * (14 + (idx % 4) * 10));
      return {
        id: idx,
        left: `${seed}%`,
        size: `${sizePx}px`,
        duration: `${durationSec}s`,
        delay: `${delaySec}s`,
        opacity,
        drift: `${driftPx}px`,
      };
    });
  }, []);

  if (!siteTheme.showEffects) return null;
  const isSnow = siteTheme.themeId === 'christmas' || siteTheme.themeId === 'winter';
  const isSparkle = siteTheme.themeId === 'newyear';
  if (!isSnow && !isSparkle) return null;

  return (
    <div
      aria-hidden="true"
      className="pp-theme-effects pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className={isSnow ? 'pp-snowflake' : 'pp-sparkle'}
          style={
            {
              left: p.left,
              width: p.size,
              height: p.size,
              animationDuration: p.duration,
              animationDelay: p.delay,
              opacity: p.opacity,
              '--pp-drift': p.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
