import type { PercentCell } from '../utils/categoryPercent';
import { formatPercentRatio } from '../utils/categoryPercent';
import styles from '../report.module.css';

export function PercentValue({ cell }: { cell: PercentCell }) {
  if (cell.status === 'value') {
    return <span className={styles.percentValue}>{formatPercentRatio(cell.ratio)}</span>;
  }
  if (cell.status === 'zero') {
    return <span className={styles.percentValue} title="0.0%">0.0%</span>;
  }
  if (cell.status === 'unavailable') {
    return (
      <span className={styles.missing} title="Percentage unavailable" aria-label="Percentage unavailable">
        —
      </span>
    );
  }
  return (
    <span className={styles.missing} title="No recorded entry" aria-label="No recorded entry">
      ·
    </span>
  );
}
