'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, UIEvent } from 'react';
import { CategoryMetricCells, CategoryProjectCells, CategoryTitleCells, CategoryValueCells } from './CategoryBreakdownCells';
import { buildDetailColumnPlan, displayedAggregateRows, type DetailColumnPlan } from '../utils/detailColumnLayout';
import type { GroupDetailView } from '../utils/groupDetailView';
import type { GroupReportRow } from '../utils/reportCalculations';
import styles from '../report.module.css';

const EMP_WIDTH = 84;
const NAME_WIDTH = 200;
const PROJECT_WIDTH = 122;
const PROJECT_MH_WIDTH = 78;
const PROJECT_OT_WIDTH = 52;
const PERCENT_WIDTH = 64;
const TOTAL_WIDTH = 108;

export function GroupDetailTable({
  group,
  view,
  showOtBreakdown,
}: {
  group: GroupReportRow;
  view: GroupDetailView;
  showOtBreakdown: boolean;
}) {
  const [sticky, setSticky] = useState({
    nameLeft: EMP_WIDTH,
    span: EMP_WIDTH + NAME_WIDTH,
    scrollport: EMP_WIDTH + NAME_WIDTH,
  });
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [empHeader, setEmpHeader] = useState<HTMLTableCellElement | null>(null);
  const [nameHeader, setNameHeader] = useState<HTMLTableCellElement | null>(null);
  const headScrollerRef = useRef<HTMLDivElement | null>(null);
  const bodyScrollerRef = useRef<HTMLDivElement | null>(null);
  const scrollLock = useRef(false);
  const setBodyScroller = useCallback((node: HTMLDivElement | null) => {
    bodyScrollerRef.current = node;
    setScroller(node);
  }, []);

  useLayoutEffect(() => {
    if (!scroller || !empHeader || !nameHeader) return;
    const measure = () => {
      const empWidth = empHeader.offsetWidth;
      const nameWidth = nameHeader.offsetWidth;
      const port = scroller.clientWidth;
      if (empWidth === 0 || nameWidth === 0 || port === 0) return;
      const headScroller = headScrollerRef.current;
      if (headScroller && headScroller.scrollLeft !== scroller.scrollLeft) {
        headScroller.scrollLeft = scroller.scrollLeft;
      }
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

  function syncScroll(source: HTMLDivElement) {
    if (scrollLock.current) return;
    const target = source === bodyScrollerRef.current ? headScrollerRef.current : bodyScrollerRef.current;
    if (!target || target.scrollLeft === source.scrollLeft) return;
    scrollLock.current = true;
    target.scrollLeft = source.scrollLeft;
    scrollLock.current = false;
  }

  function onHeadScroll(event: UIEvent<HTMLDivElement>) {
    syncScroll(event.currentTarget);
  }

  function onBodyScroll(event: UIEvent<HTMLDivElement>) {
    syncScroll(event.currentTarget);
  }

  const plan = useMemo(() => buildDetailColumnPlan(
    view.requestColumns,
    displayedAggregateRows([group]),
    showOtBreakdown,
  ), [view, group, showOtBreakdown]);
  const headerDepth = plan.headerDepth;
  const minWidth = detailMinWidth(plan);
  const tableWidth = `max(100%, ${minWidth}px)`;
  const stickyStyle = {
    '--name-left': `${sticky.nameLeft}px`,
    '--sticky-span': `${sticky.span}px`,
    '--scrollport': `${sticky.scrollport}px`,
  } as CSSProperties;

  return (
    <div className={styles.detailFrame} style={stickyStyle}>
      <div className={styles.detailHeadSticky}>
        <div
          ref={headScrollerRef}
          className={styles.detailHeadScroll}
          onScroll={onHeadScroll}
        >
          <table className={styles.detailTable} style={{ width: tableWidth }}>
            <DetailColGroup plan={plan} />
            <thead>
              <DetailHeaderRows
                plan={plan}
                headerDepth={headerDepth}
                empRef={setEmpHeader}
                nameRef={setNameHeader}
              />
            </thead>
          </table>
        </div>
      </div>
      <div
        ref={setBodyScroller}
        className={styles.detailScroll}
        onScroll={onBodyScroll}
      >
        <table className={styles.detailTable} style={{ width: tableWidth }}>
          <caption className={styles.srOnly}>
            {`${group.group.name} employee man-hours by applicable project, with classification subtotals and overtime`}
          </caption>
          <DetailColGroup plan={plan} />
          <tbody>
            {group.employees.map((employee) => (
              <tr key={employee.employee.id} className={styles.employeeRow}>
                <td className={styles.stickyEmp} title={employee.employee.employeeNo}>{employee.employee.employeeNo}</td>
                <th scope="row" className={styles.stickyName} title={employee.employee.name}>
                  <span className={styles.nameClip}>{employee.employee.name}</span>
                </th>
                <CategoryValueCells totals={employee.totals} plan={plan} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={styles.groupTotal}>
              <th colSpan={2} scope="row" className={styles.stickyLead} title={`${group.group.name} Total`}>
                <span className={styles.totalLabel}>{group.group.name} Total</span>
              </th>
              <CategoryValueCells totals={group.totals} plan={plan} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function detailMinWidth(plan: DetailColumnPlan): number {
  return plan.categories.reduce((sum, category) => {
    const perProject = category.splitProjects ? PROJECT_MH_WIDTH + PROJECT_OT_WIDTH : PROJECT_WIDTH;
    return sum + category.projects.length * perProject + PERCENT_WIDTH;
  }, EMP_WIDTH + NAME_WIDTH + 3 * TOTAL_WIDTH);
}

function DetailColGroup({ plan }: { plan: DetailColumnPlan }) {
  return (
    <colgroup>
      <col style={{ width: EMP_WIDTH }} />
      <col style={{ width: NAME_WIDTH }} />
      {plan.categories.flatMap((category) => {
        const projectCols = category.projects.flatMap((project) => (
          category.splitProjects
            ? [
              <col key={`${project.id}-mh`} style={{ width: PROJECT_MH_WIDTH }} />,
              <col key={`${project.id}-ot`} style={{ width: PROJECT_OT_WIDTH }} />,
            ]
            : [<col key={project.id} style={{ width: PROJECT_WIDTH }} />]
        ));
        return [
          ...projectCols,
          <col key={`${category.classification.id}-percent`} style={{ width: PERCENT_WIDTH }} />,
        ];
      })}
      <col style={{ width: TOTAL_WIDTH }} />
      <col style={{ width: TOTAL_WIDTH }} />
      <col style={{ width: TOTAL_WIDTH }} />
    </colgroup>
  );
}

function DetailHeaderRows({
  plan,
  headerDepth,
  empRef,
  nameRef,
}: {
  plan: DetailColumnPlan;
  headerDepth: number;
  empRef: (node: HTMLTableCellElement | null) => void;
  nameRef: (node: HTMLTableCellElement | null) => void;
}) {
  return (
    <>
      <tr>
        <th ref={empRef} rowSpan={headerDepth} className={styles.cornerEmp} scope="col">Emp No.</th>
        <th ref={nameRef} rowSpan={headerDepth} className={styles.cornerName} scope="col">Employee</th>
        <CategoryTitleCells plan={plan} />
        <th rowSpan={headerDepth} className={styles.totalHead} scope="col">Total Regular MH</th>
        <th rowSpan={headerDepth} className={styles.totalHead} scope="col">Total OT</th>
        <th rowSpan={headerDepth} className={`${styles.totalHead} ${styles.totalMhHead}`} scope="col">Total MH</th>
      </tr>
      {plan.headerDepth > 1 ? (
        <tr>
          <CategoryProjectCells plan={plan} />
        </tr>
      ) : null}
      {plan.headerDepth > 2 ? (
        <tr>
          <CategoryMetricCells plan={plan} />
        </tr>
      ) : null}
    </>
  );
}
