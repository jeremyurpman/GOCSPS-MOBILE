import React from 'react';

interface LogoProps {
  className?: string;
  size?: number | string;
}

export const Logo: React.FC<LogoProps> = ({ className = 'w-8 h-8', size }) => {
  const style = size ? { width: size, height: size } : undefined;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={style}>
      <svg
        viewBox="0 0 500 500"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full object-contain filter drop-shadow-md"
      >
        <defs>
          {/* Top Layer - Metallic Silver / White */}
          <linearGradient id="gocsps-silver" x1="100" y1="140" x2="390" y2="210" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="40%" stopColor="#E2E8F0" />
            <stop offset="70%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>

          {/* Second Layer - Vibrant Cyan / Turquoise */}
          <linearGradient id="gocsps-cyan" x1="105" y1="200" x2="385" y2="260" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="35%" stopColor="#06B6D4" />
            <stop offset="75%" stopColor="#0891B2" />
            <stop offset="100%" stopColor="#0E7490" />
          </linearGradient>

          {/* Third Layer - Metallic Bronze / Pewter */}
          <linearGradient id="gocsps-bronze" x1="115" y1="240" x2="385" y2="320" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A8A29E" />
            <stop offset="40%" stopColor="#78716C" />
            <stop offset="75%" stopColor="#57534E" />
            <stop offset="100%" stopColor="#3B3A36" />
          </linearGradient>

          {/* Bottom Layer - Deep Teal / Dark Navy */}
          <linearGradient id="gocsps-navy" x1="125" y1="280" x2="380" y2="370" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="50%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#020617" />
          </linearGradient>

          {/* Inter-layer Shadow for 3D depth */}
          <filter id="layer-shadow" x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="6" stdDeviation="4" floodColor="#000000" floodOpacity="0.6" />
          </filter>
        </defs>

        <g filter="url(#layer-shadow)">
          {/* Layer 4 (Bottom Navy / Dark Teal Wave) */}
          <path
            d="M 125 255 C 190 320 260 368 380 360 C 372 342 376 328 385 318 C 260 320 185 270 125 255 Z"
            fill="url(#gocsps-navy)"
          />

          {/* Layer 3 (Bronze / Pewter Wave) */}
          <path
            d="M 115 235 C 180 285 260 315 385 318 C 378 298 376 280 382 262 C 265 258 180 248 115 235 Z"
            fill="url(#gocsps-bronze)"
          />

          {/* Layer 2 (Cyan / Turquoise Wave) */}
          <path
            d="M 105 218 C 160 252 265 255 382 262 C 378 240 376 220 385 204 C 260 198 160 220 105 218 Z"
            fill="url(#gocsps-cyan)"
          />

          {/* Layer 1 (Top Silver / White Wave) */}
          <path
            d="M 100 212 C 160 148 250 138 390 145 C 378 165 372 185 385 204 C 260 198 160 215 100 212 Z"
            fill="url(#gocsps-silver)"
          />
        </g>
      </svg>
    </div>
  );
};
