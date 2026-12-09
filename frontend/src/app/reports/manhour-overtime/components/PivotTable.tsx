'use client';

import { Fragment, useLayoutEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { HoursValue } from './HoursValue';
import { buildPivotView } from '../utils/pivotView';
import type { AggregateRow, BuiltReport, RequestColumn } from '../utils/reportCalculations';
import styles from '../report.module.css';

const GROUP_WIDTH = 200;
const EMP_WIDTH = 80;
const NAME_WIDTH = 184;
const PROJECT_WIDTH = 120;
const SUBTOTAL_WIDTH = 108;
const TOTAL_WIDTH = 112;

export function PivotTable({ report }: { report: BuiltReport }) {
  const view = useMemo(() => buildPivotView(report), [report]);
  const classCount = view.requestColumns.reduce((sum, band) => sum + band.classifications.length, 0);
  const lockedWidth = GROUP_WIDTH + EMP_WIDTH + NAME_WIDTH + classCount * SUBTOTAL_WIDTH + 3 * TOTAL_WIDTH;
  const headerDepth = view.requestColumns.length > 0 ? 3 : 1;
  const lastProjectId = view.requestColumns.at(-1)?.classifications.at(-1)?.projects.at(-1)?.id ?? '';

  const [projectLayout, setProjectLayout] = useState({ width: PROJECT_WIDTH, remainder: 0 });
  const [sticky, setSticky] = useState({
    empLeft: GROUP_WIDTH,
    nameLeft: GROUP_WIDTH + EMP_WIDTH,
    span: GROUP_WIDTH + EMP_WIDTH + NAME_WIDTH,
    scrollport: 1200,
    top2: 30,
    top3: 60,
  });
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [groupHeader, setGroupHeader] = useState<HTMLTableCellElement | null>(null);
  const [empHeader, setEmpHeader] = useState<HTMLTableCellElement | null>(null);
  const [nameHeader, setNameHeader] = useState<HTMLTableCellElement | null>(null);
  const [requestHead, setRequestHead] = useState<HTMLTableCellElement | null>(null);
  const [classHead, setClassHead] = useState<HTMLTableCellElement | null>(null);

  useLayoutEffect(() => {
    if (!scroller || !groupHeader || !empHeader || !nameHeader) return;
    const locked = lockedWidth;
    const projectCount = view.projectCount;
    const measure = () => {
      const port = scroller.clientWidth;
      if (port === 0) return;
      const minTable = locked + projectCount * PROJECT_WIDTH;
      let width = PROJECT_WIDTH;
      let remainder = 0;
      if (projectCount > 0 && port > minTable) {
        const extra = port - locked;
        width = Math.floor(extra / projectCount);
        remainder = extra - width * projectCount;
      }
      setProjectLayout((current) => (
        current.width === width && current.remainder === remainder ? current : { width, remainder }
      ));

      const groupW = groupHeader.offsetWidth;
      const empW = empHeader.offsetWidth;
      const nameW = nameHeader.offsetWidth;
      if (groupW === 0 || empW === 0 || nameW === 0) return;
      const top2 = requestHead ? Math.round(requestHead.getBoundingClientRect().height) : 0;
      const classH = classHead ? Math.round(classHead.getBoundingClientRect().height) : 0;
      const next = {
        empLeft: groupW,
        nameLeft: groupW + empW,
        span: groupW + empW + nameW,
        scrollport: port,
        top2,
        top3: top2 + classH,
      };
      setSticky((current) => (
        current.empLeft === next.empLeft
        && current.nameLeft === next.nameLeft
        && current.span === next.span
        && current.scrollport === next.scrollport
        && current.top2 === next.top2
        && current.top3 === next.top3
          ? current
          : next
      ));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(groupHeader);
    observer.observe(empHeader);
    observer.observe(nameHeader);
    if (requestHead) observer.observe(requestHead);
    if (classHead) observer.observe(classHead);
    return () => observer.disconnect();
  }, [scroller, groupHeader, empHeader, nameHeader, requestHead, classHead, lockedWidth, view.projectCount]);

  const tableWidth = lockedWidth + view.projectCount * projectLayout.width + projectLayout.remainder;
  let classHeaderIndex = 0;

  return (
    <section className={styles.pivotSection} aria-labelledby="pivot-table-heading">
      <h2 id="pivot-table-heading" className={styles.srOnly}>
        Pivot table of employee man-hours by group and project
      </h2>
      <div
        ref={setScroller}
        className={styles.pivotScroll}
        style={{
          '--emp-left': `${sticky.empLeft}px`,
          '--name-left': `${sticky.nameLeft}px`,
          '--sticky-span': `${sticky.span}px`,
          '--scrollport': `${sticky.scrollport}px`,
          '--sticky-top-2': `${sticky.top2}px`,
          '--sticky-top-3': `${sticky.top3}px`,
        } as CSSProperties}
      >
        <table className={styles.pivotTable} style={{ width: tableWidth, minWidth: tableWidth }}>
          <caption className={styles.srOnly}>
            {`Employee man-hours for every selected group, with ${view.projectCount} shared project columns, classification subtotals, and monthly overtime`}
          </caption>
          <colgroup>
            <col style={{ width: GROUP_WIDTH }} />
            <col style={{ width: EMP_WIDTH }} />
            <col style={{ width: NAME_WIDTH }} />
            {view.requestColumns.flatMap((band) => band.classifications.flatMap((column) => [
              ...column.projects.map((project) => (
                <col
                  key={project.id}
                  style={{
                    width: project.id === lastProjectId
                      ? projectLayout.width + projectLayout.remainder
                      : projectLayout.width,
                  }}
                />
              )),
              <col key={`${column.classification.id}-subtotal`} style={{ width: SUBTOTAL_WIDTH }} />,
            ]))}
            <col style={{ width: TOTAL_WIDTH }} />
            <col style={{ width: TOTAL_WIDTH }} />
            <col style={{ width: TOTAL_WIDTH }} />
          </colgroup>
          <thead>
            <tr>
              <th ref={setGroupHeader} rowSpan={headerDepth} className={styles.cornerGroup} scope="col">
                <span className={styles.pivotHeadLabel}>Group</span>
              </th>
              <th ref={setEmpHeader} rowSpan={headerDepth} className={styles.cornerEmp} scope="col">
                <span className={styles.pivotHeadLabel}>Emp No.</span>
              </th>
              <th ref={setNameHeader} rowSpan={headerDepth} className={styles.cornerName} scope="col">
                <span className={styles.pivotHeadLabel}>Employee</span>
              </th>
              {view.requestColumns.map((band, bandIndex) => (
                <th
                  key={band.requestType.id}
                  ref={bandIndex === 0 ? setRequestHead : undefined}
                  colSpan={band.columnCount}
                  className={styles.requestHead}
                  scope="colgroup"
                  title={band.requestType.name}
                >
                  <span className={styles.bandLabel}>{band.requestType.name}</span>
                </th>
              ))}
              <th rowSpan={headerDepth} className={styles.totalHead} scope="col">
                <span className={styles.pivotHeadLabel}>Total Regular MH</span>
              </th>
              <th rowSpan={headerDepth} className={styles.totalHead} scope="col">
                <span className={styles.pivotHeadLabel}>Total OT</span>
              </th>
              <th rowSpan={headerDepth} className={`${styles.totalHead} ${styles.totalMhHead}`} scope="col">
                <span className={styles.pivotHeadLabel}>Total MH</span>
              </th>
            </tr>
            {view.requestColumns.length > 0 ? (
              <tr>
                {view.requestColumns.flatMap((band) => band.classifications.map((column) => {
                  const headerIndex = classHeaderIndex;
                  classHeaderIndex += 1;
                  return (
                    <th
                      key={column.classification.id}
                      ref={headerIndex === 0 ? setClassHead : undefined}
                      colSpan={column.projects.length + 1}
                      className={styles.classHead}
                      scope="colgroup"
                      title={column.classification.name}
                    >
                      <span className={styles.bandLabel}>{column.classification.name}</span>
                    </th>
                  );
                }))}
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
                      <span className={styles.pivotHeadLabel}>Subtotal</span>
                    </th>,
                  );
                  return projectHeaders;
                }))}
              </tr>
            ) : null}
          </thead>
          <tbody>
            {report.groups.map((group) => (
              <Fragment key={group.group.id}>
                {group.employees.map((row, index) => (
                  <tr key={row.employee.id} className={styles.employeeRow}>
                    {index === 0 ? (
                      <th
                        rowSpan={group.employees.length}
                        scope="rowgroup"
                        className={styles.stickyGroup}
                        title={group.group.name}
                      >
                        <span className={styles.groupClip}>{group.group.name}</span>
                      </th>
                    ) : null}
                    <td className={styles.stickyEmp} title={row.employee.employeeNo}>
                      <span className={styles.empClip}>{row.employee.employeeNo}</span>
                    </td>
                    <th scope="row" className={styles.stickyName} title={row.employee.name}>
                      <span className={styles.nameClip}>{row.employee.name}</span>
                    </th>
                    <DataCells totals={row.totals} columns={view.requestColumns} />
                  </tr>
                ))}
                <tr className={styles.groupTotal}>
                  <th colSpan={3} scope="row" className={styles.stickyLead} title={`${group.group.name} Total`}>
                    <span className={styles.totalLabel}>{group.group.name} Total</span>
                  </th>
                  <DataCells totals={group.totals} columns={view.requestColumns} />
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className={styles.overallTotal}>
              <th colSpan={3} scope="row" className={styles.stickyLead} title={report.totalLabel}>
                <span className={styles.totalLabel}>{report.totalLabel}</span>
              </th>
              <DataCells totals={report.grand} columns={view.requestColumns} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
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
      <td data-kind="total" className={styles.num}><HoursValue cell={totals.totalHours} /></td>
    </>
  );
}
