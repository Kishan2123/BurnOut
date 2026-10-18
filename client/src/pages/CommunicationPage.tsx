import React, { useEffect, useState } from 'react';
import {
  Mail,
  Clock,
  Calendar,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { StatCard } from '../components/common/StatCard.js';
import { api } from '../services/api.js';
import { useFilters } from '../context/FilterContext.js';

export const CommunicationPage: React.FC = () => {
  const { selectedTeamId } = useFilters();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getCommunication(selectedTeamId)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching communication data:', err);
        setLoading(false);
      });
  }, [selectedTeamId]);

  if (loading && !data) {
    return <div className="p-8 text-center text-slate-500 animate-pulse">Loading communication telemetry...</div>;
  }

  const emailVolume = data?.emailVolume || {
    totalEmailsWeekly: 0,
    afterHoursEmailPercent: 0,
    afterHoursDeltaVsBaseline: 0,
    avgResponseLatencyHours: 0,
  };

  const hasMeetings = Boolean(data?.meetings && (data.meetings.meetingsPerWeek > 0 || data.meetings.totalMeetingHours > 0));
  const meetings = data?.meetings || null;
  const afterHoursVelocityTrend = Array.isArray(data?.afterHoursVelocityTrend) ? data.afterHoursVelocityTrend : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Communication Telemetry</h1>
            <span className="text-xs bg-slate-100 border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded-md font-medium">
              Team: {data?.teamName || 'All Teams'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Analyze email event volume, dispatch timestamps, and after-hours activity using non-content metadata only.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <Mail className="w-3.5 h-3.5 text-blue-600" />
            <span>Gmail Metadata Connector</span>
          </div>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Analyzed Emails (Meta)"
          value={emailVolume.totalEmailsWeekly}
          subtitle="Processed email events"
          icon={<Mail className="w-4 h-4 text-blue-600" />}
          tooltip="Count of email events received and processed via Gmail API"
        />

        <StatCard
          title="After-Hours Activity"
          value={`${emailVolume.afterHoursEmailPercent}%`}
          subtitle="Dispatched outside 08:00–18:00"
          icon={<Clock className="w-4 h-4 text-purple-600" />}
          tooltip="Proportion of events sent or received outside normal business hours"
        />

        <StatCard
          title="Meeting Frequency"
          value={hasMeetings ? `${meetings.meetingsPerWeek}/wk` : 'Unavailable'}
          subtitle={hasMeetings ? 'Scheduled synchronous blocks' : 'No calendar integration'}
          icon={<Calendar className="w-4 h-4 text-indigo-600" />}
        />

        <StatCard
          title="Meeting Duration"
          value={hasMeetings ? `${meetings.totalMeetingHours} hrs` : 'Unavailable'}
          subtitle={hasMeetings ? 'Weekly duration' : 'Meeting data unavailable'}
          icon={<Clock className="w-4 h-4 text-amber-600" />}
        />
      </div>

      {/* Real Observations Callout */}
      {emailVolume.afterHoursEmailPercent > 0 && (
        <div className="bg-purple-50/70 border border-purple-200/80 rounded-xl p-4 flex items-center justify-between text-xs text-purple-900">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg text-purple-700">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold">Pattern Finding: </span>
              {emailVolume.afterHoursEmailPercent}% of received email activity was detected outside standard working hours.
            </div>
          </div>
          <span className="text-[11px] font-semibold bg-purple-200/60 px-2.5 py-1 rounded text-purple-800 shrink-0">
            Work-Recovery Signal
          </span>
        </div>
      )}

      {/* After-Hours Trend Chart */}
      {afterHoursVelocityTrend.length > 0 ? (
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Communication Activity Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Observed distribution between standard business hours and evening/weekend communication volume.
              </p>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={afterHoursVelocityTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="afterHoursVolume"
                  name="After-Hours Volume (%)"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="normalVolume"
                  name="Standard Hours Volume (%)"
                  stroke="#0ea5e9"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-xs text-center text-xs text-slate-500">
          Not enough historical communication events to render multi-week trend.
        </div>
      )}
    </div>
  );
};
