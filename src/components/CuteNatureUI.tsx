import React from 'react';

interface SproutLoaderProps {
  label?: string;
  sublabel?: string;
  compact?: boolean;
  inline?: boolean;
}

export const SproutLoader: React.FC<SproutLoaderProps> = ({
  label,
  sublabel,
  compact = false,
  inline = false,
}) => {
  if (inline) {
    return (
      <span className="inline-flex items-center gap-1.5" aria-live="polite">
        <span className="inline-block animate-sprout-bounce text-sm leading-none" aria-hidden="true">
          🌱
        </span>
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85 animate-nature-dot-1" />
          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85 animate-nature-dot-2" />
          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85 animate-nature-dot-3" />
        </span>
        {label && <span>{label}</span>}
      </span>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-4 gap-2' : 'py-10 gap-3'
      }`}
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center w-14 h-14 rounded-full bg-[#EAEFE6] border border-[#CBD6C5]">
        <span className="text-2xl leading-none animate-sprout-bounce select-none" aria-hidden="true">
          🌱
        </span>
      </div>
      <div className="flex items-center gap-1.5" aria-hidden="true">
        <span className="w-2 h-2 rounded-full bg-[#2F5D46] animate-nature-dot-1" />
        <span className="w-2 h-2 rounded-full bg-[#74BE8F] animate-nature-dot-2" />
        <span className="w-2 h-2 rounded-full bg-[#9CD4B0] animate-nature-dot-3" />
      </div>
      {label && <div className="text-sm font-bold text-[#233026]">{label}</div>}
      {sublabel && <p className="text-xs text-[#636E5E] max-w-sm leading-relaxed">{sublabel}</p>}
    </div>
  );
};

interface NatureEmptyIllustrationProps {
  variant: 'journals' | 'tracking' | 'vault';
}

export const NatureEmptyIllustration: React.FC<NatureEmptyIllustrationProps> = ({ variant }) => {
  if (variant === 'tracking') {
    return (
      <svg
        width="108"
        height="88"
        viewBox="0 0 108 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mb-3"
        aria-hidden="true"
      >
        <ellipse cx="54" cy="76" rx="38" ry="8" fill="#EAEFE6" />
        <path
          d="M22 68C32 54 44 58 54 48C64 38 76 42 86 28"
          stroke="#2F5D46"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="5 5"
        />
        <circle cx="22" cy="68" r="6" fill="#DCFCE7" stroke="#2F5D46" strokeWidth="2.2" />
        <circle cx="54" cy="48" r="6.5" fill="#E0F2FE" stroke="#0369A1" strokeWidth="2.2" />
        <circle cx="86" cy="28" r="7.5" fill="#FBF2DA" stroke="#94631A" strokeWidth="2.2" />
        <path
          d="M86 20C86 14 91 10 96 11C95 16 91 20 86 20Z"
          fill="#2F5D46"
        />
        <path
          d="M86 20C84 14 79 11 75 13C76 18 81 21 86 20Z"
          fill="#82C99B"
        />
        <circle cx="34" cy="30" r="3" fill="#CFEAD4" />
        <circle cx="72" cy="62" r="2.5" fill="#E5C989" />
      </svg>
    );
  }

  if (variant === 'vault') {
    return (
      <svg
        width="96"
        height="82"
        viewBox="0 0 96 82"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mb-2.5 mx-auto"
        aria-hidden="true"
      >
        <ellipse cx="48" cy="70" rx="34" ry="7" fill="#EAEFE6" />
        <rect x="26" y="34" width="44" height="32" rx="12" fill="#FFFFFF" stroke="#2F5D46" strokeWidth="2.5" />
        <path d="M36 34V25C36 18.3726 41.3726 13 48 13C54.6274 13 60 18.3726 60 25V34" stroke="#2F5D46" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="48" cy="49" r="5" fill="#FBF2DA" stroke="#94631A" strokeWidth="2" />
        <path d="M48 54V58" stroke="#94631A" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M67 24C67 19 72 15 77 16C76 21 72 24 67 24Z" fill="#74BE8F" />
      </svg>
    );
  }

  return (
    <svg
      width="110"
      height="92"
      viewBox="0 0 110 92"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="mb-3"
      aria-hidden="true"
    >
      <ellipse cx="55" cy="79" rx="38" ry="8" fill="#EAEFE6" />
      <rect x="26" y="42" width="58" height="34" rx="12" fill="#FFFFFF" stroke="#2F5D46" strokeWidth="2.5" />
      <path d="M55 42V76" stroke="#E2D9C5" strokeWidth="2" />
      <path d="M34 54H48M34 62H45M62 54H76M62 62H73" stroke="#9EC8A9" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M55 42V24" stroke="#2F5D46" strokeWidth="2.8" strokeLinecap="round" />
      <path
        d="M55 27C55 18 63 12 72 13C71 22 64 28 55 27Z"
        fill="#2F5D46"
      />
      <path
        d="M55 31C55 23 47 18 39 20C40 28 47 32 55 31Z"
        fill="#8AD0A1"
      />
      <circle cx="84" cy="28" r="4" fill="#FBF2DA" stroke="#F59E0B" strokeWidth="1.5" />
      <circle cx="24" cy="30" r="3" fill="#E0F2FE" />
    </svg>
  );
};
