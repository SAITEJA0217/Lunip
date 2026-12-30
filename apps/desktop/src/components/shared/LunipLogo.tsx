import React from 'react';

interface LunipLogoProps {
  size?: number;
  className?: string;
}

export const LunipLogo: React.FC<LunipLogoProps> = ({ size = 36, className = '' }) => {
  return (
    <img
      src="/icons/lunip-logo.png"
      alt="LUNIP Logo"
      width={size}
      height={size}
      className={`object-contain select-none ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
};
