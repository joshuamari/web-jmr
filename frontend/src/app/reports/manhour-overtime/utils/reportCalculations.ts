import type {
  Classification,
  Employee,
  HoursCell,
  ManhourReportPayload,
  Project,
  RequestType,
} from '../data/types';
import { hoursOf, roundHours } from './formatHours';

/**
 * Regular hours and overtime are both stored per employee per project.
 * They do not overlap. Total MH = regular + overtime.
 *
 * Group, classification, and project filters change both. Each project cell
 * and each classification column is regular plus overtime. Total Regular MH
 * and Total OT stay separate.
 */

export type ReportFilterState = {
  /** Stable group ids. An empty list matches no groups. */
  groupIds: readonly string[];
  classificationIds: readonly string[];
  projectQuery: string;
};

export type ClassificationColumn = {
  classification: Classification;
  projects: Project[];
};

export type RequestColumn = {
  requestType: RequestType;
  classifications: ClassificationColumn[];
  /** Project columns plus one subtotal column per classification. */
  columnCount: number;
};

export type AggregateRow = {
  regularByProject: Map<string, HoursCell>;
  overtimeByProject: Map<string, HoursCell>;
  /** Regular plus overtime for one project. Shown in the category columns. */
  hoursByProject: Map<string, HoursCell>;
  regularByClassification: Map<string, HoursCell>;
  /** Overtime for one classification, summed from that classification's projects. */
  overtimeByClassification: Map<string, HoursCell>;
  /** Regular plus overtime for one classification. */
  hoursByClassification: Map<string, HoursCell>;
  regularHours: HoursCell;
  overtimeHours: HoursCell;
  totalHours: HoursCell;
};

export type EmployeeReportRow = {
  employee: Employee;
  totals: AggregateRow;
};

export type GroupReportRow = {
  group: ManhourReportPayload['groups'][number];
  employees: EmployeeReportRow[];
  totals: AggregateRow;
};

export type BuiltReport = {
  totalLabel: 'Overall KDT Total' | 'Filtered Total';
  isUnfilteredKdt: boolean;
  noClassificationsSelected: boolean;
  projectFilterActive: boolean;
  classificationFilterActive: boolean;
  requestColumns: RequestColumn[];
  projects: Project[];
  classifications: Classification[];
  groups: GroupReportRow[];
  grand: AggregateRow;
  summary: {
    regularHours: number;
    overtimeHours: number;
    projectCount: number;
    groupCount: number;
  };
};

