import type { HoursCell } from '../data/types';
import { hoursOf, roundHours } from './formatHours';
import type { AggregateRow } from './reportCalculations';

/**
 * A category percentage uses the same category man-hours as the group chart.
 * The ratio is category hours divided by the sum of those category hours.
 * `ratio` stays unrounded so Excel and the screen can format one decimal
 * without changing the stored hours.
 */
export type PercentCell =
  | { status: 'value'; ratio: number }
  | { status: 'zero' }
  | { status: 'missing' }
  | { status: 'unavailable' };

export function categoryDenominator(totals: AggregateRow, classificationIds: readonly string[]): number {
  return roundHours(classificationIds.reduce((sum, id) => (
    sum + hoursOf(totals.hoursByClassification.get(id) ?? { status: 'missing' })
  ), 0));
}

export function categoryPercent(cell: HoursCell | undefined, denominator: number): PercentCell {
  const category = cell ?? { status: 'missing' };
  if (category.status === 'missing') return { status: 'missing' };
  if (denominator <= 0) return { status: 'unavailable' };
  if (category.status === 'zero' || hoursOf(category) === 0) return { status: 'zero' };
  return { status: 'value', ratio: category.hours / denominator };
}

export function formatPercentRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}
