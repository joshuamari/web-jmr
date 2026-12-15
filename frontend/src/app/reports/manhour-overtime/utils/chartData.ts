import type { HoursCell } from '../data/types';
import { formatHours, hoursOf, roundHours } from './formatHours';
import type { BuiltReport, GroupReportRow } from './reportCalculations';

/**
 * Category colors for the man-hour charts. These are the only categories
 * the report charts. Edit the colors here to update both charts, their
 * legends, tooltips, and the Excel images.
 *
 * Hours come from each group's classification totals. Those totals already
 * include overtime, so overtime is not added again. Percentages use only
 * these category values, not Total Regular MH.
 */
export const MANHOUR_CATEGORY_COLORS: Record<string, string> = {
  'khi-direct': '#3980C7',
  'khi-indirect': '#E5AE50',
  'kdt-indirect': '#419E91',
};

const FALLBACK_COLORS = ['#3980C7', '#E5AE50', '#419E91', '#7A8B99'];

export type ChartMode = 'hours' | 'percent';

export const CATEGORY_CHART_NOTE = 'Shows the total hours and percentage of each type of work across all included groups.';

/** Visual floor for a positive donut slice. It does not change hours or percentages. */
export const DONUT_MIN_VISIBLE_ANGLE = 2;

export const DONUT_MIN_SEGMENT_NOTE = 'Very small segments are enlarged for visibility.';

export function groupChartTitle(monthLabel: string): string {
  return chartTitle('Man-hours by Group', monthLabel);
}

export function categoryChartTitle(monthLabel: string): string {
  return chartTitle('Total Man-hours by Category', monthLabel);
}

export function groupChartNote(mode: ChartMode): string {
  if (mode === 'percent') return 'Shows the percentage of each type of work by group.';
  return 'Shows the hours spent on each type of work by group.';
}

function chartTitle(name: string, monthLabel: string): string {
  const month = monthLabel.trim();
  return month ? `${name} — ${month}` : name;
}

export type CategoryStatus = 'value' | 'zero' | 'missing';

export type ChartCategory = {
  id: string;
  name: string;
  color: string;
};

export type GroupCategoryValue = {
  id: string;
  name: string;
  color: string;
  hours: number;
  status: CategoryStatus;
};

export type GroupChartDatum = {
  id: string;
  name: string;
  categories: GroupCategoryValue[];
  total: number;
  totalStatus: CategoryStatus;
};

export type CategoryDistributionDatum = {
  id: string;
  name: string;
  color: string;
  hours: number;
  status: CategoryStatus;
  /** Null when the selected groups have no category hours to share. */
  percent: number | null;
};

export type ManhourChartModel = {
  categories: ChartCategory[];
  /** Lowest category total first. The overall total row is not a group. */
  groups: GroupChartDatum[];
  distribution: CategoryDistributionDatum[];
  totalHours: number;
  totalStatus: CategoryStatus;
};

export type ManhourBarRow = {
  id: string;
  name: string;
  total: number;
  totalLabel: string;
  [categoryId: string]: string | number;
};

export type LegendItem = {
  id: string;
  name: string;
  color: string;
  hours?: string;
  trailing?: string;
};

