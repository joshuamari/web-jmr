'use client';

import { useLayoutEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { HoursValue } from './HoursValue';
import type { GroupDetailView } from '../utils/groupDetailView';
import type { AggregateRow, GroupReportRow, RequestColumn } from '../utils/reportCalculations';
import styles from '../report.module.css';

const EMP_WIDTH = 84;
const NAME_WIDTH = 200;
const PROJECT_WIDTH = 122;
const SUBTOTAL_WIDTH = 108;
const TOTAL_WIDTH = 108;

export function GroupDetailTable({
  group,
  view,
}: {
  group: GroupReportRow;
  view: GroupDetailView;
}) {
  const [sticky, setSticky] = useState({
    nameLeft: EMP_WIDTH,
    span: EMP_WIDTH + NAME_WIDTH,
    scrollport: EMP_WIDTH + NAME_WIDTH,
  });
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [empHeader, setEmpHeader] = useState<HTMLTableCellElement | null>(null);
  const [nameHeader, setNameHeader] = useState<HTMLTableCellElement | null>(null);

  useLayoutEffect(() => {
    if (!scroller || !empHeader || !nameHeader) return;
    const measure = () => {
      const empWidth = empHeader.offsetWidth;
      const nameWidth = nameHeader.offsetWidth;
      const port = scroller.clientWidth;
      if (empWidth === 0 || nameWidth === 0 || port === 0) return;
      const next = {
        nameLeft: empWidth,
        span: empWidth + nameWidth,
        scrollport: port,
      };
      setSticky((current) => (
        current.nameLeft === next.nameLeft
        && current.span === next.span
        && current.scrollport === next.scrollport
          ? current
          : next
      ));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(empHeader);
    observer.observe(nameHeader);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller, empHeader, nameHeader]);

  const headerDepth = view.requestColumns.length > 0 ? 3 : 1;
  const classCount = view.requestColumns.reduce((sum, band) => sum + band.classifications.length, 0);
  const minWidth = EMP_WIDTH
    + NAME_WIDTH
    + view.projectCount * PROJECT_WIDTH
    + classCount * SUBTOTAL_WIDTH
    + 3 * TOTAL_WIDTH;

  return (
    <div
      ref={setScroller}
      className={styles.detailScroll}
      style={{
        '--name-left': `${sticky.nameLeft}px`,
        '--sticky-span': `${sticky.span}px`,
        '--scrollport': `${sticky.scrollport}px`,
      } as CSSProperties}
    >
      <table className={styles.detailTable} style={{ width: `max(100%, ${minWidth}px)` }}>
        <caption className={styles.srOnly}>
          {`${group.group.name} employee man-hours by applicable project, with classification subtotals and monthly overtime`}
        </caption>
        <colgroup>
          <col style={{ width: EMP_WIDTH }} />
          <col style={{ width: NAME_WIDTH }} />
          {view.requestColumns.flatMap((band) => band.classifications.flatMap((column) => [
            ...column.projects.map((project) => <col key={project.id} style={{ width: PROJECT_WIDTH }} />),
            <col key={`${column.classification.id}-subtotal`} style={{ width: SUBTOTAL_WIDTH }} />,
          ]))}
          <col style={{ width: TOTAL_WIDTH }} />
          <col style={{ width: TOTAL_WIDTH }} />
          <col style={{ width: TOTAL_WIDTH }} />
        </colgroup>
        <thead>
          <tr>
            <th ref={setEmpHeader} rowSpan={headerDepth} className={styles.cornerEmp} scope="col">Emp No.</th>
            <th ref={setNameHeader} rowSpan={headerDepth} className={styles.cornerName} scope="col">Employee</th>
            {view.requestColumns.map((band) => (
              <th key={band.requestType.id} colSpan={band.columnCount} className={styles.requestHead} scope="colgroup">
                <span className={styles.bandLabel}>{band.requestType.name}</span>
              </th>
            ))}
            <th rowSpan={headerDepth} className={styles.totalHead} scope="col">Total Regular MH</th>
            <th rowSpan={headerDepth} className={styles.totalHead} scope="col">Total OT</th>
            <th rowSpan={headerDepth} className={`${styles.totalHead} ${styles.totalMhHead}`} scope="col">Total MH</th>
          </tr>
          {view.requestColumns.length > 0 ? (
            <tr>
              {view.requestColumns.flatMap((band) => band.classifications.map((column) => (
                <th
                  key={column.classification.id}
                  colSpan={column.projects.length + 1}
                  className={styles.classHead}
                  scope="colgroup"
                  title={column.classification.name}
                >
                  <span className={styles.bandLabel}>{column.classification.name}</span>
                </th>
              )))}
            </tr>
          ) : null}
          {view.requestColumns.length > 0 ? (
            <tr>
              {view.requestColumns.flatMap((band) => band.classifications.flatMap((column) => {
                const projectHeaders = column.projects.map((project) => (
                  <th
                    key={project.id}
                    className={styles.projectHead}
                    scope="col"
                    title={`${project.jrd} — ${project.name}`}
                  >
                    <span className={styles.projectHeadText}>
                      <span className={styles.jrdCode}>{project.jrd}</span>
                      <span className={styles.projectTitle}>{project.name}</span>
                    </span>
                  </th>
                ));
                projectHeaders.push(
                  <th key={`${column.classification.id}-subtotal`} className={styles.subtotalHead} scope="col">
                    Subtotal
                  </th>,
                );
                return projectHeaders;
              }))}
            </tr>
          ) : null}
        </thead>
        <tbody>
          {group.employees.map((employee) => (
            <tr key={employee.employee.id} className={styles.employeeRow}>
              <td className={styles.stickyEmp} title={employee.employee.employeeNo}>{employee.employee.employeeNo}</td>
              <th scope="row" className={styles.stickyName} title={employee.employee.name}>
                <span className={styles.nameClip}>{employee.employee.name}</span>
              </th>
              <DataCells totals={employee.totals} columns={view.requestColumns} />
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className={styles.groupTotal}>
            <th colSpan={2} scope="row" className={styles.stickyLead} title={`${group.group.name} Total`}>
              <span className={styles.totalLabel}>{group.group.name} Total</span>
            </th>
            <DataCells totals={group.totals} columns={view.requestColumns} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function DataCells({ totals, columns }: { totals: AggregateRow; columns: RequestColumn[] }) {
  return (
    <>
      {columns.flatMap((band) => band.classifications.flatMap((column) => {
        const projectCells = column.projects.map((project) => (
          <td key={project.id} className={styles.num}>
            <HoursValue cell={totals.regularByProject.get(project.id)} />
          </td>
        ));
        projectCells.push(
          <td key={`${column.classification.id}-subtotal`} data-kind="subtotal" className={styles.num}>
            <HoursValue cell={totals.regularByClassification.get(column.classification.id)} />
          </td>,
        );
        return projectCells;
      }))}
      <td data-kind="total" className={styles.num}><HoursValue cell={totals.regularHours} /></td>
      <td data-kind="total" className={styles.num}><HoursValue cell={totals.overtimeHours} /></td>
      <td data-kind="total" className={`${styles.num} ${styles.totalMh}`}><HoursValue cell={totals.totalHours} /></td>
    </>
  );
}
