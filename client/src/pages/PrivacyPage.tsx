import React from 'react';
import {
  ShieldCheck,
  Mail,
  CheckSquare,
  Activity,
  Sparkles,
  AlertOctagon,
  Lock,
} from 'lucide-react';

export const PrivacyPage: React.FC = () => {
  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-emerald-600" />
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Privacy & Ethical Standards</h1>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          How data is collected, processed, and safeguarded with zero surveillance of personal communication.
        </p>
      </div>

      {/* Explanatory Cards */}
      <div className="space-y-4">
        {/* HOW DATA IS COLLECTED */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-blue-700">
            <Mail className="w-4 h-4" />
            <h3 className="text-xs font-bold uppercase tracking-wider">How Data Is Collected</h3>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Gmail metadata is used to identify work-related activity. Email bodies and attachments are not analyzed or stored. Only numerical timestamps, sender addresses, and message identifiers are processed to identify event timing and after-hours activity.
          </p>
        </div>

        {/* HOW JIRA IS USED */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-indigo-700">
            <CheckSquare className="w-4 h-4" />
            <h3 className="text-xs font-bold uppercase tracking-wider">How Jira Is Used</h3>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Jira task information is used to understand workload, deadlines, and task completion. Issue counts, priority distributions, and due dates provide objective signals regarding sprint demands and capacity pressure.
          </p>
        </div>

        {/* HOW ANALYSIS WORKS */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-purple-700">
            <Activity className="w-4 h-4" />
            <h3 className="text-xs font-bold uppercase tracking-wider">How Analysis Works</h3>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Work-pattern features are calculated from available data and evaluated using anomaly detection. An Isolation Forest ensemble compares current sprint metrics against the employee's historical baseline to spot unusual strain or sustained after-hours activity.
          </p>
        </div>

        {/* HOW EXPLAINABILITY WORKS */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-amber-700">
            <Sparkles className="w-4 h-4" />
            <h3 className="text-xs font-bold uppercase tracking-wider">How Explainability Works</h3>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            SHAP/TreeSHAP is used to explain which factors contributed to the model result. Instead of a black-box risk score, the system details exactly which signals (e.g. task increase, approaching deadlines, or evening emails) led to the alert.
          </p>
        </div>

        {/* WHAT THE SYSTEM DOES NOT DO */}
        <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-5 space-y-2 text-rose-900">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertOctagon className="w-4 h-4" />
            <h3 className="text-xs font-bold uppercase tracking-wider">What the System Does NOT Do</h3>
          </div>
          <p className="text-xs leading-relaxed">
            It does not read email content or diagnose medical burnout. The system is strictly non-punitive and provides early signals for task re-allocation and workload support, never surveillance or performance evaluation.
          </p>
        </div>
      </div>
    </div>
  );
};
