import { isRecorded, type BuiltReport, type GroupReportRow, type RequestColumn } from './reportCalculations';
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
  const applicable = new Set<string>();
  report.projects.forEach((project) => {
    const regular = group.totals.regularByProject.get(project.id);
    const overtime = group.totals.overtimeByProject.get(project.id);
    if (isRecorded(regular) || isRecorded(overtime)) applicable.add(project.id);
  });

  const requestColumns: RequestColumn[] = [];
  report.requestColumns.forEach((band) => {
    const classifications = band.classifications
      .map((column) => ({
        classification: column.classification,
        projects: column.projects.filter((project) => applicable.has(project.id)),
      }))
      .filter((column) => column.projects.length > 0);
    if (classifications.length === 0) return;
    const columnCount = classifications.reduce((sum, column) => sum + column.projects.length + 1, 0);
    requestColumns.push({
      requestType: band.requestType,
      classifications,
      columnCount,
    });
  });

  const projectCount = requestColumns.reduce(
    (sum, band) => sum + band.classifications.reduce((inner, column) => inner + column.projects.length, 0),
    0,
  );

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
