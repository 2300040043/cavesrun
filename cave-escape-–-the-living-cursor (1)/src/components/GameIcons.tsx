import type { SVGProps } from 'react';

export function CrystalIcon({ color = '#38bdf8', className = 'w-5 h-5', ...props }: SVGProps<SVGSVGElement> & { color?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path d="M12 2L19 9.5L12 22L5 9.5L12 2Z" fill={color} fillOpacity="0.92" />
      <path d="M12 2L15.5 9.5L12 22L8.5 9.5L12 2Z" fill="#ffffff" fillOpacity="0.34" />
      <path d="M12 2L19 9.5L12 11.2L5 9.5L12 2Z" fill="#ffffff" fillOpacity="0.28" />
      <path d="M12 2L19 9.5L12 22L5 9.5L12 2Z" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

export function EyeballEmblem({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="logoIrisGrad" cx="48%" cy="48%" r="50%">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="35%" stopColor="#38bdf8" />
          <stop offset="75%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#3b0764" />
        </radialGradient>
      </defs>
      {/* Left & Right Bat Wings */}
      <path
        d="M18 22C11 10 3 10 2 16C7 17 8 22 6 28C11 26 14 29 18 26Z"
        fill="#7c3aed"
        stroke="#c4b5fd"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M46 22C53 10 61 10 62 16C57 17 56 22 58 28C53 26 50 29 46 26Z"
        fill="#7c3aed"
        stroke="#c4b5fd"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Glossy Eyeball Sphere */}
      <circle cx="32" cy="24" r="15.5" fill="#f8fafc" stroke="#818cf8" strokeWidth="1.8" />
      {/* Detailed Iris & Pupil */}
      <circle cx="34" cy="24" r="8.2" fill="url(#logoIrisGrad)" />
      <circle cx="34.5" cy="24" r="4.1" fill="#090d1a" />
      <circle cx="36.8" cy="21.4" r="1.8" fill="#ffffff" />
      <circle cx="31.8" cy="26.4" r="0.9" fill="#ffffff" />
      {/* Curved Eyebrow */}
      <path d="M23 13Q32 8 41 13" fill="none" stroke="#3b0764" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function CoinIcon({ className = 'w-5 h-5', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <defs>
        <radialGradient id="coinGoldOuter" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>
        <linearGradient id="coinGoldInner" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10.2" fill="url(#coinGoldOuter)" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="7.2" fill="url(#coinGoldInner)" stroke="#92400e" strokeOpacity="0.55" strokeWidth="1" />
      <path d="M12 6.8L14.2 12L12 17.2L9.8 12L12 6.8Z" fill="#fef9c3" fillOpacity="0.92" />
      <path d="M12 6.8L14.2 12H12V6.8Z" fill="#ffffff" fillOpacity="0.45" />
    </svg>
  );
}

export function DiamondIcon({ className = 'w-5 h-5', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="diamondBlueBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="35%" stopColor="#38bdf8" />
          <stop offset="72%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id="diamondTopFacet" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      {/* Faceted brilliant cut silhouette */}
      <path
        d="M6.4 3.5H17.6L21.5 9.2L12 21L2.5 9.2L6.4 3.5Z"
        fill="url(#diamondBlueBody)"
        stroke="#bae6fd"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      {/* Top crown facet */}
      <path d="M6.4 3.5H17.6L15.4 9.2H8.6L6.4 3.5Z" fill="url(#diamondTopFacet)" />
      {/* Side highlights */}
      <path d="M8.6 9.2H15.4L12 21L8.6 9.2Z" fill="#7dd3fc" fillOpacity="0.42" />
      <path d="M2.5 9.2H8.6L12 21L2.5 9.2Z" fill="#0369a1" fillOpacity="0.34" />
      <path d="M15.4 9.2H21.5L12 21L15.4 9.2Z" fill="#1e3a8a" fillOpacity="0.28" />
      {/* Crisp girdle line */}
      <path d="M2.5 9.2H21.5" stroke="#e0f2fe" strokeOpacity="0.72" strokeWidth="0.9" />
      {/* Specular sparkle */}
      <path d="M9.6 5.2L10.3 6.7L11.8 7.3L10.3 7.9L9.6 9.3L8.9 7.9L7.4 7.3L8.9 6.7L9.6 5.2Z" fill="#ffffff" />
    </svg>
  );
}

export function TitleLockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-col ${compact ? 'gap-1' : 'gap-1.5 sm:gap-2'}`}>
      <div className="flex items-center gap-2.5 sm:gap-3">
        <EyeballEmblem className={compact ? 'w-9 h-7 shrink-0' : 'w-10 h-8 sm:w-14 sm:h-10 shrink-0'} />
        <span
          className={`font-display font-semibold tracking-[0.24em] text-violet-300 uppercase ${
            compact ? 'text-[10px]' : 'text-[11px] sm:text-sm'
          }`}
        >
          Cave Survivor
        </span>
      </div>

      <h1
        className={`font-display font-extrabold leading-[0.94] tracking-tight text-white drop-shadow-[0_6px_28px_rgba(7,11,20,0.88)] ${
          compact ? 'text-3xl sm:text-4xl' : 'text-[40px] sm:text-6xl lg:text-7xl'
        }`}
      >
        FLYING
        <span className="block text-sky-300">EYEBALL</span>
      </h1>

      {!compact && (
        <p className="font-display text-[11px] sm:text-sm font-semibold tracking-[0.2em] text-slate-300 uppercase mt-0.5 sm:mt-1">
          10 Cave Worlds · Endless Survival
        </p>
      )}
    </div>
  );
}

