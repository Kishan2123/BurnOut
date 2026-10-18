import React, { useEffect, useState } from 'react';
import {
  Boxes,
  Mail,
  MessageSquare,
  CheckSquare,
  GitBranch,
  Cloud,
  CheckCircle2,
  RefreshCw,
  Lock,
  ExternalLink,
  Shield,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api.js';
import { IntegrationItem } from '../types/index.js';

export const IntegrationsPage: React.FC = () => {
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [selectedIntegration, setSelectedIntegration] = useState<IntegrationItem | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadIntegrations = async () => {
    setLoading(true);
    try {
      const res = await api.getIntegrations();
      setIntegrations(Array.isArray(res?.integrations) ? res.integrations : []);
    } catch (e) {
      console.warn('Failed loading integrations:', e);
      setIntegrations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIntegrations();
  }, []);

  const handleToggle = async (id: string) => {
    if (id === 'int_gmail') {
      const target = integrations.find((i) => i.id === id);
      if (target?.status === 'connected') {
        await api.disconnectGmail();
        await loadIntegrations();
        return;
      }
      try {
        const authData = await api.getGmailAuthUrl();
        if (authData?.url) {
          window.location.href = authData.url;
          return;
        }
      } catch (err: any) {
        alert('Google OAuth not configured in backend: Ensure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set in server/.env.');
        return;
      }
    }

    const res = await api.toggleIntegration(id);
    if (res?.integration) {
      setIntegrations(integrations.map((i) => (i.id === id ? res.integration : i)));
    }
  };

  const handleSync = async (id: string) => {
    setSyncingId(id);
    try {
      if (id === 'int_gmail') {
        await api.syncGmail();
        await loadIntegrations();
        return;
      }
      if (id === 'int_jira') {
        await api.syncJira();
        await loadIntegrations();
        return;
      }
      const res = await api.syncIntegration(id);
      if (res?.integration) {
        setIntegrations(integrations.map((i) => (i.id === id ? res.integration : i)));
      }
    } catch (e: any) {
      console.warn('Sync failed:', e.message);
    } finally {
      setSyncingId(null);
    }
  };

  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'Mail':
        return <Mail className="w-5 h-5 text-blue-600" />;
      case 'MessageSquare':
        return <MessageSquare className="w-5 h-5 text-indigo-600" />;
      case 'CheckSquare':
        return <CheckSquare className="w-5 h-5 text-blue-500" />;
      case 'GitBranch':
        return <GitBranch className="w-5 h-5 text-slate-800" />;
      case 'Cloud':
      default:
        return <Cloud className="w-5 h-5 text-sky-600" />;
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500 animate-pulse">Loading enterprise connectors...</div>;
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Enterprise Telemetry Integrations</h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage authorized connectors for project management, communication metadata, and code review cadence.
          </p>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">
          <Shield className="w-3.5 h-3.5 text-emerald-600" />
          <span>Strict Metadata-Only Read Scopes</span>
        </div>
      </div>

      {/* Integration Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {integrations.map((item) => {
          const isConnected = item.status === 'connected';
          const isComingSoon = item.status === 'coming_soon';

          return (
            <div
              key={item.id}
              className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow relative"
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl">
                      {getIcon(item.icon)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">
                        {item.category}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                      isConnected
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : isComingSoon
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {item.status.replace('_', ' ')}
                  </span>
                </div>

                {/* Description */}
                <p className="text-xs text-slate-600 mt-3 leading-relaxed">{item.description}</p>

                {/* Collected Categories */}
                <div className="mt-4 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Telemetry Collected:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {item.dataCategoriesCollected.map((c, idx) => (
                      <span
                        key={idx}
                        className="bg-slate-50 text-slate-600 border border-slate-200 text-[10px] px-2 py-0.5 rounded"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Privacy Guarantee Box */}
                <div className="mt-4 p-2.5 bg-blue-50/60 border border-blue-100 rounded-lg flex items-start gap-2 text-[11px] text-blue-900">
                  <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <span>{item.privacyGuarantee}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                {isComingSoon ? (
                  <span className="text-slate-400 text-xs italic">Roadmap Release Q4</span>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggle(item.id)}
                        className={`font-semibold px-2.5 py-1 rounded transition-colors ${
                          isConnected
                            ? 'text-rose-600 hover:bg-rose-50'
                            : 'text-blue-600 hover:bg-blue-50'
                        }`}
                      >
                        {isConnected ? 'Disconnect' : 'Connect'}
                      </button>
                      <button
                        onClick={() => setSelectedIntegration(item)}
                        className="text-slate-500 hover:text-slate-800"
                      >
                        Scopes
                      </button>
                    </div>

                    {isConnected && (
                      <button
                        onClick={() => handleSync(item.id)}
                        disabled={syncingId === item.id}
                        className="text-slate-500 hover:text-blue-600 p-1 rounded transition-colors flex items-center gap-1 text-[11px]"
                        title="Sync now"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncingId === item.id ? 'animate-spin' : ''}`} />
                        <span>{item.lastSyncedAt || 'Synced'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Permissions Modal Drawer */}
      {selectedIntegration && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-2xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {selectedIntegration.name} Permission Scopes
              </h3>
              <button
                onClick={() => setSelectedIntegration(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-600 block">Granted OAuth Scopes:</span>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {selectedIntegration.permissionsScope.map((scope, idx) => (
                  <li key={idx} className="flex items-center gap-2 p-2 bg-slate-50 rounded border border-slate-100 font-mono text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{scope}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-600">
              <strong>Guaranteed:</strong> Scopes are strictly non-interactive and restricted to non-content numerical metadata.
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setSelectedIntegration(null)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold"
              >
                Close Scopes View
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
