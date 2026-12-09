import type { HoursCell } from '../data/types';
import { formatHoursCell } from '../utils/formatHours';
import styles from '../report.module.css';

export function HoursValue({ cell }: { cell: HoursCell | undefined }) {
  const view = formatHoursCell(cell ?? { status: 'missing' });
  if (view.kind === 'value') {
    return <span className={styles.value}>{view.text}</span>;
  }
  const className = view.kind === 'zero' ? styles.zero : styles.missing;
  return (
    <span className={className} title={view.title} aria-label={view.title}>
      {view.text}
    </span>
  );
}
