import type { ReactNode } from 'react';
import { HoursValue } from './HoursValue';
import { PercentValue } from './PercentValue';
import { categoryDenominator, categoryPercent } from '../utils/categoryPercent';
import { categoryColumnSpan, type CategoryColumnPlan, type DetailColumnPlan } from '../utils/detailColumnLayout';
import type { AggregateRow } from '../utils/reportCalculations';
import type { Project } from '../data/types';
import styles from '../report.module.css';

export function CategoryTitleCells({
  plan,
  onFirst,
}: {
  plan: DetailColumnPlan;
  onFirst?: (node: HTMLTableCellElement | null) => void;
}) {
  return plan.categories.map((category, index) => (
    <th
      key={category.classification.id}
      ref={index === 0 ? onFirst : undefined}
      colSpan={categoryColumnSpan(category)}
      className={styles.classHead}
      scope="colgroup"
      title={category.classification.name}
    >
      <span className={styles.bandLabel}>{category.classification.name}</span>
    </th>
  ));
}

export function CategoryProjectCells({
  plan,
  onFirstProject,
}: {
  plan: DetailColumnPlan;
  onFirstProject?: (node: HTMLTableCellElement | null) => void;
}) {
  const deep = plan.headerDepth === 3;
  let firstProject = true;
  return plan.categories.flatMap((category) => {
    const cells: ReactNode[] = category.projects.map((project) => {
      const ref = firstProject ? onFirstProject : undefined;
      firstProject = false;
      const split = category.splitProjects;
      return (
        <th
          key={project.id}
          ref={ref}
          colSpan={split ? 2 : undefined}
          className={split ? `${styles.projectHead} ${styles.projectHeadSplit}` : styles.projectHead}
          scope="col"
          title={projectTitle(project)}
        >
          <ProjectLabel project={project} />
        </th>
      );
    });
    cells.push(
      <th
        key={`${category.classification.id}-percent`}
        rowSpan={deep ? 2 : undefined}
        className={deep
          ? `${styles.subtotalHead} ${styles.percentHead} ${styles.headerSpan}`
          : `${styles.subtotalHead} ${styles.percentHead}`}
        scope="col"
      >
        %
      </th>,
    );
    return cells;
  });
}

export function CategoryMetricCells({ plan }: { plan: DetailColumnPlan }) {
  if (plan.headerDepth < 3) return null;
  return plan.categories.flatMap((category) => {
    if (!category.splitProjects) return [];
    return category.projects.flatMap((project) => [
      <th key={`${project.id}-mh`} className={styles.metricHead} scope="col">MH</th>,
      <th key={`${project.id}-ot`} className={styles.metricHead} scope="col">OT</th>,
    ]);
  });
}

export function CategoryValueCells({
  totals,
  plan,
}: {
  totals: AggregateRow;
  plan: DetailColumnPlan;
}) {
  const classificationIds = plan.categories.map((category) => category.classification.id);
  const denominator = categoryDenominator(totals, classificationIds);
  return (
    <>
      {plan.categories.flatMap((category) => {
        const id = category.classification.id;
        const categoryHours = totals.hoursByClassification.get(id);
        const cells: ReactNode[] = category.projects.flatMap((project) => (
          category.splitProjects
            ? [
              <td key={`${project.id}-mh`} className={styles.num}>
                <HoursValue cell={totals.hoursByProject.get(project.id)} />
              </td>,
              <td key={`${project.id}-ot`} className={`${styles.num} ${styles.otCol}`}>
                <HoursValue cell={totals.overtimeByProject.get(project.id)} />
              </td>,
            ]
            : [
              <td key={project.id} className={styles.num}>
                <HoursValue cell={totals.hoursByProject.get(project.id)} />
              </td>,
            ]
        ));
        cells.push(
          <td key={`${id}-percent`} data-kind="percent" className={`${styles.num} ${styles.percentCol}`}>
            <PercentValue cell={categoryPercent(categoryHours, denominator)} />
          </td>,
        );
        return cells;
      })}
      <td data-kind="total" className={styles.num}><HoursValue cell={totals.regularHours} /></td>
      <td data-kind="total" className={styles.num}><HoursValue cell={totals.overtimeHours} /></td>
      <td data-kind="total" className={styles.num}><HoursValue cell={totals.totalHours} /></td>
    </>
  );
}

function ProjectLabel({ project }: { project: Project }) {
  return (
    <span className={styles.projectHeadText}>
      {project.jrd ? <span className={styles.jrdCode}>{project.jrd}</span> : null}
      <span className={styles.projectTitle}>{project.name}</span>
    </span>
  );
}

function projectTitle(project: Project): string {
  return project.jrd ? `${project.jrd} — ${project.name}` : project.name;
}

export type { CategoryColumnPlan };
