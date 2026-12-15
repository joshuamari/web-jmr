import { isRecorded, type BuiltReport, type GroupReportRow, type RequestColumn } from './reportCalculations';

/**
 * Shared project columns for the combined pivot table.
 * A project is included when any selected group has a recorded entry for it,
 * including a recorded zero. Column order stays the report's classification
 * and project order. Values are still read from each row's existing aggregates.
 */
export type PivotView = {
  requestColumns: RequestColumn[];
  projectCount: number;
};

export function requestColumnsForGroups(
  report: BuiltReport,
  groups: readonly GroupReportRow[],
): PivotView {
  const applicable = new Set<string>();
  groups.forEach((group) => {
    report.projects.forEach((project) => {
      const regular = group.totals.regularByProject.get(project.id);
      const overtime = group.totals.overtimeByProject.get(project.id);
      if (isRecorded(regular) || isRecorded(overtime)) applicable.add(project.id);
    });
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

  return { requestColumns, projectCount };
}

export function buildPivotView(report: BuiltReport): PivotView {
  return requestColumnsForGroups(report, report.groups);
}