export function buildReport(payload: ManhourReportPayload, filters: ReportFilterState): BuiltReport {
  const selected = new Set(filters.classificationIds);
  const query = filters.projectQuery.trim().toLowerCase();
  const classifications = payload.classifications
    .filter((classification) => selected.has(classification.id))
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const classOrder = new Map(classifications.map((classification) => [classification.id, classification.sortOrder]));
  const projects = classifications.length === 0
    ? []
    : payload.projects
      .filter((project) => {
        if (!selected.has(project.classificationId)) return false;
        if (query === '') return true;
        return project.name.toLowerCase().includes(query) || project.jrd.toLowerCase().includes(query);
      })
      .slice()
      .sort((a, b) => {
        const classDelta = (classOrder.get(a.classificationId) ?? 0) - (classOrder.get(b.classificationId) ?? 0);
        return classDelta || a.sortOrder - b.sortOrder || a.jrd.localeCompare(b.jrd);
      });

  const regularMap = new Map<string, number>();
  payload.regularEntries.forEach((entry) => {
    const key = entryKey(entry.employeeId, entry.projectId);
    regularMap.set(key, roundHours((regularMap.get(key) ?? 0) + entry.hours));
  });
  const overtimeMap = new Map<string, number>();
  payload.overtimeEntries.forEach((entry) => {
    const key = entryKey(entry.employeeId, entry.projectId);
    overtimeMap.set(key, roundHours((overtimeMap.get(key) ?? 0) + entry.hours));
  });

  const employeesByGroup = new Map<string, Employee[]>();
  payload.employees.forEach((employee) => {
    const list = employeesByGroup.get(employee.groupId);
    if (list) list.push(employee);
    else employeesByGroup.set(employee.groupId, [employee]);
  });
  employeesByGroup.forEach((list) => {
    list.sort((a, b) => a.employeeNo.localeCompare(b.employeeNo, 'en', { numeric: true }));
  });

  const selectedGroupIds = new Set(filters.groupIds);
  const groups = payload.groups
    .filter((group) => selectedGroupIds.has(group.id))
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const selectedEmployeeIds = new Set<string>();
  groups.forEach((group) => {
    (employeesByGroup.get(group.id) ?? []).forEach((employee) => selectedEmployeeIds.add(employee.id));
  });
  const touchedProjectIds = new Set<string>();
  const noteTouched = (map: Map<string, number>) => {
    map.forEach((_hours, key) => {
      const splitAt = key.indexOf('\u0000');
      const employeeId = key.slice(0, splitAt);
      const projectId = key.slice(splitAt + 1);
      if (selectedEmployeeIds.has(employeeId)) touchedProjectIds.add(projectId);
    });
  };
  noteTouched(regularMap);
  noteTouched(overtimeMap);
  const visibleProjects = projects.filter((project) => touchedProjectIds.has(project.id));

  const hourCell = (map: Map<string, number>, employeeId: string, projectId: string): HoursCell => {
    const key = entryKey(employeeId, projectId);
    if (!map.has(key)) return { status: 'missing' };
    const hours = map.get(key) ?? 0;
    return hours === 0 ? { status: 'zero' } : { status: 'value', hours };
  };

  const aggregate = (employeeIds: readonly string[]): AggregateRow => {
    const regularByProject = new Map<string, HoursCell>();
    const overtimeByProject = new Map<string, HoursCell>();
    const hoursByProject = new Map<string, HoursCell>();
    visibleProjects.forEach((project) => {
      const regular = sumCells(employeeIds.map((id) => hourCell(regularMap, id, project.id)));
      const overtime = sumCells(employeeIds.map((id) => hourCell(overtimeMap, id, project.id)));
      regularByProject.set(project.id, regular);
      overtimeByProject.set(project.id, overtime);
      hoursByProject.set(project.id, addRegularAndOt(regular, overtime));
    });
    const regularByClassification = new Map<string, HoursCell>();
    const overtimeByClassification = new Map<string, HoursCell>();
    const hoursByClassification = new Map<string, HoursCell>();
    classifications.forEach((classification) => {
      const classProjects = visibleProjects.filter((project) => project.classificationId === classification.id);
      const empty = classProjects.length === 0;
      regularByClassification.set(
        classification.id,
        empty
          ? { status: 'zero' }
          : sumCells(classProjects.map((project) => regularByProject.get(project.id) ?? { status: 'missing' })),
      );
      overtimeByClassification.set(
        classification.id,
        empty
          ? { status: 'zero' }
          : sumCells(classProjects.map((project) => overtimeByProject.get(project.id) ?? { status: 'missing' })),
      );
      hoursByClassification.set(
        classification.id,
        empty
          ? { status: 'zero' }
          : sumCells(classProjects.map((project) => hoursByProject.get(project.id) ?? { status: 'missing' })),
      );
    });
    const regularHours = classifications.length === 0
      ? { status: 'zero' as const }
      : sumCells(classifications.map((classification) => regularByClassification.get(classification.id) ?? { status: 'missing' }));
    const overtimeHours = visibleProjects.length === 0
      ? { status: 'zero' as const }
      : sumCells(visibleProjects.map((project) => overtimeByProject.get(project.id) ?? { status: 'missing' }));
    return {
      regularByProject,
      overtimeByProject,
      hoursByProject,
      regularByClassification,
      overtimeByClassification,
      hoursByClassification,
      regularHours,
      overtimeHours,
      totalHours: addRegularAndOt(regularHours, overtimeHours),
    };
  };

  const groupRows: GroupReportRow[] = groups.map((group) => {
    const employees = employeesByGroup.get(group.id) ?? [];
    return {
      group,
      employees: employees.map((employee) => ({
        employee,
        totals: aggregate([employee.id]),
      })),
      totals: aggregate(employees.map((employee) => employee.id)),
    };
  });

  const seenEmployees = new Set<string>();
  const grandIds: string[] = [];
  groupRows.forEach((group) => {
    group.employees.forEach((row) => {
      if (seenEmployees.has(row.employee.id)) return;
      seenEmployees.add(row.employee.id);
      grandIds.push(row.employee.id);
    });
  });

  const allClassificationIds = payload.classifications.map((classification) => classification.id);
  const allSelected = allClassificationIds.length > 0
    && allClassificationIds.every((id) => selected.has(id))
    && selected.size === allClassificationIds.length;
  const allGroupsSelected = payload.groups.every((group) => selectedGroupIds.has(group.id));
  const isUnfilteredKdt = payload.groupScope === 'all' && allGroupsSelected && allSelected && query === '';
  const grand = aggregate(grandIds);

  return {
    totalLabel: isUnfilteredKdt ? 'Overall KDT Total' : 'Filtered Total',
    isUnfilteredKdt,
    noClassificationsSelected: classifications.length === 0,
    projectFilterActive: query !== '',
    classificationFilterActive: !allSelected,
    requestColumns: buildRequestColumns(classifications, visibleProjects),
    projects: visibleProjects,
    classifications,
    groups: groupRows,
    grand,
    summary: {
      regularHours: hoursOf(grand.regularHours),
      overtimeHours: hoursOf(grand.overtimeHours),
      projectCount: projects.length,
      groupCount: groupRows.length,
    },
  };
}

