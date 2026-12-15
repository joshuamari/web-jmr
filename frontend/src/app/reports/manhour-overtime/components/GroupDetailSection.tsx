'use client';

import { useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { GroupDetailTable } from './GroupDetailTable';
import { buildGroupDetailView } from '../utils/groupDetailView';
import { formatCount, formatHours } from '../utils/formatHours';
import type { BuiltReport, GroupReportRow } from '../utils/reportCalculations';
import styles from '../report.module.css';

export function GroupDetailSection({
  group,
  report,
  expanded,
  showOtBreakdown,
  onToggle,
}: {
  group: GroupReportRow;
  report: BuiltReport;
  expanded: boolean;
  showOtBreakdown: boolean;
  onToggle: () => void;
}) {
  const view = useMemo(() => buildGroupDetailView(group, report), [group, report]);
  const panelId = `group-detail-${group.group.id}`;
  const projectLabel = countLabel(view.projectCount, 'Project', 'Projects');
  const contributorLabel = countLabel(view.contributorCount, 'Contributor', 'Contributors');
  const overtimeLabel = `${formatHours(view.overtimeHours)} OT`;
  const totalLabel = `${formatHours(view.totalHours)} Total MH`;

  return (
    <section className={expanded ? `${styles.groupBlock} ${styles.groupBlockOpen}` : styles.groupBlock}>
      <button
        type="button"
        className={styles.groupHeader}
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span className={styles.groupTitle} title={group.group.name}>{group.group.name}</span>
        <span className={styles.pillCluster}>
          <span className={styles.pill}>{projectLabel}</span>
          <span className={styles.pill}>{contributorLabel}</span>
          <span className={styles.pill}>{overtimeLabel}</span>
          <span className={styles.pill}>{totalLabel}</span>
          {expanded
            ? <ChevronUp size={16} strokeWidth={1.75} className={styles.groupChevron} aria-hidden="true" />
            : <ChevronDown size={16} strokeWidth={1.75} className={styles.groupChevron} aria-hidden="true" />}
        </span>
      </button>
      {expanded ? (
        <div id={panelId}>
          <GroupDetailTable group={group} view={view} showOtBreakdown={showOtBreakdown} />
        </div>
      ) : null}
    </section>
  );
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}
