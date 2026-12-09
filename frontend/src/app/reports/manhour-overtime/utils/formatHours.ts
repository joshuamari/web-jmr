import type { HoursCell } from '../data/types';

const hoursFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function roundHours(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function hoursOf(cell: HoursCell): number {
  return cell.status === 'value' ? cell.hours : 0;
}

export function formatHours(hours: number): string {
  return hoursFormat.format(hours);
}

export function formatCount(value: number): string {
  return countFormat.format(value);
}

export function formatHoursCell(cell: HoursCell): {
  text: string;
  title: string;
  kind: 'value' | 'zero' | 'missing';
} {
  if (cell.status === 'missing') {
    return { text: '·', title: 'No recorded entry', kind: 'missing' };
  }
  if (cell.status === 'zero') {
    return { text: '–', title: '0.00', kind: 'zero' };
  }
  const text = formatHours(cell.hours);
  return { text, title: text, kind: 'value' };
}