export function findReconciliationIssues(report: BuiltReport): string[] {
  const issues: string[] = [];
  const check = (actual: HoursCell, expected: number, label: string) => {
    if (Math.abs(hoursOf(actual) - expected) > 0.001) {
      issues.push(`${label}: expected ${expected} but got ${hoursOf(actual)} (${actual.status})`);
    }
    if (expected > 0 && (actual.status !== 'value' || Math.abs(actual.hours - expected) > 0.001)) {
      issues.push(`${label}: positive total is not a value cell`);
    }
  };
  const sumProject = (rows: AggregateRow[], projectId: string) => roundHours(
    rows.reduce((sum, row) => sum + hoursOf(row.regularByProject.get(projectId) ?? { status: 'missing' }), 0),
  );

  report.groups.forEach((group) => {
    const employeeTotals = group.employees.map((row) => row.totals);
    report.projects.forEach((project) => {
      check(
        group.totals.regularByProject.get(project.id) ?? { status: 'missing' },
        sumProject(employeeTotals, project.id),
        `${group.group.id} ${project.id}`,
      );
    });
    report.classifications.forEach((classification) => {
      const classProjects = report.projects.filter((project) => project.classificationId === classification.id);
      const fromProjects = roundHours(classProjects.reduce(
        (sum, project) => sum + hoursOf(group.totals.regularByProject.get(project.id) ?? { status: 'missing' }),
        0,
      ));
      check(
        group.totals.regularByClassification.get(classification.id) ?? { status: 'missing' },
        fromProjects,
        `${group.group.id} ${classification.id}`,
      );
      const overtimeFromProjects = roundHours(classProjects.reduce(
        (sum, project) => sum + hoursOf(group.totals.overtimeByProject.get(project.id) ?? { status: 'missing' }),
        0,
      ));
      check(
        group.totals.overtimeByClassification.get(classification.id) ?? { status: 'missing' },
        overtimeFromProjects,
        `${group.group.id} ${classification.id} overtime`,
      );
      const categoryTotal = roundHours(
        hoursOf(group.totals.regularByClassification.get(classification.id) ?? { status: 'missing' })
        + hoursOf(group.totals.overtimeByClassification.get(classification.id) ?? { status: 'missing' }),
      );
      check(
        group.totals.hoursByClassification.get(classification.id) ?? { status: 'missing' },
        categoryTotal,
        `${group.group.id} ${classification.id} category total`,
      );
    });
    report.projects.forEach((project) => {
      const projectTotal = roundHours(
        hoursOf(group.totals.regularByProject.get(project.id) ?? { status: 'missing' })
        + hoursOf(group.totals.overtimeByProject.get(project.id) ?? { status: 'missing' }),
      );
      check(
        group.totals.hoursByProject.get(project.id) ?? { status: 'missing' },
        projectTotal,
        `${group.group.id} ${project.id} total`,
      );
    });
    const regularFromClass = roundHours(report.classifications.reduce(
      (sum, classification) => sum + hoursOf(group.totals.regularByClassification.get(classification.id) ?? { status: 'missing' }),
      0,
    ));
    check(group.totals.regularHours, report.classifications.length === 0 ? 0 : regularFromClass, `${group.group.id} regular`);
    const overtimeFromEmployees = roundHours(employeeTotals.reduce((sum, row) => sum + hoursOf(row.overtimeHours), 0));
    check(group.totals.overtimeHours, overtimeFromEmployees, `${group.group.id} overtime`);
    check(group.totals.totalHours, roundHours(hoursOf(group.totals.regularHours) + hoursOf(group.totals.overtimeHours)), `${group.group.id} total`);
  });

  report.projects.forEach((project) => {
    check(
      report.grand.regularByProject.get(project.id) ?? { status: 'missing' },
      sumProject(report.groups.map((group) => group.totals), project.id),
      `grand ${project.id}`,
    );
  });
  const grandRegular = roundHours(report.groups.reduce((sum, group) => sum + hoursOf(group.totals.regularHours), 0));
  const grandOvertime = roundHours(report.groups.reduce((sum, group) => sum + hoursOf(group.totals.overtimeHours), 0));
  check(report.grand.regularHours, grandRegular, 'grand regular');
  check(report.grand.overtimeHours, grandOvertime, 'grand overtime');
  check(report.grand.totalHours, roundHours(hoursOf(report.grand.regularHours) + hoursOf(report.grand.overtimeHours)), 'grand total');
  report.classifications.forEach((classification) => {
    const fromGroups = roundHours(report.groups.reduce(
      (sum, group) => sum + hoursOf(group.totals.regularByClassification.get(classification.id) ?? { status: 'missing' }),
      0,
    ));
    check(report.grand.regularByClassification.get(classification.id) ?? { status: 'missing' }, fromGroups, `grand ${classification.id}`);
    const overtimeFromGroups = roundHours(report.groups.reduce(
      (sum, group) => sum + hoursOf(group.totals.overtimeByClassification.get(classification.id) ?? { status: 'missing' }),
      0,
    ));
    check(
      report.grand.overtimeByClassification.get(classification.id) ?? { status: 'missing' },
      overtimeFromGroups,
      `grand ${classification.id} overtime`,
    );
    const categoryTotal = roundHours(
      hoursOf(report.grand.regularByClassification.get(classification.id) ?? { status: 'missing' })
      + hoursOf(report.grand.overtimeByClassification.get(classification.id) ?? { status: 'missing' }),
    );
    check(
      report.grand.hoursByClassification.get(classification.id) ?? { status: 'missing' },
      categoryTotal,
      `grand ${classification.id} category total`,
    );
  });

  if (Math.abs(report.summary.regularHours - hoursOf(report.grand.regularHours)) > 0.001) {
    issues.push('summary regular does not match the grand total');
  }
  if (Math.abs(report.summary.overtimeHours - hoursOf(report.grand.overtimeHours)) > 0.001) {
    issues.push('summary overtime does not match the grand total');
  }
  if (report.summary.projectCount !== report.projects.length) issues.push('summary project count mismatch');
  if (report.summary.groupCount !== report.groups.length) issues.push('summary group count mismatch');
  return issues;
}

