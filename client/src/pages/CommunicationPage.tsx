import React, { useEffect, useState, useCallback } from 'react';
import {
  Mail,
  Clock,
  AlertCircle,
  TrendingUp,
  Send,
  MessageSquare,
  CheckCircle2,
  Shield,
  X,
  RefreshCw,
  Inbox,
  MailOpen,
  UserCheck,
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
import { useAuth } from '../context/AuthContext.js';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime.js';
import {
  InternalMessage,
  ReceivedEmailEvent,
  TeamLeaderRecipient,
  TeamOption,
} from '../types/index.js';

export const CommunicationPage: React.FC = () => {
  const { role, user } = useAuth();
  const { selectedTeamId, dateRange } = useFilters();

  // Section 1: Actual Gmail Communication Metadata state
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [commError, setCommError] = useState<string | null>(null);

  // Section 2: Internal HR-to-Team-Leader Messaging state (strictly separate from Gmail)
  const [messages, setMessages] = useState<InternalMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [openedMessageId, setOpenedMessageId] = useState<string | null>(null);

  // HR Composer Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [teamLeaders, setTeamLeaders] = useState<TeamLeaderRecipient[]>([]);
  const [teamOptions, setTeamOptions] = useState<TeamOption[]>([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [selectedTargetTeamId, setSelectedTargetTeamId] = useState<string>('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [sendSuccessBanner, setSendSuccessBanner] = useState<string | null>(null);

  const loadCommunication = useCallback(
    async (silent = false) => {
      if (role === 'team_leader') {
        setData(null);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setCommError(null);
      try {
        const res = await api.getCommunication(selectedTeamId, dateRange);
        setData(res);
      } catch (err: any) {
        console.error('Error fetching communication data:', err);
        setCommError(err.message || 'Failed to retrieve Gmail communication metadata.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [role, selectedTeamId, dateRange]
  );

  const loadInternalMessages = useCallback(
    async (silent = false) => {
      if (role !== 'hr' && role !== 'team_leader') {
        setMessages([]);
        setUnreadCount(0);
        return;
      }
      if (!silent) setMessagesLoading(true);
      setMessagesError(null);
      try {
        const res = await api.getInternalMessages();
        setMessages(Array.isArray(res?.messages) ? res.messages : []);
        setUnreadCount(typeof res?.unreadCount === 'number' ? res.unreadCount : 0);
      } catch (err: any) {
        setMessagesError(err.message || 'Unable to load internal messages.');
      } finally {
        if (!silent) setMessagesLoading(false);
      }
    },
    [role]
  );

  // Initial load + reload on filter/role change
  useEffect(() => {
    loadCommunication(false);
  }, [loadCommunication]);

  useEffect(() => {
    loadInternalMessages(false);
  }, [loadInternalMessages, user?.id]);

  // Existing 30-second periodic refresh for Gmail poller updates & HR messages
  useEffect(() => {
    const timer = setInterval(() => {
      loadCommunication(true);
      loadInternalMessages(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [loadCommunication, loadInternalMessages]);

  // Realtime subscription for incoming HR messages (Team Leader / HR)
  useSupabaseRealtime({
    table: 'internal_messages',
    onInsert: () => {
      loadInternalMessages(true);
    },
    onUpdate: () => {
      loadInternalMessages(true);
    },
  });

  const handleOpenComposer = async () => {
    setComposerOpen(true);
    setComposerError(null);
    setSendSuccessBanner(null);
    setRecipientsLoading(true);
    try {
      const res = await api.getMessageRecipients();
      const leads = Array.isArray(res?.teamLeaders) ? res.teamLeaders : [];
      const teams = Array.isArray(res?.teams) ? res.teams : [];
      setTeamLeaders(leads);
      setTeamOptions(teams);
      if (leads.length > 0 && !selectedRecipientId) {
        setSelectedRecipientId(leads[0].id);
        setSelectedTargetTeamId(leads[0].teamId || (teams[0]?.id ?? ''));
      } else if (teams.length > 0 && !selectedTargetTeamId) {
        setSelectedTargetTeamId(teams[0].id);
      }
    } catch (err: any) {
      setComposerError(err.message || 'Failed to load Team Leader directory from database.');
    } finally {
      setRecipientsLoading(false);
    }
  };

  const handleRecipientChange = (recipientId: string) => {
    setSelectedRecipientId(recipientId);
    const matched = teamLeaders.find((tl) => tl.id === recipientId);
    if (matched?.teamId) {
      setSelectedTargetTeamId(matched.teamId);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return; // Prevent duplicate submissions

    setComposerError(null);
    const cleanSubject = msgSubject.trim();
    const cleanBody = msgBody.trim();

    if (!selectedTargetTeamId) {
      setComposerError('Please select a target team.');
      return;
    }
    if (!cleanSubject) {
      setComposerError('Subject is required.');
      return;
    }
    if (!cleanBody) {
      setComposerError('Message content is required.');
      return;
    }

    setSending(true);
    try {
      const res = await api.sendInternalMessage({
        recipientUserId: selectedRecipientId || null,
        teamId: selectedTargetTeamId,
        subject: cleanSubject,
        messageContent: cleanBody,
      });

      if (res?.success && res.message) {
        setMessages((prev) => [res.message, ...prev.filter((m) => m.id !== res.message.id)]);
        setMsgSubject('');
        setMsgBody('');
        setComposerOpen(false);
        setSendSuccessBanner(
          `Message "${res.message.subject}" saved to Supabase and delivered to ${res.message.recipient_name || 'Team Leader'} (${res.message.team_name || res.message.team_id}).`
        );
        loadInternalMessages(true);
      }
    } catch (err: any) {
      setComposerError(err.message || 'Failed to save message to database.');
    } finally {
      setSending(false);
    }
  };

  const handleOpenTeamLeaderMessage = async (msg: InternalMessage) => {
    const isAlreadyOpen = openedMessageId === msg.id;
    setOpenedMessageId(isAlreadyOpen ? null : msg.id);

    if (!isAlreadyOpen && role === 'team_leader' && msg.status !== 'read') {
      try {
        const res = await api.markInternalMessageRead(msg.id);
        if (res?.message) {
          setMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? res.message : m))
          );
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      } catch (err: any) {
        console.warn('Could not mark message as read:', err.message);
      }
    }
  };

  if (role !== 'team_leader' && loading && !data) {
    return (
      <div className="p-8 text-center text-slate-500 animate-pulse">
        Loading communication telemetry...
      </div>
    );
  }

  const receivedEmails: ReceivedEmailEvent[] = Array.isArray(data?.receivedEmails)
    ? data.receivedEmails
    : [];
  const emailVolume = data?.emailVolume || {
    totalEmailsWeekly: receivedEmails.length,
    totalEmails: receivedEmails.length,
    workingHoursCount: receivedEmails.filter((e) => !e.isAfterHours).length,
    afterHoursCount: receivedEmails.filter((e) => e.isAfterHours).length,
    afterHoursEmailPercent: 0,
  };
  const afterHoursVelocityTrend = Array.isArray(data?.afterHoursVelocityTrend)
    ? data.afterHoursVelocityTrend
    : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {role === 'team_leader' ? 'Communication — HR Messages' : 'Communication Telemetry'}
            </h1>
            {role !== 'team_leader' && (
              <>
                <span className="text-xs bg-slate-100 border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded-md font-medium">
                  Team: {data?.teamName || 'All Teams'}
                </span>
                <span className="text-xs bg-slate-100 border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded-md font-medium">
                  Period: {dateRange}
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {role === 'team_leader'
              ? 'View internal guidance and follow-up messages sent to you and your team by Company HR.'
              : 'Monitor incoming Gmail communication metadata (headers & timestamps only) separately from internal BEWS messages.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {role === 'hr' && (
            <button
              type="button"
              onClick={handleOpenComposer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Message to Team Leader</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (role !== 'team_leader') {
                loadCommunication(false);
              }
              loadInternalMessages(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors"
            title={role === 'team_leader' ? 'Refresh HR messages' : 'Refresh Gmail metadata and internal messages'}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          {role !== 'team_leader' && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700">
              <span
                className={`w-2 h-2 rounded-full ${
                  data?.poller?.isGmailConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <Mail className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {data?.poller?.isRunning
                  ? `Gmail Poller (${data.poller.intervalSeconds || 30}s)`
                  : 'Gmail Metadata Connector'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Banner after HR Message Saved to Supabase */}
      {sendSuccessBanner && (
        <div className="bg-emerald-50 border border-emerald-200 px-4 py-3 rounded-xl text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{sendSuccessBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSendSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Dismiss confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Privacy Notice & Gmail Telemetry KPIs (Strictly hidden for Team Leader) */}
      {role !== 'team_leader' && (
        <>
          <div className="bg-slate-50 border border-slate-200/90 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between gap-3 text-slate-700">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                <strong>Metadata-Only Privacy Guarantee:</strong> Only permitted Gmail headers and timestamps are displayed below. Email bodies and attachments are never retrieved, analyzed, or stored.
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-500 shrink-0">
              {data?.poller?.monitoredMailbox || 'burnout851@gmail.com'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              title="Received Emails (Meta)"
              value={emailVolume.totalEmails ?? emailVolume.totalEmailsWeekly ?? 0}
              subtitle={`Matched in ${dateRange}`}
              icon={<Mail className="w-4 h-4 text-blue-600" />}
              tooltip="Actual incoming Gmail events detected in the selected filter window"
            />

            <StatCard
              title="During Working Hours"
              value={emailVolume.workingHoursCount ?? receivedEmails.filter((e) => !e.isAfterHours).length}
              subtitle="08:00–18:00 standard window"
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            />

            <StatCard
              title="After-Hours Activity"
              value={`${emailVolume.afterHoursEmailPercent}%`}
              subtitle={`${emailVolume.afterHoursCount ?? receivedEmails.filter((e) => e.isAfterHours).length} after-hours event(s)`}
              icon={<Clock className="w-4 h-4 text-purple-600" />}
              tooltip="Proportion of received emails outside standard working hours"
            />

            <StatCard
              title="Internal HR Messages"
              value={messages.length}
              subtitle="Sent via BEWS"
              icon={<MessageSquare className="w-4 h-4 text-indigo-600" />}
            />
          </div>

          {/* ===================================================================== */}
          {/* SECTION 1: RECEIVED EMAIL ACTIVITY (ACTUAL GMAIL METADATA ONLY)       */}
          {/* Strictly hidden from Team Leader role                                 */}
          {/* ===================================================================== */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Inbox className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Received Email Activity</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Actual incoming Gmail communication metadata retrieved from {data?.poller?.monitoredMailbox || 'burnout851@gmail.com'} (newest first).
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {receivedEmails.length} event{receivedEmails.length === 1 ? '' : 's'}
              </span>
            </div>

            {commError ? (
              <div className="p-6">
                <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Unable to Load Received Emails</div>
                    <p className="mt-0.5">{commError}</p>
                  </div>
                </div>
              </div>
            ) : receivedEmails.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Mail className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-800">
                  No communication events available for the selected period.
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Adjust the global date range or team filter, or wait for the 30-second Gmail poller to detect new incoming emails.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">Sender</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Recipient</th>
                      <th className="py-2.5 px-4 min-w-[200px]">Subject</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Received Date &amp; Time</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Mapped Employee</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Timing</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receivedEmails.map((ev) => (
                      <tr key={ev.gmailMessageId} className="hover:bg-slate-50/70 align-top">
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {ev.senderEmail}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {ev.recipientEmail || <span className="text-slate-400 italic">Not available</span>}
                        </td>
                        <td className="py-3 px-4 text-slate-800 font-medium">
                          {ev.subject}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {new Date(ev.receivedAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {ev.employeeName || ev.employeeCode ? (
                            <div className="flex items-center gap-1.5">
                              {ev.employeeCode && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                                  {ev.employeeCode}
                                </span>
                              )}
                              <span className="text-slate-700 font-medium">
                                {ev.employeeName || 'Mapped Employee'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Unmapped</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {ev.isAfterHours ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              <Clock className="w-3 h-3" />
                              After-hours
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                              During working hours
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" />
                            {ev.processingStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: INTERNAL BEWS MESSAGES (HR <-> TEAM LEADER)                */}
      {/* Strictly separate from Gmail communication metadata                   */}
      {/* ===================================================================== */}
      {(role === 'team_leader' || role === 'hr') && (
        <div className="bg-white rounded-xl border border-indigo-200/80 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-indigo-50/40">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {role === 'team_leader' ? 'Messages from Company HR' : 'Sent Messages to Team Leaders'}
                  </h2>
                  {role === 'team_leader' && unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                      {unreadCount} Unread
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {role === 'team_leader'
                    ? 'Internal BEWS messages sent directly to you or your assigned team by Company HR.'
                    : 'Internal BEWS messages sent by Company HR to authorized Team Leaders (stored in Supabase; not sent via Gmail).'}
                </p>
              </div>
            </div>

            {role === 'hr' && (
              <button
                type="button"
                onClick={handleOpenComposer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                <Send className="w-3 h-3" />
                <span>New Message</span>
              </button>
            )}
          </div>

          {messagesLoading && messages.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 animate-pulse">
              Loading internal messages...
            </div>
          ) : messagesError ? (
            <div className="p-6">
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Internal Messaging Unavailable</div>
                  <p className="mt-0.5">{messagesError}</p>
                </div>
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <MailOpen className="w-7 h-7 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">
                {role === 'team_leader'
                  ? 'No messages from Company HR yet.'
                  : 'No internal messages sent to Team Leaders yet.'}
              </div>
              <p className="text-xs text-slate-500">
                {role === 'team_leader'
                  ? 'Internal guidance and follow-up messages from Company HR will appear here automatically.'
                  : 'Use "Send Message to Team Leader" to deliver an internal BEWS message.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {messages.map((msg) => {
                const isUnread = msg.status !== 'read';
                const isOpen = role === 'hr' || openedMessageId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`p-5 transition-colors ${
                      role === 'team_leader' && isUnread ? 'bg-indigo-50/30 hover:bg-indigo-50/50' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div
                      onClick={() => role === 'team_leader' && handleOpenTeamLeaderMessage(msg)}
                      className={role === 'team_leader' ? 'cursor-pointer' : ''}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900">{msg.subject}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                            Team: {msg.team_name || msg.team_id}
                          </span>
                          {isUnread ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                              Unread
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Read{msg.read_at ? ` • ${new Date(msg.read_at).toLocaleString()}` : ''}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-500">
                          {new Date(msg.created_at).toLocaleString()}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                        <span>
                          <strong>From:</strong> {msg.sender_name} ({msg.sender_role})
                        </span>
                        {msg.recipient_name && (
                          <>
                            <span>•</span>
                            <span>
                              <strong>To:</strong> {msg.recipient_name}
                            </span>
                          </>
                        )}
                        {role === 'team_leader' && !isOpen && (
                          <span className="text-indigo-600 font-semibold ml-auto">
                            Click to read full message
                          </span>
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="mt-3 p-3.5 rounded-lg bg-white border border-slate-200/90 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                        {msg.message_content}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Pattern Observation Callout (Strictly hidden for Team Leader) */}
      {role !== 'team_leader' && emailVolume.afterHoursEmailPercent > 0 && receivedEmails.length > 0 && (
        <div className="bg-purple-50/70 border border-purple-200/80 rounded-xl p-4 flex items-center justify-between text-xs text-purple-900">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg text-purple-700">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold">Pattern Finding: </span>
              {emailVolume.afterHoursEmailPercent}% of received email metadata events in this period occurred outside standard working hours.
            </div>
          </div>
          <span className="text-[11px] font-semibold bg-purple-200/60 px-2.5 py-1 rounded text-purple-800 shrink-0">
            Work-Recovery Signal
          </span>
        </div>
      )}

      {/* Actual Communication Activity Trend Chart (Strictly hidden for Team Leader) */}
      {role !== 'team_leader' && afterHoursVelocityTrend.length >= 2 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Communication Timing Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution of actual received Gmail events between working hours and after-hours by date.
              </p>
            </div>
          </div>

          <div className="h-60">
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
                  name="After-Hours (%)"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="normalVolume"
                  name="Working Hours (%)"
                  stroke="#0ea5e9"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* COMPANY HR MODAL COMPOSER: SEND MESSAGE TO TEAM LEADER                */}
      {/* ===================================================================== */}
      {role === 'hr' && composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Send Message to Team Leader</h3>
              </div>
              <button
                type="button"
                onClick={() => !sending && setComposerOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Close message composer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendMessage} className="p-6 space-y-4">
              <div className="text-[11px] bg-blue-50 border border-blue-100 text-blue-900 px-3 py-2 rounded-lg flex items-center gap-2">
                <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  Internal BEWS message stored in Supabase (not sent through Gmail). Sender identity is verified from your authenticated HR session.
                </span>
              </div>

              {composerError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{composerError}</span>
                </div>
              )}

              {recipientsLoading ? (
                <div className="py-4 text-center text-xs text-slate-500 animate-pulse">
                  Loading authorized Team Leaders and Teams from database...
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Recipient — Team Leader
                    </label>
                    <select
                      value={selectedRecipientId}
                      onChange={(e) => handleRecipientChange(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      {teamLeaders.map((tl) => (
                        <option key={tl.id} value={tl.id}>
                          {tl.name} — {tl.email}
                          {tl.teamName ? ` (${tl.teamName})` : ''}
                        </option>
                      ))}
                      <option value="">All authorized Team Leaders for selected team</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Team <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={selectedTargetTeamId}
                      onChange={(e) => setSelectedTargetTeamId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    >
                      <option value="">Select a team...</option>
                      {teamOptions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.department})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subject <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={255}
                      value={msgSubject}
                      onChange={(e) => setMsgSubject(e.target.value)}
                      placeholder="e.g., Sprint workload check-in for Core Engineering"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Message <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder="Write your internal guidance or follow-up message for the Team Leader..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setComposerOpen(false)}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sending || recipientsLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : 'Send Message'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
