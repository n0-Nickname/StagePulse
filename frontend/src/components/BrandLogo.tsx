import React from 'react';
import logoDarkUi from '../assets/logo-dark-ui.svg';
import logoSiteDark from '../assets/logo-site-dark.svg';

export interface BrandLogoProps {
  className?: string | undefined;
}

/** Theme-aware StagePulse waveform mark (switches via Tailwind dark class). */
export default function BrandLogo({ className = 'w-9 h-9' }: BrandLogoProps) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`} aria-hidden="true">
      <img
        src={logoDarkUi}
        alt=""
        className="h-full w-full object-contain dark:hidden"
      />
      <img
        src={logoSiteDark}
        alt=""
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}
