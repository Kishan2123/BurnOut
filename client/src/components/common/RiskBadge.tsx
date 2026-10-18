import React from 'react';

interface RiskBadgeProps {
  level: 'LOW' | 'MODERATE' | 'HIGH';
  score?: number;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const RiskBadge: React.FC<RiskBadgeProps> = ({ level, score, className = '', size = 'md' }) => {
  const getColors = () => {
    switch (level) {
      case 'HIGH':
        return 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-500/20';
      case 'MODERATE':
        return 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-500/20';
      case 'LOW':
      default:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-500/20';
    }
  };

  const getDotColor = () => {
    switch (level) {
      case 'HIGH':
        return 'bg-rose-500';
      case 'MODERATE':
        return 'bg-amber-500';
      case 'LOW':
      default:
        return 'bg-emerald-500';
    }
  };

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs font-medium',
    lg: 'px-3 py-1.5 text-sm font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border shadow-xs ${getColors()} ${sizeClasses[size]} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${getDotColor()}`} />
      <span>Risk indicator: {level}</span>
      {score !== undefined && <span className="opacity-75 font-mono text-[11px]">({score})</span>}
    </span>
  );
};
