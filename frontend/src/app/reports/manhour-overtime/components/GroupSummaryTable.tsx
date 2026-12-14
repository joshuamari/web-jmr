import { HoursValue } from './HoursValue';
import type { AggregateRow, BuiltReport } from '../utils/reportCalculations';
import styles from '../report.module.css';

export function GroupSummaryTable({ report }: { report: BuiltReport }) {
  return (
    <section>
      <div className={styles.sectionHead}>
        <h2>Group Man-hour Summary</h2>
      </div>
      <div className={styles.summaryScroll}>
        <table className={styles.summaryTable}>
          <caption className={styles.srOnly}>
            Man-hours by group and classification. Each classification includes regular hours and overtime.
          </caption>
          <colgroup>
            <col className={styles.groupCol} />
            {report.requestColumns.flatMap((band) => band.classifications.map((column) => (
              <col key={column.classification.id} />
            )))}
            <col />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th className={styles.summaryGroupHead} scope="col">Group</th>
              {report.requestColumns.flatMap((band) => band.classifications.map((column) => (
                <th
                  key={column.classification.id}
                  className={styles.classHeadCell}
                  scope="col"
                >
                  {column.classification.name}
                </th>
              )))}
              <th className={styles.summaryTotalHead} scope="col">Total Regular MH</th>
              <th className={styles.summaryTotalHead} scope="col">Total OT</th>
              <th className={`${styles.summaryTotalHead} ${styles.totalMhHead}`} scope="col">Total MH</th>
            </tr>
          </thead>
          <tbody>
            {report.groups.map((group) => (
              <tr key={group.group.id}>
                <th scope="row" className={styles.summaryName} title={group.group.name}>{group.group.name}</th>
                <SummaryNumbers totals={group.totals} report={report} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={styles.totalRow}>
              <th scope="row" className={styles.summaryName}>{report.totalLabel}</th>
              <SummaryNumbers totals={report.grand} report={report} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function SummaryNumbers({ totals, report }: { totals: AggregateRow; report: BuiltReport }) {
  return (
    <>
      {report.requestColumns.flatMap((band) => band.classifications.map((column) => (
        <td key={column.classification.id} className={styles.num}>
          <HoursValue cell={totals.hoursByClassification.get(column.classification.id)} />
        </td>
      )))}
      <td className={`${styles.num} ${styles.totalCol}`}><HoursValue cell={totals.regularHours} /></td>
      <td className={`${styles.num} ${styles.totalCol}`}><HoursValue cell={totals.overtimeHours} /></td>
      <td className={`${styles.num} ${styles.totalCol} ${styles.totalMh}`}><HoursValue cell={totals.totalHours} /></td>
    </>
  );
}
