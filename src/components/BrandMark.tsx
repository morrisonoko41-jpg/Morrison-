import React, { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { safeImageUrl } from '../lib/format.ts';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Official MORRISONS MOD STORE logo.
 * Strictly preserves the minimalist bold uppercase yellow M on pure black background.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 36, className = '' }) => (
  <img
    src="/icon.svg"
    alt="MORRISONS MOD STORE logo"
    width={size}
    height={size}
    referrerPolicy="no-referrer"
    className={`shrink-0 rounded-lg bg-black select-none ${className}`}
    style={{ width: size, height: size }}
  />
);

export const VerifiedBadge: React.FC<{ title?: string; size?: number }> = ({
  title = 'Verified developer',
  size = 15,
}) => (
  <span title={title} aria-label={title} className="inline-flex items-center shrink-0 text-[#FFD700]">
    <BadgeCheck size={size} className="fill-[#FFD700] text-black" strokeWidth={2} />
  </span>
);

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  cropSquircle?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  cropSquircle = false,
}) => {
  const [failed, setFailed] = useState(false);
  const resolved = safeImageUrl(src);

  if (failed || !resolved) {
    return (
      <div
        aria-label={alt}
        className={`flex items-center justify-center bg-[#1c1c1c] text-[#FFD700] font-display font-bold select-none ${className}`}
      >
        M
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${cropSquircle ? 'scale-[1.08]' : ''}`}
    />
  );
};
