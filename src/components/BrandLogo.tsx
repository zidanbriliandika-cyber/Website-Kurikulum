import { useState } from 'react';
import { SCHOOL_INFO } from '../lib/constants';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-14 w-14' : 'h-10 w-10';

  if (failed) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#dcfce7] border border-[#14532d]/20 flex items-center justify-center ${className}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="h-6 w-6" fill="none">
          <polygon
            points="20,3 25,15 37,20 25,25 20,37 15,25 3,20 15,15"
            stroke="#14532d"
            strokeWidth="2"
          />
          <circle cx="20" cy="20" r="5" stroke="#ca8a04" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 rounded-lg bg-white p-0.5 ring-1 ring-[#14532d]/15 overflow-hidden flex items-center justify-center ${className}`}
    >
      <img
        src={SCHOOL_INFO.logoImage}
        alt="Logo SDIQU Al Bahjah Cirebon"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}
