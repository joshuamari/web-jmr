'use client';

import { useLayoutEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { OtBreakdownSwitch } from './OtBreakdownSwitch';
import { HoursValue } from './HoursValue';
import { PercentValue } from './PercentValue';
import { categoryDenominator, categoryPercent } from '../utils/categoryPercent';
import type { AggregateRow, BuiltReport } from '../utils/reportCalculations';
import styles from '../report.module.css';

export function GroupSummaryTable({
  report,
  showOtBreakdown,
  onShowOtBreakdown,
}: {
  report: BuiltReport;
  showOtBreakdown: boolean;
  onShowOtBreakdown: (show: boolean) => void;
}) {
  const [headRow, setHeadRow] = useState<HTMLTableRowElement | null>(null);
  const [headTop, setHeadTop] = useState(34);
  const classifications = report.requestColumns.flatMap((band) => band.classifications);
  const classificationIds = classifications.map((column) => column.classification.id);

  useLayoutEffect(() => {
    if (!headRow) return;
    const measure = () => {
      const height = Math.round(headRow.getBoundingClientRect().height);
      if (height > 0) setHeadTop((current) => (current === height ? current : height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(headRow);
    return () => observer.disconnect();
  }, [headRow, showOtBreakdown, classifications.length]);

  return (
    <section>
      <div className={`${styles.sectionHead} ${styles.summaryHead}`}>
        <h2>Group Man-hour Summary</h2>
        <OtBreakdownSwitch checked={showOtBreakdown} onCheckedChange={onShowOtBreakdown} />
      </div>
      <div className={styles.summaryScroll}>
        <table
          className={styles.summaryTable}
          style={{
            '--summary-head-top': `${headTop}px`,
            minWidth: showOtBreakdown ? 1280 : 1120,
          } as CSSProperties}
        >
          <caption className={styles.srOnly}>
            Man-hours and category percentages by group. Each category percentage is that category divided by the sum of the category man-hours.
          </caption>
          <colgroup>
            <col className={styles.groupCol} />
            {classifications.flatMap((column) => (
              showOtBreakdown
                ? [
                  <col key={`${column.classification.id}-regular`} className={styles.mhCol} />,
                  <col key={`${column.classification.id}-ot`} className={styles.otCol} />,
                  <col key={`${column.classification.id}-percent`} className={styles.percentColWidth} />,
                ]
                : [
                  <col key={`${column.classification.id}-mh`} className={styles.mhCol} />,
                  <col key={`${column.classification.id}-percent`} className={styles.percentColWidth} />,
                ]
            ))}
            <col className={styles.totalWidth} />
            <col className={styles.totalWidth} />
            <col className={styles.totalWidth} />
          </colgroup>
          <thead>
            <tr ref={setHeadRow}>
              <th className={styles.summaryGroupHead} rowSpan={2} scope="col">Group</th>
              {classifications.map((column) => (
                <th
                  key={column.classification.id}
                  className={styles.classHeadCell}
                  colSpan={showOtBreakdown ? 3 : 2}
                  scope="colgroup"
                >
                  {column.classification.name}
                </th>
              ))}
              <th className={styles.summaryTotalHead} rowSpan={2} scope="col">Total Regular MH</th>
              <th className={styles.summaryTotalHead} rowSpan={2} scope="col">Total OT</th>
              <th className={`${styles.summaryTotalHead} ${styles.totalMhHead}`} rowSpan={2} scope="col">Total MH</th>
            </tr>
            <tr>
              {classifications.flatMap((column) => (
                showOtBreakdown
                  ? [
                    <th key={`${column.classification.id}-regular`} className={styles.summarySubHead} scope="col">Regular</th>,
                    <th key={`${column.classification.id}-ot`} className={styles.summarySubHead} scope="col">OT</th>,
                    <th key={`${column.classification.id}-percent`} className={`${styles.summarySubHead} ${styles.percentHead}`} scope="col">%</th>,
                  ]
                  : [
                    <th key={`${column.classification.id}-mh`} className={styles.summarySubHead} scope="col">MH</th>,
                    <th key={`${column.classification.id}-percent`} className={`${styles.summarySubHead} ${styles.percentHead}`} scope="col">%</th>,
                  ]
              ))}
            </tr>
          </thead>
          <tbody>
            {report.groups.map((group) => (
              <tr key={group.group.id}>
                <th scope="row" className={styles.summaryName} title={group.group.name}>{group.group.name}</th>
                <SummaryNumbers
                  totals={group.totals}
                  classificationIds={classificationIds}
                  showOtBreakdown={showOtBreakdown}
                />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={styles.totalRow}>
              <th scope="row" className={styles.summaryName}>{report.totalLabel}</th>
              <SummaryNumbers
                totals={report.grand}
                classificationIds={classificationIds}
                showOtBreakdown={showOtBreakdown}
              />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function SummaryNumbers({
  totals,
  classificationIds,
  showOtBreakdown,
}: {
  totals: AggregateRow;
  classificationIds: string[];
  showOtBreakdown: boolean;
}) {
  const denominator = categoryDenominator(totals, classificationIds);
  return (
    <>
      {classificationIds.flatMap((id) => {
        const category = totals.hoursByClassification.get(id);
        const percent = (
          <td key={`${id}-percent`} className={`${styles.num} ${styles.percentCol}`}>
            <PercentValue cell={categoryPercent(category, denominator)} />
          </td>
        );
        if (!showOtBreakdown) {
          return [
            <td key={`${id}-mh`} className={styles.num}>
              <HoursValue cell={category} />
            </td>,
            percent,
          ];
        }
        return [
          <td key={`${id}-regular`} className={styles.num}>
            <HoursValue cell={totals.regularByClassification.get(id)} />
          </td>,
          <td key={`${id}-ot`} className={`${styles.num} ${styles.otCol}`}>
            <HoursValue cell={totals.overtimeByClassification.get(id)} />
          </td>,
          percent,
        ];
      })}
      <td className={`${styles.num} ${styles.totalCol}`}><HoursValue cell={totals.regularHours} /></td>
      <td className={`${styles.num} ${styles.totalCol}`}><HoursValue cell={totals.overtimeHours} /></td>
      <td className={`${styles.num} ${styles.totalCol} ${styles.totalMh}`}><HoursValue cell={totals.totalHours} /></td>
    </>
  );
}
