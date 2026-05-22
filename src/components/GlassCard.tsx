import React from 'react';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  interactive?: boolean;
  className?: string;
  glowPreset?: string; // 'blue', 'purple', 'crimson', 'emerald', 'gold', 'pink', 'dark'
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  interactive = false,
  className = '',
  glowPreset,
  ...props
}) => {
  const hoverClass = interactive ? 'glass-interactive' : '';
  const glowClass = glowPreset ? `glow-card` : '';

  return (
    <div
      className={`glass ${hoverClass} ${glowClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
