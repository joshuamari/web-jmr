import type { LegendItem } from '../utils/chartData';
import styles from '../report.module.css';

export function CategoryLegend({
  items,
  stacked = false,
}: {
  items: readonly LegendItem[];
  stacked?: boolean;
}) {
  return (
    <ul className={stacked ? `${styles.chartLegend} ${styles.chartLegendStacked}` : styles.chartLegend}>
      {items.map((item) => (
        <li key={item.id} className={styles.chartLegendItem}>
          <span className={styles.chartSwatch} style={{ backgroundColor: item.color }} />
          <span className={styles.chartLegendName}>{item.name}</span>
          {item.hours ? <span className={styles.chartLegendHours}>{item.hours}</span> : null}
          {item.trailing ? <span className={styles.chartLegendValue}>{item.trailing}</span> : null}
        </li>
      ))}
    </ul>
  );
}
