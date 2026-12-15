import type { HoursCell, Project, Classification } from '../data/types';
import type { AggregateRow, GroupReportRow, RequestColumn } from './reportCalculations';

/**
 * Presentation columns for a detail table.
 * Category subtotal columns are never shown. The percentage column stays.
 * When overtime breakdown is on, each project is Man-hours plus that
 * project's recorded overtime. A table with one category and one project
 * keeps a single man-hour column when that project already equals the
 * row totals, including overtime.
 */
export type CategoryColumnPlan = {
  classification: Classification;
  projects: Project[];
  /** Each project is shown as MH and OT. */
  splitProjects: boolean;
};

export type DetailColumnPlan = {
  categories: CategoryColumnPlan[];
  /** 1 when the table has no project columns, otherwise 2 or 3. */
  headerDepth: number;
};

export function displayedAggregateRows(
  groups: readonly GroupReportRow[],
  grand?: AggregateRow,
): AggregateRow[] {
  const rows = groups.flatMap((group) => [
    ...group.employees.map((employee) => employee.totals),
    group.totals,
  ]);
  if (grand) rows.push(grand);
  return rows;
}

export function categoryColumnSpan(category: CategoryColumnPlan): number {
  return category.projects.length * (category.splitProjects ? 2 : 1) + 1;
}

export function buildDetailColumnPlan(
  columns: readonly RequestColumn[],
  rows: readonly AggregateRow[],
  showOtBreakdown: boolean,
): DetailColumnPlan {
  const categories = columns.flatMap((band) => band.classifications);
  const sole = categories.length === 1 && categories[0].projects.length === 1
    ? categories[0]
    : null;
  const accountedFor = sole !== null && rows.every((row) => (
    projectAccountsForTotals(sole.projects[0].id, sole.classification.id, row)
  ));
  const splitProjects = showOtBreakdown && !accountedFor;
  const plans = categories.map((column) => ({
    classification: column.classification,
    projects: column.projects,
    splitProjects,
  }));
  const headerDepth = plans.length === 0 ? 1 : (splitProjects ? 3 : 2);
  return { categories: plans, headerDepth };
}

function projectAccountsForTotals(
  projectId: string,
  classificationId: string,
  row: AggregateRow,
): boolean {
  return sameCell(row.hoursByProject.get(projectId), row.hoursByClassification.get(classificationId))
    && sameCell(row.regularByProject.get(projectId), row.regularByClassification.get(classificationId))
    && sameCell(row.overtimeByProject.get(projectId), row.overtimeByClassification.get(classificationId))
    && sameCell(row.hoursByProject.get(projectId), row.totalHours)
    && sameCell(row.regularByProject.get(projectId), row.regularHours)
    && sameCell(row.overtimeByProject.get(projectId), row.overtimeHours);
}

function sameCell(left: HoursCell | undefined, right: HoursCell | undefined): boolean {
  const a = left ?? { status: 'missing' as const };
  const b = right ?? { status: 'missing' as const };
  if (a.status !== b.status) return false;
  if (a.status === 'value' && b.status === 'value') return a.hours === b.hours;
  return true;
}
