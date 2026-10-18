import React from 'react';
import { Info } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  change?: {
    value: string;
    isPositiveTrend: boolean; // positive means "good" in context or higher
    isNeutral?: boolean;
    text?: string;
  };
  icon: React.ReactNode;
  tooltip?: string;
  badge?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  change,
  icon,
  tooltip,
  badge,
}) => {
  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs hover:shadow-md transition-shadow relative group">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{title}</span>
          {tooltip && (
            <div className="relative group/tooltip">
              <Info className="w-3.5 h-3.5 text-slate-400 cursor-help" />
              <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover/tooltip:block w-48 p-2 bg-slate-900 text-white text-[11px] rounded shadow-lg z-50 pointer-events-none leading-tight text-center">
                {tooltip}
              </div>
            </div>
          )}
        </div>
        <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg text-slate-600">
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between">
        <div className="text-2xl font-bold text-slate-900 tracking-tight">{value}</div>
        {badge && (
          <span className="text-xs font-medium px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            {badge}
          </span>
        )}
      </div>

      {(subtitle || change) && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          {change && (
            <span
              className={`font-medium px-1.5 py-0.5 rounded text-[11px] ${
                change.isNeutral
                  ? 'bg-slate-100 text-slate-600'
                  : change.isPositiveTrend
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {change.value}
            </span>
          )}
          {change?.text && <span className="text-slate-500">{change.text}</span>}
          {subtitle && !change?.text && <span className="text-slate-500">{subtitle}</span>}
        </div>
      )}
    </div>
  );
};
