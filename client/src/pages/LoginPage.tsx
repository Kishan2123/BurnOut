import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, ArrowRight, UserCheck, ShieldAlert, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { Role } from '../types/index.js';

interface LoginPageProps {
  onLoginSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { login } = useAuth();
  const [email, setEmail] = useState('teamleader@gmail.com');
  const [password, setPassword] = useState('••••••••••••');
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedRole, setSelectedRole] = useState<Role>('team_leader');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, selectedRole);
      onLoginSuccess();
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoSelect = async (role: Role, demoEmail: string) => {
    setSelectedRole(role);
    setEmail(demoEmail);
    setLoading(true);
    try {
      await login(demoEmail, role);
      onLoginSuccess();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-slate-50">
      {/* Left Column: Enterprise Branding & Core Philosophy */}
      <div className="hidden lg:flex lg:w-1/2 bg-slate-900 text-white p-12 flex-col justify-between relative overflow-hidden border-r border-slate-800">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-lg">
              BE
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight">Burnout Early Warning System</h2>
              <p className="text-xs text-slate-400">Workforce Intelligence & Health Analytics</p>
            </div>
          </div>

          <div className="mt-20 max-w-lg">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Evidence-Based Psychosocial Analytics</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-white leading-tight">
              Understand Work Patterns. <br />
              <span className="text-blue-400">Support Healthier Teams.</span>
            </h1>

            <p className="mt-4 text-slate-300 text-sm leading-relaxed">
              An enterprise analytics platform that identifies emerging workload and work-pattern risks while strictly protecting employee privacy.
            </p>

            {/* Core Pipeline Diagram */}
            <div className="mt-8 bg-slate-950/80 border border-slate-800 rounded-xl p-5 shadow-inner">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-3">
                Core Privacy-First Engine
              </span>
              <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                <span className="px-2 py-1 bg-slate-800 rounded">Collect</span>
                <span className="text-slate-600">→</span>
                <span className="px-2 py-1 bg-slate-800 rounded">Minimize</span>
                <span className="text-slate-600">→</span>
                <span className="px-2 py-1 bg-slate-800 rounded">Analyze</span>
                <span className="text-slate-600">→</span>
                <span className="px-2 py-1 bg-blue-900/60 text-blue-300 rounded font-semibold">Aggregate</span>
                <span className="text-slate-600">→</span>
                <span className="px-2 py-1 bg-indigo-900/60 text-indigo-300 rounded font-semibold">Explain</span>
                <span className="text-slate-600">→</span>
                <span className="px-2 py-1 bg-amber-900/60 text-amber-300 rounded font-semibold">Alert</span>
              </div>
            </div>

            {/* Research Frameworks */}
            <div className="mt-8 grid grid-cols-2 gap-4 text-xs text-slate-400">
              <div className="flex items-start gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-400 mt-1.5" />
                <span>Job Demands–Resources (JD-R) Theory</span>
              </div>
              <div className="flex items-start gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-400 mt-1.5" />
                <span>WHO ICD-11 Occupational Guidelines</span>
              </div>
              <div className="flex items-start gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-400 mt-1.5" />
                <span>Isolation Forest Anomaly Detection</span>
              </div>
              <div className="flex items-start gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-blue-400 mt-1.5" />
                <span>SHAP Explainable Feature Attribution</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Guarantee */}
        <div className="relative z-10 pt-8 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Differential Privacy (ε=0.5) Protected</span>
          </div>
          <span>Strict Anti-Surveillance Architecture</span>
        </div>
      </div>

      {/* Right Column: Login Form & Role Selection */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 md:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2 text-center lg:text-left">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to workspace</h2>
            <p className="text-xs text-slate-500">
              Enter your enterprise credentials or select a demonstration role below.
            </p>
          </div>

          {/* Quick Demo Switcher Cards */}
          <div className="bg-slate-100/80 p-3.5 rounded-xl border border-slate-200">
            <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider block mb-2.5">
              Select Account or Enter Credentials Below:
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickDemoSelect('team_leader', 'teamleader@gmail.com')}
                className="p-2.5 bg-white border border-slate-200 rounded-lg hover:border-blue-500 hover:shadow-xs transition-all text-left"
              >
                <div className="text-xs font-bold text-slate-900">Team Leader</div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">teamleader@gmail.com</div>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemoSelect('manager', 'manager@gmail.com')}
                className="p-2.5 bg-white border border-slate-200 rounded-lg hover:border-blue-500 hover:shadow-xs transition-all text-left"
              >
                <div className="text-xs font-bold text-slate-900">Manager</div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">manager@gmail.com</div>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemoSelect('hr', 'hremail@gmail.com')}
                className="p-2.5 bg-white border border-slate-200 rounded-lg hover:border-blue-500 hover:shadow-xs transition-all text-left"
              >
                <div className="text-xs font-bold text-slate-900">Company HR</div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">hremail@gmail.com</div>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Enterprise Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@enterprise.org"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-900"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <a href="#forgot" className="text-[11px] text-blue-600 hover:underline">
                  Forgot password?
                </a>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assigned Role Perspective
              </label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as Role)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
              >
                <option value="team_leader">Team Leader (Single Team Aggregated Focus)</option>
                <option value="manager">Manager (Cross-Team & Department Comparisons)</option>
                <option value="hr">Company HR (Organization-Level & Privacy Controls)</option>
              </select>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                />
                <span className="text-xs text-slate-600">Remember session</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs"
            >
              {loading ? 'Authenticating...' : 'Sign in to Workforce Platform'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => handleQuickDemoSelect('manager', 'manager@enterprise.org')}
              className="w-full py-2 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Sign in with Enterprise SSO (SAML 2.0 / Okta)
            </button>
          </form>

          {/* Privacy Commitment Box */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 leading-normal">
            <span className="font-semibold text-slate-800 block mb-0.5">Privacy Commitment:</span>
            No private emails, chats, or personal conversations are ever read or displayed. Risk indicators represent collective work patterns, not medical diagnoses.
          </div>
        </div>
      </div>
    </div>
  );
};
