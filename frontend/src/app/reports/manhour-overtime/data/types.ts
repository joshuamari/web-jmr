/**
 * Shape of the man-hour report payload.
 *
 * Backend integration: return this structure for one reporting month.
 * Identifiers are stable keys. Display names are labels only and must not be
 * used as keys. Project columns are derived from `projects`, not hard-coded.
 */

export type RequestType = {
  id: string;
  name: string;
  sortOrder: number;
};

export type Classification = {
  id: string;
  name: string;
  requestTypeId: string;
  sortOrder: number;
};

export type Group = {
  id: string;
  name: string;
  sortOrder: number;
};

export type Employee = {
  id: string;
  employeeNo: string;
  name: string;
  groupId: string;
  sortOrder: number;
};

export type Project = {
  id: string;
  /** Project code shown in the column header and used by search. */
  jrd: string;
  name: string;
  classificationId: string;
  sortOrder: number;
};

/** Regular hours charged to one employee, one project, one month. */
export type RegularEntry = {
  id: string;
  month: string;
  employeeId: string;
  projectId: string;
  /** Zero is a recorded zero. Omit the entry when nothing was recorded. */
  hours: number;
};

/** Overtime charged to one employee, one project, one month. */
export type OvertimeEntry = {
  id: string;
  month: string;
  employeeId: string;
  projectId: string;
  hours: number;
};

export type ReportMonth = {
  id: string;
  label: string;
};

export type ManhourReportPayload = {
  month: string;
  requestTypes: RequestType[];
  classifications: Classification[];
  groups: Group[];
  employees: Employee[];
  projects: Project[];
  regularEntries: RegularEntry[];
  overtimeEntries: OvertimeEntry[];
  /** `all` is every group. `assigned` is only the signed-in user's groups. */
  groupScope: 'all' | 'assigned';
};

/** A table cell. Missing is not the same thing as a recorded zero. */
export type HoursCell =
  | { status: 'value'; hours: number }
  | { status: 'zero' }
  | { status: 'missing' };
