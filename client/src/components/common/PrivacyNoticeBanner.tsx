import React, { useState } from 'react';
import { ShieldCheck, Info, X, ChevronRight, Lock } from 'lucide-react';

interface PrivacyNoticeBannerProps {
  compact?: boolean;
}

export const PrivacyNoticeBanner: React.FC<PrivacyNoticeBannerProps> = ({ compact = false }) => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  if (compact) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            <strong>Privacy-First Architecture:</strong> Analyzes aggregated work-pattern signals with Differential Privacy. Never inspects personal communications.
          </span>
        </div>
        <a href="#/privacy" className="text-blue-600 hover:text-blue-700 font-medium shrink-0 flex items-center gap-0.5">
          Privacy Controls <ChevronRight className="w-3 h-3" />
        </a>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-blue-50/80 via-slate-50 to-indigo-50/60 border border-blue-100 rounded-xl p-3.5 mb-6 text-slate-700 shadow-xs">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-blue-100/70 rounded-lg text-blue-700 shrink-0 mt-0.5">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                Workforce Health & Privacy Principle
              </h4>
              <span className="bg-blue-100 text-blue-800 text-[10px] font-medium px-2 py-0.5 rounded-full">
                Collect → Minimize → Analyze → Aggregate → Explain → Alert
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              This platform measures <strong>work-pattern risk indicators</strong> against multi-week historical baselines, grounded in the <strong>Job Demands–Resources model</strong> and WHO occupational health concepts. It is <strong>NOT a medical diagnosis</strong> and never accesses private email contents or chat messages.
            </p>
          </div>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-slate-400 hover:text-slate-600 p-1 rounded-md transition-colors"
          title="Dismiss banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
