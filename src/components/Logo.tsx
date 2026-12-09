import React from 'react';

interface LogoProps {
  className?: string;
  size?: number | string;
}

export const Logo: React.FC<LogoProps> = ({ className = 'w-8 h-8', size }) => {
  const style = size ? { width: size, height: size } : undefined;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`} style={style}>
      <img
        src="/assets/aistudio/favicon-16x16_ca71f327.png"
        alt="GoCSPS Logo"
        className="w-full h-full object-contain filter drop-shadow-md"
      />
    </div>
  );
};
