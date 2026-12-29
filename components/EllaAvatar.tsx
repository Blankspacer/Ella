'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Sparkles } from 'lucide-react';

interface EllaAvatarProps {
  size?: 'logo' | 'sm' | 'md' | 'lg' | 'hero';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<EllaAvatarProps['size']>, string> = {
  logo: 'h-9 w-9',
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-24 w-24',
  hero: 'w-full max-w-[500px] aspect-square',
};

const SIZES_ATTR: Record<NonNullable<EllaAvatarProps['size']>, string> = {
  logo: '36px',
  sm: '36px',
  md: '48px',
  lg: '96px',
  hero: '(max-width: 1024px) 92vw, 500px',
};

export function EllaAvatar({ size = 'md', className = '' }: EllaAvatarProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} flex items-center justify-center rounded-full bg-gradient-to-br from-[#EFF5FF] to-[#DBEAFE] text-[#1A4ED8] border border-[#BFDBFE] shrink-0 ${className}`}
        aria-label="ELLA avatar"
      >
        <Sparkles
          className={
            size === 'logo' || size === 'sm'
              ? 'h-4 w-4'
              : size === 'hero'
              ? 'h-16 w-16'
              : 'h-6 w-6'
          }
        />
      </div>
    );
  }

  const isHero = size === 'hero';
  const frameClass = isHero
    ? 'bg-transparent'
    : 'rounded-full bg-white ring-1 ring-[#BFDBFE] shadow-xs';

  return (
    <div
      className={`${SIZE_CLASSES[size]} relative overflow-hidden shrink-0 ${frameClass} ${className}`}
    >
      <Image
        src="/assets/aistudio/Ella__AI_Workplace_Assistant_avatar_c93986df.png"
        alt="ELLA — Your AI Workplace Assistant"
        fill
        sizes={SIZES_ATTR[size]}
        priority={isHero || size === 'logo'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={isHero ? 'object-contain object-center drop-shadow-[0_20px_45px_rgba(26,78,216,0.16)]' : 'object-contain object-center scale-[1.06]'}
      />
    </div>
  );
}
