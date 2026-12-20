import React from 'react';

interface BrandLogoProps {
  inverted?: boolean;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ inverted = false, compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill={inverted ? '#FFFFFF' : '#0052CC'} />
        <path
          d="M16 22L32 13L48 22V42L32 51L16 42V22Z"
          fill={inverted ? '#0052CC' : '#FFFFFF'}
        />
        <path
          d="M32 13L48 22L32 31L16 22L32 13Z"
          fill={inverted ? '#1E6AE0' : '#DCEAFF'}
        />
        <path
          d="M40.5 17.8L48 22V28.5L40.5 24.3V17.8Z"
          fill="#DC2626"
        />
        <path
          d="M25.5 34.5H37.5L33.5 30.5"
          stroke={inverted ? '#FFFFFF' : '#0052CC'}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M37.5 34.5L33.5 38.5"
          stroke={inverted ? '#FFFFFF' : '#0052CC'}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span
          className={`font-display text-[17px] font-extrabold tracking-[-0.03em] leading-none ${
            inverted ? 'text-white' : 'text-[#0B1220]'
          }`}
        >
          POST<span className={inverted ? 'text-[#93C5FD]' : 'text-[#0052CC]'}>POSTEN</span>
        </span>
      )}
    </span>
  );
};
