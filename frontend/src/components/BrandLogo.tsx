import React from 'react';

export interface BrandLogoProps {
  className?: string | undefined;
}

/** Theme-aware StagePulse waveform mark (switches via Tailwind dark class). */
export default function BrandLogo({ className = 'h-8 w-8' }: BrandLogoProps) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`} aria-hidden="true">
      <img
        src="/logo-dark-ui.svg"
        alt=""
        className="h-full w-full object-contain dark:hidden"
      />
      <img
        src="/logo-site-dark.svg"
        alt=""
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}