export function categoryColor(id: string, index = 0): string {
  return MANHOUR_CATEGORY_COLORS[id] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

export function buildManhourChartModel(
  report: BuiltReport,
  groupIds?: readonly string[],
): ManhourChartModel {
  const selected = groupIds ? new Set(groupIds) : null;
  const source = selected
    ? report.groups.filter((group) => selected.has(group.group.id))
    : report.groups;
  const categories = chartCategories(report);
  const groups = source
    .map((group, index) => ({ datum: groupDatum(group, categories), index }))
    .sort((a, b) => a.datum.total - b.datum.total || a.index - b.index)
    .map((item) => item.datum);

  const distribution = categories.map((category) => {
    const cells = source.map((group) => (
      group.totals.hoursByClassification.get(category.id) ?? { status: 'missing' as const }
    ));
    const hours = roundHours(cells.reduce((sum, cell) => sum + hoursOf(cell), 0));
    return {
      ...category,
      hours,
      status: combineStatus(cells.map(cellStatus), hours),
      percent: null as number | null,
    };
  });
  const totalHours = roundHours(distribution.reduce((sum, item) => sum + item.hours, 0));
  const totalStatus = combineStatus(distribution.map((item) => item.status), totalHours);
  const withPercent = distribution.map((item) => ({
    ...item,
    percent: totalHours > 0 && item.status !== 'missing'
      ? (item.hours / totalHours) * 100
      : null,
  }));

  return {
    categories,
    groups,
    distribution: withPercent,
    totalHours,
    totalStatus,
  };
}

export function toBarRows(model: ManhourChartModel, mode: ChartMode): ManhourBarRow[] {
  return model.groups.map((group) => {
    const row: ManhourBarRow = {
      id: group.id,
      name: group.name,
      total: group.total,
      totalLabel: group.totalStatus === 'missing' ? '·' : formatHours(group.total),
    };
    group.categories.forEach((category) => {
      row[category.id] = plottedValue(group.total, category.hours, mode);
    });
    return row;
  });
}

/** A zero group total stays at zero. It is not drawn as a 100% bar. */
export function plottedValue(total: number, hours: number, mode: ChartMode): number {
  if (mode === 'hours') return hours;
  if (total <= 0) return 0;
  return (hours / total) * 100;
}

export function categoryShare(hours: number, total: number, status: CategoryStatus): number | null {
  if (status === 'missing' || total <= 0) return null;
  return (hours / total) * 100;
}

export function formatCategoryHours(status: CategoryStatus, hours: number): string {
  if (status === 'missing') return 'No recorded entry';
  return formatHours(hours);
}

/**
 * Two decimal places. A positive share that would round to 0.00% is shown as
 * "<0.01%" so a recorded contribution is not presented as zero.
 */
export function formatChartPercent(share: number | null): string {
  if (share === null || !Number.isFinite(share)) return '—';
  if (!(share > 0)) return '0.00%';
  const rounded = share.toFixed(2);
  if (rounded === '0.00') return '<0.01%';
  return `${rounded}%`;
}

export function formatTooltipPercent(share: number | null): string {
  return formatChartPercent(share);
}

export function formatLegendPercent(share: number | null): string {
  return formatChartPercent(share);
}

export function formatLegendHours(status: CategoryStatus, hours: number): string {
  if (status === 'missing') return '—';
  return `${formatHours(hours)} MH`;
}

/**
 * Returns the Recharts `minAngle` to pass to the donut, or 0 when every
 * positive slice is already at least {@link DONUT_MIN_VISIBLE_ANGLE} degrees.
 * Zero and missing categories are omitted by the caller and receive no angle.
 */
export function donutMinimumAngle(items: readonly { hours: number }[]): number {
  const positive = items.filter((item) => item.hours > 0);
  if (positive.length < 2) return 0;
  const total = positive.reduce((sum, item) => sum + item.hours, 0);
  if (!(total > 0)) return 0;
  const belowFloor = positive.some((item) => (item.hours / total) * 360 < DONUT_MIN_VISIBLE_ANGLE);
  if (!belowFloor) return 0;
  const largestSafeAngle = (360 / positive.length) - 0.01;
  return Math.min(DONUT_MIN_VISIBLE_ANGLE, Math.max(largestSafeAngle, 0));
}

export function formatAxisHours(value: number): string {
  const digits = Math.abs(value) >= 100 || Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}

export function barLegendItems(model: ManhourChartModel): LegendItem[] {
  return model.categories.map((category) => ({
    id: category.id,
    name: category.name,
    color: category.color,
  }));
}

export function distributionLegendItems(model: ManhourChartModel): LegendItem[] {
  return model.distribution.map((item) => ({
    id: item.id,
    name: item.name,
    color: item.color,
    hours: formatLegendHours(item.status, item.hours),
    trailing: formatLegendPercent(item.percent),
  }));
}

export function distributionEmptyMessage(model: ManhourChartModel): string | null {
  if (model.totalHours > 0) return null;
  if (model.totalStatus === 'zero') {
    return 'Recorded category man-hours are 0.00 for this selection.';
  }
  return 'No category man-hours are recorded for this selection.';
}

function chartCategories(report: BuiltReport): ChartCategory[] {
  return report.requestColumns.flatMap((band) => band.classifications).map((column, index) => ({
    id: column.classification.id,
    name: column.classification.name,
    color: categoryColor(column.classification.id, index),
  }));
}

function groupDatum(group: GroupReportRow, categories: ChartCategory[]): GroupChartDatum {
  const values = categories.map((category) => {
    const cell = group.totals.hoursByClassification.get(category.id);
    const status = cellStatus(cell);
    return {
      ...category,
      hours: hoursOf(cell ?? { status: 'missing' }),
      status,
    };
  });
  const total = roundHours(values.reduce((sum, category) => sum + category.hours, 0));
  return {
    id: group.group.id,
    name: group.group.name,
    categories: values,
    total,
    totalStatus: combineStatus(values.map((category) => category.status), total),
  };
}

function cellStatus(cell: HoursCell | undefined): CategoryStatus {
  if (!cell || cell.status === 'missing') return 'missing';
  if (cell.status === 'zero') return 'zero';
  return 'value';
}

function combineStatus(statuses: CategoryStatus[], total: number): CategoryStatus {
  if (statuses.length === 0 || statuses.every((status) => status === 'missing')) return 'missing';
  if (total === 0) return 'zero';
  return 'value';
}