function buildRequestColumns(
  classifications: Classification[],
  projects: Project[],
): RequestColumn[] {
  return classifications.map((classification) => {
    const classProjects = projects
      .filter((project) => project.classificationId === classification.id)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.jrd.localeCompare(b.jrd) || a.name.localeCompare(b.name));
    return {
      requestType: { id: classification.id, name: classification.name, sortOrder: classification.sortOrder },
      classifications: [{ classification, projects: classProjects }],
      columnCount: classProjects.length + 1,
    };
  });
}

export function isRecorded(cell: HoursCell | undefined): boolean {
  return cell !== undefined && cell.status !== 'missing';
}

function sumCells(cells: HoursCell[]): HoursCell {
  let sum = 0;
  let recorded = false;
  cells.forEach((cell) => {
    if (cell.status === 'missing') return;
    recorded = true;
    if (cell.status === 'value') sum = roundHours(sum + cell.hours);
  });
  if (!recorded) return { status: 'missing' };
  if (sum === 0) return { status: 'zero' };
  return { status: 'value', hours: sum };
}

function addRegularAndOt(regular: HoursCell, overtime: HoursCell): HoursCell {
  if (regular.status === 'missing' && overtime.status === 'missing') return { status: 'missing' };
  const total = roundHours(hoursOf(regular) + hoursOf(overtime));
  if (total === 0) return { status: 'zero' };
  return { status: 'value', hours: total };
}

function entryKey(employeeId: string, projectId: string): string {
  return `${employeeId}\u0000${projectId}`;
}
