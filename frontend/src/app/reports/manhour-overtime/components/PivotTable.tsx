'use client';

import { Fragment, useLayoutEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { CategoryMetricCells, CategoryProjectCells, CategoryTitleCells, CategoryValueCells } from './CategoryBreakdownCells';
import { buildDetailColumnPlan, displayedAggregateRows } from '../utils/detailColumnLayout';
import { buildPivotView } from '../utils/pivotView';
import type { BuiltReport } from '../utils/reportCalculations';
import styles from '../report.module.css';

function categoryLockedWidth(plan: { categories: unknown[] }): number {
  return plan.categories.length * PERCENT_WIDTH;
}

function projectNaturalWidth(plan: { categories: { projects: unknown[]; splitProjects: boolean }[] }): number {
  return plan.categories.reduce((sum, category) => {
    const perProject = category.splitProjects ? PROJECT_MH_WIDTH + PROJECT_OT_WIDTH : PROJECT_WIDTH;
    return sum + category.projects.length * perProject;
  }, 0);
}

const GROUP_WIDTH = 200;
const EMP_WIDTH = 80;
const NAME_WIDTH = 184;
const PROJECT_WIDTH = 120;
const PROJECT_MH_WIDTH = 78;
const PROJECT_OT_WIDTH = 52;
const PERCENT_WIDTH = 64;
const TOTAL_WIDTH = 112;

export function PivotTable({
  report,
  showOtBreakdown,
}: {
  report: BuiltReport;
  showOtBreakdown: boolean;
}) {
  const view = useMemo(() => buildPivotView(report), [report]);
  const plan = useMemo(() => buildDetailColumnPlan(
    view.requestColumns,
    displayedAggregateRows(report.groups, report.grand),
    showOtBreakdown,
  ), [view, report, showOtBreakdown]);
  const projectCount = plan.categories.reduce((sum, category) => sum + category.projects.length, 0);
  const lockedWidth = GROUP_WIDTH + EMP_WIDTH + NAME_WIDTH + categoryLockedWidth(plan) + 3 * TOTAL_WIDTH;
  const headerDepth = plan.headerDepth;

  const [projectLayout, setProjectLayout] = useState({ add: 0, remainder: 0 });
  const [sticky, setSticky] = useState({
    empLeft: GROUP_WIDTH,
    nameLeft: GROUP_WIDTH + EMP_WIDTH,
    span: GROUP_WIDTH + EMP_WIDTH + NAME_WIDTH,
    scrollport: 1200,
    top2: 30,
    top3: 30,
  });
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [groupHeader, setGroupHeader] = useState<HTMLTableCellElement | null>(null);
  const [empHeader, setEmpHeader] = useState<HTMLTableCellElement | null>(null);
  const [nameHeader, setNameHeader] = useState<HTMLTableCellElement | null>(null);
  const [classHead, setClassHead] = useState<HTMLTableCellElement | null>(null);
  const [projectRow, setProjectRow] = useState<HTMLTableRowElement | null>(null);

  useLayoutEffect(() => {
    if (!scroller || !groupHeader || !empHeader || !nameHeader) return;
    const locked = lockedWidth;
    const naturalProjects = projectNaturalWidth(plan);
    const measure = () => {
      const port = scroller.clientWidth;
      if (port === 0) return;
      const minTable = locked + naturalProjects;
      let add = 0;
      let remainder = 0;
      if (projectCount > 0 && port > minTable) {
        const extra = port - minTable;
        add = Math.floor(extra / projectCount);
        remainder = extra - add * projectCount;
      }
      setProjectLayout((current) => (
        current.add === add && current.remainder === remainder ? current : { add, remainder }
      ));

      const groupW = groupHeader.offsetWidth;
      const empW = empHeader.offsetWidth;
      const nameW = nameHeader.offsetWidth;
      if (groupW === 0 || empW === 0 || nameW === 0) return;
      const top2 = classHead ? Math.round(classHead.getBoundingClientRect().height) : 0;
      const row2 = projectRow ? Math.round(projectRow.getBoundingClientRect().height) : 0;
      const next = {
        empLeft: groupW,
        nameLeft: groupW + empW,
        span: groupW + empW + nameW,
        scrollport: port,
        top2,
        top3: top2 + row2,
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
    if (classHead) observer.observe(classHead);
    if (projectRow) observer.observe(projectRow);
    return () => observer.disconnect();
  }, [scroller, groupHeader, empHeader, nameHeader, classHead, projectRow, lockedWidth, projectCount, plan]);

  const tableWidth = lockedWidth
    + projectNaturalWidth(plan)
    + projectCount * projectLayout.add
    + projectLayout.remainder;

  return (
    <section className={styles.pivotSection} aria-labelledby="pivot-table-heading">
      <h2 id="pivot-table-heading" className={styles.srOnly}>
        Pivot table of employee man-hours by group and project
      </h2>
      <div
        ref={setScroller}
        className={styles.pivotScroll}
        tabIndex={0}
        aria-labelledby="pivot-table-heading"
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
            {`Employee man-hours for every selected group, with ${view.projectCount} shared project columns, category percentages, and overtime`}
          </caption>
          <colgroup>
            <col style={{ width: GROUP_WIDTH }} />
            <col style={{ width: EMP_WIDTH }} />
            <col style={{ width: NAME_WIDTH }} />
            {plan.categories.flatMap((category, categoryIndex) => {
              const seenBefore = plan.categories
                .slice(0, categoryIndex)
                .reduce((sum, item) => sum + item.projects.length, 0);
              const projectCols = category.projects.flatMap((project, projectIndex) => {
                const index = seenBefore + projectIndex;
                const extra = projectLayout.add + (index === projectCount - 1 ? projectLayout.remainder : 0);
                const base = category.splitProjects ? PROJECT_MH_WIDTH : PROJECT_WIDTH;
                if (!category.splitProjects) {
                  return [<col key={project.id} style={{ width: base + extra }} />];
                }
                return [
                  <col key={`${project.id}-mh`} style={{ width: base + extra }} />,
                  <col key={`${project.id}-ot`} style={{ width: PROJECT_OT_WIDTH }} />,
                ];
              });
              return [
                ...projectCols,
                <col key={`${category.classification.id}-percent`} style={{ width: PERCENT_WIDTH }} />,
              ];
            })}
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
              <CategoryTitleCells plan={plan} onFirst={setClassHead} />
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
            {plan.headerDepth > 1 ? (
              <tr ref={setProjectRow}>
                <CategoryProjectCells plan={plan} />
              </tr>
            ) : null}
            {plan.headerDepth > 2 ? (
              <tr>
                <CategoryMetricCells plan={plan} />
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
                    <CategoryValueCells totals={row.totals} plan={plan} />
                  </tr>
                ))}
                <tr className={styles.groupTotal}>
                  <th colSpan={3} scope="row" className={styles.stickyLead} title={`${group.group.name} Total`}>
                    <span className={styles.totalLabel}>{group.group.name} Total</span>
                  </th>
                  <CategoryValueCells totals={group.totals} plan={plan} />
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className={styles.overallTotal}>
              <th colSpan={3} scope="row" className={styles.stickyLead} title={report.totalLabel}>
                <span className={styles.totalLabel}>{report.totalLabel}</span>
              </th>
              <CategoryValueCells totals={report.grand} plan={plan} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

