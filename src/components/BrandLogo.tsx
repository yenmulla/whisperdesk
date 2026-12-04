import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * WhisperDesk modern layered-glass "W" emblem:
 * Two interlocking geometric chevrons forming a dimensional "W" inside a squircle,
 * symbolizing a sleek stealth overlay. Auto-inverts between light & dark monochrome themes.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-7 h-7' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="WhisperDesk logo"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        className="fill-black dark:fill-white"
      />
      {/* Rear translucent overlay chevron */}
      <path
        d="M27 18 H34.5 L39.2 31.5 L43.9 18 H51.4 L41.4 45.5 H37 L27 18 Z"
        className="fill-white/45 dark:fill-black/40"
      />
      {/* Front primary chevron */}
      <path
        d="M12.6 18 H20.1 L24.8 31.5 L29.5 18 H37 L27 45.5 H22.6 L12.6 18 Z"
        className="fill-white dark:fill-black"
      />
    </svg>
  );
};
