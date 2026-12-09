import { Clock, FolderKanban, Hourglass, Users } from 'lucide-react';
import { formatCount, formatHours } from '../utils/formatHours';
import styles from '../report.module.css';

type ReportSummaryCardsProps = {
  regularHours: number;
  overtimeHours: number;
  projectCount: number;
  groupCount: number;
};

const cards = [
  { key: 'regular', label: 'Total Regular Man-hours', icon: Clock },
  { key: 'overtime', label: 'Total Overtime Hours', icon: Hourglass },
  { key: 'projects', label: 'Total Projects', icon: FolderKanban },
  { key: 'groups', label: 'Total Groups', icon: Users },
] as const;

export function ReportSummaryCards({ regularHours, overtimeHours, projectCount, groupCount }: ReportSummaryCardsProps) {
  const values: Record<(typeof cards)[number]['key'], string> = {
    regular: formatHours(regularHours),
    overtime: formatHours(overtimeHours),
    projects: formatCount(projectCount),
    groups: formatCount(groupCount),
  };

  return (
    <div className={styles.cards}>
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article key={card.key} className={styles.card}>
            <span className={styles.cardIcon} aria-hidden="true">
              <Icon size={15} strokeWidth={1.75} />
            </span>
            <div>
              <p className={styles.cardLabel}>{card.label}</p>
              <p className={styles.cardValue}>{values[card.key]}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
