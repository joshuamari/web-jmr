'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { GroupDetailSection } from './GroupDetailSection';
import type { BuiltReport } from '../utils/reportCalculations';
import styles from '../report.module.css';

export function GroupDetailTables({ report }: { report: BuiltReport }) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  function toggle(groupId: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  function expandAll() {
    setExpandedIds(new Set(report.groups.map((group) => group.group.id)));
  }

  function collapseAll() {
    setExpandedIds(new Set());
  }

  return (
    <section className={styles.detailSection} aria-labelledby="group-detail-tables-heading">
      <div className={styles.detailPanel}>
        <div className={styles.sectionHead}>
          <h2 id="group-detail-tables-heading">Group Detail Tables</h2>
          <div className={`${styles.toolButtons} ${styles.noPrint}`}>
            <Button type="button" variant="secondary" size="pill" onClick={expandAll}>Expand All</Button>
            <Button type="button" variant="secondary" size="pill" onClick={collapseAll}>Collapse All</Button>
          </div>
        </div>
        <div className={styles.groupList}>
          {report.groups.map((group) => (
            <GroupDetailSection
              key={group.group.id}
              group={group}
              report={report}
              expanded={expandedIds.has(group.group.id)}
              onToggle={() => toggle(group.group.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
