import React, { useState } from 'react';
import {
  ClipboardList,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Calendar,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { JiraDeadlineStatus, JiraTaskDetail } from '../../types/index.js';

interface JiraTaskDetailsTableProps {
  tasks?: JiraTaskDetail[];
  scope?: string;
  dueSoonWindowDays?: number;
  unavailableReason?: string | null;
  projectKey?: string;
}

const DESCRIPTION_PREVIEW_LIMIT = 120;

function formatDateCell(value?: string | null, fallback: string = 'Not available'): string {
  if (!value) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleDateString('en-CA');
}

function DeadlineStatusBadge({ status }: { status: JiraDeadlineStatus }) {
  switch (status) {
    case 'Overdue':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          Overdue
        </span>
      );
    case 'Due Soon':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          Due Soon
        </span>
      );
    case 'Upcoming':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
          <Calendar className="w-3 h-3 shrink-0" />
          Upcoming
        </span>
      );
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Completed
        </span>
      );
    case 'No Due Date':
    default:
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
          No Due Date
        </span>
      );
  }
}

export const JiraTaskDetailsTable: React.FC<JiraTaskDetailsTableProps> = ({
  tasks = [],
  scope,
  dueSoonWindowDays = 3,
  unavailableReason,
  projectKey = 'KAN',
}) => {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const toggleDescription = (issueKey: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(issueKey)) {
        next.delete(issueKey);
      } else {
        next.add(issueKey);
      }
      return next;
    });
  };

  const overdueCount = tasks.filter((t) => t.deadlineStatus === 'Overdue').length;
  const dueSoonCount = tasks.filter((t) => t.deadlineStatus === 'Due Soon').length;
  const completedCount = tasks.filter((t) => t.deadlineStatus === 'Completed').length;

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
      {/* Section Header */}
      <div className="px-6 py-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2 bg-slate-50/50 print:bg-white">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <ClipboardList className="w-4 h-4 text-blue-600 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900">
              Jira Workload — Assigned Task Details
            </h3>
            <span className="text-[10px] font-mono bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded">
              Project {projectKey}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Actual Jira tasks assigned to this employee, including their status, deadlines and workload information.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-[11px]">
          {scope && (
            <span className="bg-white border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded font-medium">
              {scope}
            </span>
          )}
          <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
            Due-Soon ≤ {dueSoonWindowDays}d
          </span>
        </div>
      </div>

      {/* Content */}
      {unavailableReason && tasks.length === 0 ? (
        <div className="p-6">
          <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Jira Task Details Unavailable</div>
              <p className="mt-0.5 text-rose-700">{unavailableReason}</p>
            </div>
          </div>
        </div>
      ) : tasks.length === 0 ? (
        <div className="p-6 text-xs text-slate-500">
          No Jira tasks are currently assigned to this employee in Project {projectKey}.
        </div>
      ) : (
        <div className="p-6 space-y-3">
          {/* Reconciliation Strip */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-600">
            <span>
              Showing <strong className="text-slate-900">{tasks.length}</strong> actual Jira task{tasks.length === 1 ? '' : 's'} used in workload calculation
            </span>
            <div className="flex items-center gap-2 flex-wrap font-mono">
              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/80">
                Overdue: {overdueCount}
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/80">
                Due Soon: {dueSoonCount}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                Completed: {completedCount}
              </span>
            </div>
          </div>

          {/* Responsive Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Issue Key</th>
                  <th className="py-2.5 px-3 min-w-[160px]">Task Title</th>
                  <th className="py-2.5 px-3 min-w-[220px]">Task Description</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Assignee</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Created Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Due Date</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Deadline Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => {
                  const desc = task.description?.trim() || '';
                  const isLong = desc.length > DESCRIPTION_PREVIEW_LIMIT;
                  const isExpanded = expandedKeys.has(task.issueKey);
                  const previewText = isLong && !isExpanded
                    ? `${desc.slice(0, DESCRIPTION_PREVIEW_LIMIT).trimEnd()}…`
                    : desc;

                  return (
                    <tr key={task.issueKey} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {task.issueKey}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {task.title}
                      </td>
                      <td className="py-3 px-3 text-slate-600 leading-relaxed">
                        {desc ? (
                          <div>
                            <span className="whitespace-pre-line break-words print:hidden">
                              {previewText}
                            </span>
                            <span className="hidden print:inline whitespace-pre-line break-words">
                              {desc}
                            </span>
                            {isLong && (
                              <button
                                type="button"
                                onClick={() => toggleDescription(task.issueKey)}
                                className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-800 print:hidden block"
                              >
                                {isExpanded ? (
                                  <>
                                    Show less <ChevronUp className="w-3 h-3" />
                                  </>
                                ) : (
                                  <>
                                    Show more <ChevronDown className="w-3 h-3" />
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Not available</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                          {task.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {task.priority ? (
                          <span
                            className={`text-[11px] font-semibold ${
                              task.priority.toLowerCase() === 'highest'
                                ? 'text-rose-700'
                                : task.priority.toLowerCase() === 'high'
                                ? 'text-orange-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {task.priority}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Not available</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {task.assignee ? (
                          <div className="flex items-center gap-1.5">
                            <span>{task.assignee}</span>
                            {task.employeeCode && (
                              <span className="px-1.5 py-0.2 rounded bg-slate-900 text-white font-mono text-[10px]">
                                {task.employeeCode}
                              </span>
                            )}
                          </div>
                        ) : task.employeeCode ? (
                          <span className="font-mono text-slate-700">{task.employeeCode}</span>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {formatDateCell(task.createdDate, 'Not available')}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                        {task.dueDate ? (
                          <span className="text-slate-800 font-medium">
                            {formatDateCell(task.dueDate, 'No due date')}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic font-sans">No due date</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <DeadlineStatusBadge status={task.deadlineStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
