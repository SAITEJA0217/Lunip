import React from 'react';

interface AvesyaLogoProps {
  size?: number;
  className?: string;
}

export const AvesyaLogo: React.FC<AvesyaLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="AVESYA Logo"
    >
      <rect width="128" height="128" rx="28" fill="#07090F" />
      <rect x="2" y="2" width="124" height="124" rx="26" stroke="#1E293B" strokeWidth="3" />
      <path d="M64 22L28 102H42.5L64 52L85.5 102H100L64 22Z" fill="#F8FAFC" />
      <path d="M48 78H80L74.5 90H53.5L48 78Z" fill="#2563EB" />
      <rect x="60" y="22" width="8" height="10" rx="2" fill="#D4AF37" />
    </svg>
  );
};
