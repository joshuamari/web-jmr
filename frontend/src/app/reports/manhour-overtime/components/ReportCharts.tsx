'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { BuiltReport } from '../utils/reportCalculations';
import { buildManhourChartModel, type ChartMode } from '../utils/chartData';
import { CategoryDistributionChart } from './CategoryDistributionChart';
import { GroupManhourChart } from './GroupManhourChart';
import styles from '../report.module.css';

export function ReportCharts({
  report,
  monthLabel,
  mode,
  onModeChange,
}: {
  report: BuiltReport;
  monthLabel: string;
  mode: ChartMode;
  onModeChange: (mode: ChartMode) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const model = useMemo(() => buildManhourChartModel(report), [report]);
  const panelId = 'manhour-category-charts';

  return (
    <section className={`${styles.chartSection} ${styles.noPrint}`}>
      <div className={styles.chartSectionHead}>
        <button
          type="button"
          className={styles.chartToggle}
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded
            ? <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
            : <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />}
          Work Summary
        </button>
      </div>
      {expanded ? (
        <div id={panelId} className={styles.chartGrid}>
          <GroupManhourChart model={model} monthLabel={monthLabel} mode={mode} onModeChange={onModeChange} />
          <CategoryDistributionChart model={model} monthLabel={monthLabel} />
        </div>
      ) : null}
    </section>
  );
}
