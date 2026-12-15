import { requestColumnsForGroups } from './pivotView';
import type { BuiltReport, GroupReportRow, RequestColumn } from './reportCalculations';
import { hoursOf } from './formatHours';

/**
 * Presentation-only view of one group.
 * Applicable projects are the filtered projects that have a recorded entry
 * (including a recorded zero) for this group. Hour totals stay on the
 * aggregates already built for the report.
 */
export type GroupDetailView = {
  requestColumns: RequestColumn[];
  projectCount: number;
  contributorCount: number;
  overtimeHours: number;
  totalHours: number;
};

export function buildGroupDetailView(group: GroupReportRow, report: BuiltReport): GroupDetailView {
  const shared = requestColumnsForGroups(report, [group]);
  const requestColumns: RequestColumn[] = shared.requestColumns;
  const projectCount = shared.projectCount;

  const contributorCount = group.employees.filter((row) => {
    if (row.totals.overtimeHours.status !== 'missing') return true;
    if (row.totals.regularHours.status !== 'missing') return true;
    return false;
  }).length;

  return {
    requestColumns,
    projectCount,
    contributorCount,
    overtimeHours: hoursOf(group.totals.overtimeHours),
    totalHours: hoursOf(group.totals.totalHours),
  };
}
