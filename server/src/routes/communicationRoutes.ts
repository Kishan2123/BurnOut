import { Router } from 'express';
import { SEED_COMMUNICATION_ANALYTICS, SEED_TEAMS } from '../data/seedData.js';
import { teamRepository, emailMetadataRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';
import { workplaceDataService } from '../data/workplaceDataService.js';
import { gmailPoller } from '../services/gmailPoller.js';
import { gmailProvider } from '../integrations/gmailProvider.js';

export const communicationRouter = Router();

function generateDefaultWeeklyMeetingTrend(totalHours: number, totalCount: number) {
  const trend = [];
  for (let i = 1; i <= 6; i++) {
    const progress = (i - 1) / 5;
    const hours = Number((totalHours * 0.75 + progress * (totalHours * 0.3)).toFixed(1));
    const count = Math.round(totalCount * 0.75 + progress * (totalCount * 0.3));
    const backToBack = Math.round(count * 0.28);
    trend.push({
      week: `W0${i}`,
      meetingHours: hours,
      meetingsCount: count,
      backToBackCount: backToBack,
    });
  }
  return trend;
}

function generateDefaultAfterHoursVelocityTrend(afterHoursPct: number) {
  const trend = [];
  const baseAfter = Math.max(5, afterHoursPct - 15);
  for (let i = 1; i <= 6; i++) {
    const progress = (i - 1) / 5;
    const after = Math.round(baseAfter + progress * (afterHoursPct - baseAfter));
    trend.push({
      week: `W0${i}`,
      normalVolume: 100 - after,
      afterHoursVolume: after,
    });
  }
  return trend;
}

communicationRouter.get('/', async (req, res) => {
  const { teamId, range } = req.query as { teamId?: string; range?: string };
  const isAllTeams = !teamId || teamId.toLowerCase() === 'all';
  const targetTeamId = isAllTeams ? 'all' : teamId;

  // LIVE MODE: Strictly real incoming Gmail metadata + Supabase (NEVER synthetic CSV or fake numbers)
  if (!envConfig.isDemoMode) {
    try {
      const dbTeam = !isAllTeams && isSupabaseConfigured()
        ? await teamRepository.getTeamById(targetTeamId).catch(() => null)
        : null;

      // Retrieve actual received Gmail metadata events (newest first), honoring team & date filters
      const receivedEmails = await emailMetadataRepository.getUnifiedLiveEmailEvents({
        limit: 100,
        teamId: targetTeamId,
        range,
      });

      const totalEmails = receivedEmails.length;
      const afterHoursCount = receivedEmails.filter((e) => e.isAfterHours).length;
      const workingHoursCount = totalEmails - afterHoursCount;
      const afterHoursPct = totalEmails > 0 ? Math.round((afterHoursCount / totalEmails) * 100) : 0;

      // Group real received emails by calendar date (oldest -> newest) for truthful trend chart
      const byDateMap = new Map<string, { total: number; afterHours: number }>();
      for (const ev of [...receivedEmails].reverse()) {
        const d = new Date(ev.receivedAt);
        if (Number.isNaN(d.getTime())) continue;
        const label = d.toLocaleDateString('en-CA'); // YYYY-MM-DD
        const cur = byDateMap.get(label) || { total: 0, afterHours: 0 };
        cur.total += 1;
        if (ev.isAfterHours) cur.afterHours += 1;
        byDateMap.set(label, cur);
      }

      const afterHoursVelocityTrend =
        byDateMap.size >= 2
          ? Array.from(byDateMap.entries()).map(([dateLabel, counts]) => {
              const afterPct = Math.round((counts.afterHours / counts.total) * 100);
              return {
                week: dateLabel,
                normalVolume: 100 - afterPct,
                afterHoursVolume: afterPct,
                totalEvents: counts.total,
              };
            })
          : [];

      const pollerStatus = gmailPoller.getStatus();
      const gmailStatus = gmailProvider.getStatus();

      return res.json({
        teamId: targetTeamId,
        teamName: isAllTeams
          ? 'All Teams (Organization-Wide Telemetry)'
          : dbTeam
          ? dbTeam.name
          : targetTeamId,
        range: range || 'All Time',
        emailVolume: {
          totalEmailsWeekly: totalEmails,
          totalEmails,
          workingHoursCount,
          afterHoursCount,
          afterHoursEmailPercent: afterHoursPct,
          afterHoursDeltaVsBaseline: 0,
          avgResponseLatencyHours: 0,
        },
        receivedEmails,
        meetings: null,
        weeklyMeetingTrend: [],
        afterHoursVelocityTrend,
        poller: {
          isRunning: pollerStatus.isRunning,
          intervalSeconds: pollerStatus.intervalMs / 1000,
          isGmailConnected: gmailStatus.connected,
          status: gmailStatus.status,
          statusNote: gmailStatus.statusNote,
          lastPollTimestamp: pollerStatus.lastPollTimestamp,
          lastPollStatus: pollerStatus.lastPollStatus,
          monitoredMailbox: pollerStatus.monitoredMailbox,
          monitoredEmployeeEmail: pollerStatus.monitoredEmployeeEmail,
        },
        integrations: [
          {
            name: 'Google Gmail (Metadata API)',
            status: gmailStatus.connected ? 'Connected' : gmailStatus.status,
            type: 'Read-Only Header & Timestamp Metadata (Zero Body Inspection)',
          },
        ],
        metadataPrivacyDeclaration: {
          strictExclusion: [
            'Email body contents and message text',
            'Email attachments and embedded files',
            'Private 1:1 and channel chat content',
            'Audio/video meeting recordings and transcripts',
          ],
          complianceStandard: 'Privacy-First Metadata-Only Architecture (gmail.readonly headers)',
        },
        isLiveMode: true,
        dataSource: gmailStatus.connected
          ? 'Live Gmail Metadata API + Supabase PostgreSQL'
          : 'Supabase PostgreSQL (Live Gmail Metadata Records)',
      });
    } catch (err: any) {
      console.error('[CommunicationRoutes] Live query error:', err.message);
      return res.status(500).json({
        error: `Communication telemetry retrieval failed in LIVE MODE: ${err.message}`,
        isLiveMode: true,
      });
    }
  }

  // Demo Mode ONLY (DEMO_MODE=true): calculate from workplaceData.csv
  const records = workplaceDataService.filterRecords(targetTeamId);
  const team = SEED_TEAMS.find((t) => t.id === targetTeamId) || SEED_TEAMS[0];

  if (records.length > 0) {
    const latestRec = records[records.length - 1];
    const baseRec = records[0];

    const totalEmails = latestRec.communication_count * 4;
    const afterHoursPct = Math.round(latestRec.after_hours_activity);
    const deltaAfterHours = Math.round(afterHoursPct - baseRec.after_hours_activity);
    const meetingCount = latestRec.meeting_count * 2;
    const meetingHours = latestRec.meeting_duration_hours;
    const meetingLoadIndex = Math.min(100, Math.round((meetingHours / 30) * 100));
    const avgDurationMinutes = 45;
    const backToBackCount = Math.round(meetingCount * 0.28);

    const weeklyMeetingTrend = generateDefaultWeeklyMeetingTrend(meetingHours, meetingCount);
    const afterHoursVelocityTrend = generateDefaultAfterHoursVelocityTrend(afterHoursPct);

    return res.json({
      teamId: targetTeamId,
      teamName: team.name,
      emailVolume: {
        totalEmailsWeekly: totalEmails,
        afterHoursEmailPercent: afterHoursPct,
        afterHoursDeltaVsBaseline: deltaAfterHours,
        avgResponseLatencyHours: 1.4,
      },
      meetings: {
        meetingsPerWeek: meetingCount,
        totalMeetingHours: meetingHours,
        avgDurationMinutes,
        backToBackCount,
        meetingLoadIndex,
      },
      meetingMetrics: {
        weeklyMeetingCount: meetingCount,
        totalWeeklyMeetingHours: meetingHours,
        avgMeetingDurationMinutes: avgDurationMinutes,
        meetingHoursDeltaVsBaseline: Number((meetingHours - baseRec.meeting_duration_hours).toFixed(1)),
        meetingLoadIndex,
      },
      weeklyMeetingTrend,
      afterHoursVelocityTrend,
      patternFinding: {
        summary: `After-hours email activity increased by ${deltaAfterHours}% compared to the previous 4-week baseline. Average response latency during evening hours is 1.4 hours, signaling an implicit pressure to reply.`,
        riskCategory: 'Work-Recovery Risk',
        severity: deltaAfterHours > 15 ? 'HIGH' : 'MODERATE',
      },
      channelActivityDistribution: [
        { channel: 'Sprint Standups', weeklyHours: Number((meetingHours * 0.35).toFixed(1)), count: 10 },
        { channel: 'Design Reviews', weeklyHours: Number((meetingHours * 0.25).toFixed(1)), count: 6 },
        { channel: 'Architecture Sync', weeklyHours: Number((meetingHours * 0.25).toFixed(1)), count: 5 },
        { channel: '1:1 Meetings', weeklyHours: Number((meetingHours * 0.15).toFixed(1)), count: 8 },
      ],
      responseLatencyByTimeOfDay: [
        { timeBlock: '09:00 - 12:00', avgLatencyMinutes: 20, volumePercent: 38 },
        { timeBlock: '12:00 - 14:00', avgLatencyMinutes: 42, volumePercent: 15 },
        { timeBlock: '14:00 - 18:00', avgLatencyMinutes: 25, volumePercent: 35 },
        { timeBlock: '18:00 - 23:00', avgLatencyMinutes: 84, volumePercent: afterHoursPct },
      ],
      integrations: [
        { name: 'Microsoft Outlook', status: 'Connected', type: 'Email Metadata (Timestamp & Volume Only)' },
        { name: 'Microsoft Teams', status: 'Connected', type: 'Call Duration & Presence Schedule Metadata' },
      ],
      metadataPrivacyDeclaration: {
        strictExclusion: [
          'Email subject lines and body contents',
          'Private 1:1 and channel Teams chats',
          'Audio/video meeting recordings and transcripts',
          'Personal recipient addresses',
        ],
        complianceStandard: 'ISO/IEC 27701 & Differential Privacy (ε=0.5)',
      },
      isLiveMode: false,
      dataSource: 'Synthetic Prototype Dataset (Demo Mode)',
    });
  }

  // Fallback to static seed
  const analytics = SEED_COMMUNICATION_ANALYTICS[targetTeamId] || SEED_COMMUNICATION_ANALYTICS['team_eng'];
  res.json({
    ...analytics,
    teamName: team.name,
    isLiveMode: false,
    dataSource: 'Synthetic Prototype Dataset (Demo Mode)',
  });
});

