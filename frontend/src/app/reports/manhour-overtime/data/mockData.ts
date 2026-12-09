import type {
  Classification,
  Employee,
  Group,
  ManhourReportPayload,
  OvertimeEntry,
  Project,
  RegularEntry,
  ReportMonth,
  RequestType,
} from './types';

/**
 * Mock catalog and month payloads.
 *
 * Replace `getMockPayload` via `loadReport.ts`. Keep this file out of the
 * table components so a real response can use the same types.
 *
 * August 2026 is intentionally empty so the no-data state can be shown.
 * Months without a mock series also return that empty payload.
 * Document Control Group has employees and recorded zero overtime, but no
 * regular project hours.
 */

export const REQUEST_TYPES: RequestType[] = [
  { id: 'req-khi', name: 'KHI Request', sortOrder: 1 },
  { id: 'req-kdt', name: 'KDT Request', sortOrder: 2 },
];

export const CLASSIFICATIONS: Classification[] = [
  { id: 'cls-khi-direct', name: 'KHI Direct', requestTypeId: 'req-khi', sortOrder: 1 },
  { id: 'cls-khi-indirect', name: 'KHI Indirect', requestTypeId: 'req-khi', sortOrder: 2 },
  { id: 'cls-khi-idling', name: 'KHI Indirect (Idling Work)', requestTypeId: 'req-kdt', sortOrder: 3 },
  { id: 'cls-kdt-indirect', name: 'KDT Indirect', requestTypeId: 'req-kdt', sortOrder: 4 },
];

export const EMPTY_REPORT_MONTH = '2026-08';

export const REPORT_MONTHS: ReportMonth[] = [
  { id: '2026-12', label: 'December 2026' },
  { id: '2026-11', label: 'November 2026' },
  { id: '2026-10', label: 'October 2026' },
  { id: '2026-09', label: 'September 2026' },
  { id: EMPTY_REPORT_MONTH, label: 'August 2026' },
];

const DOC_CONTROL_GROUP = 'grp-doc-control';

const MONTH_FACTOR: Record<string, number> = {
  '2026-09': 0.8,
  '2026-10': 1,
  '2026-11': 1.1,
  '2026-12': 1.25,
};

const DIRECT_NAMES = [
  'Boiler Pressure Parts Design for Unit 3 Rehabilitation',
  'Superheater Coil Replacement Study',
  'Economizer Tube Bundle Fabrication',
  'Steam Drum Internal Modification',
  'Burner Management System Upgrade',
  'Air Preheater Seal Replacement',
  'Combined Cycle Expansion Instrumentation Cable Routing and Junction Box Assignment for the West Power Block, Phase 2',
  'Soot Blower Relocation Layout',
  'Flue Gas Duct Expansion Joint',
  'Attemperator Spray Control Design',
  'Windbox Damper Actuator Package',
  'Boiler Casing Insulation Repair',
  'Forced Draft Fan Foundation Load Check',
  'Stack Liner Corrosion Assessment',
  'Blowdown Tank Vent Silencer',
  'Reheater Outlet Header Stress Analysis',
  'Coal Nozzle Tip Wear Investigation',
  'Igniter Gas Skid Piping Isometric',
  'Drum Level Control Valve Sizing',
  'Boiler Chemical Cleaning Procedure',
  'Penthouse Casing Pressure Study',
  'Startup Vent Silencer Procurement Support',
];

const INDIRECT_NAMES = [
  'Vendor Document Review and Comment Consolidation',
  'Site Engineering Technical Support',
  'Construction Interface Coordination',
  'As-Built Drawing Reconciliation',
  'Material Substitution Technical Evaluation',
  'Commissioning Procedure Preparation',
  'Punch List Engineering Closeout',
  'Client Comment Incorporation Workshop',
];

const IDLING_NAMES = [
  'Training and Development Project 001',
  'Research and Development Project 001',
  'R&D Study Project for Heat Recovery Methods',
  'Engineering Software Skills Workshop',
  'Lessons Learned Documentation Program',
  'New Hire Technical Orientation Series',
  'Code and Standard Study Group',
  'Internal Design Review Practice',
  'Knowledge Transfer from Senior Engineers',
  'Cross-Discipline Drafting Practice',
];

const KDT_NAMES = [
  'KDT Activity Projects',
  'Training Projects',
  'GOW Projects',
  'General Office Administration',
  'Department Meeting and Coordination',
  'Quality Management System Support',
  'Proposal and Bidding Assistance',
  'Recruitment Interview Participation',
  'Internal Audit Preparation',
  'Standard Library Maintenance',
  'Safety Toolbox Meeting Coordination',
  'Annual Performance Review Administration',
];

type PersonSeed = { no: string; name: string };

const GROUP_SEEDS: { id: string; name: string; employees: PersonSeed[] }[] = [
  {
    id: 'grp-boiler',
    name: 'Boiler Group',
    employees: [
      { no: '10001', name: 'Aiko Tanabe' },
      { no: '10002', name: 'Kenji Sato' },
      { no: '10003', name: 'Maria Cristina Hernandez-Santos' },
      { no: '10004', name: 'Daniel Cho' },
    ],
  },
  {
    id: 'grp-chemical',
    name: 'Chemical Group',
    employees: [
      { no: '10011', name: 'Priya Nair' },
      { no: '10012', name: 'Luis Fernando Ortega' },
      { no: '10013', name: 'Hannah Berg' },
    ],
  },
  {
    id: 'grp-civil',
    name: 'Civil Group',
    employees: [
      { no: '10021', name: 'Noah Williams' },
      { no: '10022', name: 'Fatima Al-Hassan' },
      { no: '10023', name: 'George Miller' },
    ],
  },
  {
    id: 'grp-electrical',
    name: 'Electrical Engineering Group',
    employees: [
      { no: '10031', name: 'Yuki Nakamura' },
      { no: '10032', name: 'Abdulrahman bin Khalid Al-Mutairi' },
      { no: '10033', name: 'Sophie Laurent' },
      { no: '10034', name: 'James Okonkwo' },
    ],
  },
  {
    id: 'grp-environmental',
    name: 'Environmental Group',
    employees: [
      { no: '10041', name: 'Elena Petrova' },
      { no: '10042', name: 'Chris Dalton' },
      { no: '10043', name: 'Mei Lin' },
    ],
  },
  {
    id: 'grp-piping',
    name: 'Piping Group',
    employees: [
      { no: '10051', name: 'Haruto Takahashi' },
      { no: '10052', name: 'Amelia Brown' },
      { no: '10053', name: 'Rafael Santos' },
    ],
  },
  {
    id: 'grp-instrument',
    name: 'Instrumentation and Control Systems Group',
    employees: [
      { no: '10061', name: 'Nina Kovacs' },
      { no: '10062', name: 'Owen Blake' },
      { no: '10063', name: 'Siti Rahmawati' },
    ],
  },
  {
    id: 'grp-mechanical',
    name: 'Mechanical Equipment Engineering Group',
    employees: [
      { no: '10071', name: 'Thomas Berger' },
      { no: '10072', name: 'Hana Suzuki' },
      { no: '10073', name: 'Victor Almeida' },
    ],
  },
  {
    id: 'grp-qa',
    name: 'Quality Assurance and Field Inspection Coordination Group',
    employees: [
      { no: '10081', name: 'Catherine Brooks' },
      { no: '10082', name: 'Jinwoo Park' },
      { no: '10083', name: 'Laura Schmidt' },
    ],
  },
  {
    id: 'grp-doc-control',
    name: 'Document Control Group',
    employees: [
      { no: '10091', name: 'Helen Park' },
      { no: '10092', name: 'Omar Farouk' },
    ],
  },
];

function buildCatalog(): { groups: Group[]; employees: Employee[] } {
  const groups: Group[] = [];
  const employees: Employee[] = [];
  let employeeOrder = 1;
  GROUP_SEEDS.forEach((seed, groupIndex) => {
    groups.push({ id: seed.id, name: seed.name, sortOrder: groupIndex + 1 });
    seed.employees.forEach((person) => {
      employees.push({
        id: `emp-${person.no}`,
        employeeNo: person.no,
        name: person.name,
        groupId: seed.id,
        sortOrder: employeeOrder,
      });
      employeeOrder += 1;
    });
  });
  return { groups, employees };
}

function buildProjects(): Project[] {
  const specs = [
    { classificationId: 'cls-khi-direct', prefix: 'JRD-D', names: DIRECT_NAMES },
    { classificationId: 'cls-khi-indirect', prefix: 'JRD-N', names: INDIRECT_NAMES },
    { classificationId: 'cls-khi-idling', prefix: 'JRD-I', names: IDLING_NAMES },
    { classificationId: 'cls-kdt-indirect', prefix: 'JRD-K', names: KDT_NAMES },
  ];
  const projects: Project[] = [];
  specs.forEach((spec) => {
    spec.names.forEach((name, index) => {
      const serial = String(index + 1).padStart(3, '0');
      projects.push({
        id: `prj-${spec.classificationId}-${serial}`,
        jrd: `${spec.prefix}-${serial}`,
        name,
        classificationId: spec.classificationId,
        sortOrder: index + 1,
      });
    });
  });
  return projects;
}

const catalog = buildCatalog();

export const GROUPS: Group[] = catalog.groups;
export const EMPLOYEES: Employee[] = catalog.employees;
export const PROJECTS: Project[] = buildProjects();

const payloadCache = new Map<string, ManhourReportPayload>();

export function getMockPayload(month: string): ManhourReportPayload {
  const cached = payloadCache.get(month);
  if (cached) return cached;
  const hasMockSeries = Object.prototype.hasOwnProperty.call(MONTH_FACTOR, month);
  const payload = hasMockSeries ? buildPayload(month) : emptyPayload(month);
  payloadCache.set(month, payload);
  return payload;
}

function emptyPayload(month: string): ManhourReportPayload {
  return {
    month,
    requestTypes: REQUEST_TYPES,
    classifications: CLASSIFICATIONS,
    groups: [],
    employees: [],
    projects: [],
    regularEntries: [],
    overtimeEntries: [],
  };
}

function buildPayload(month: string): ManhourReportPayload {
  const entries = buildEntries(month);
  return {
    month,
    requestTypes: REQUEST_TYPES,
    classifications: CLASSIFICATIONS,
    groups: GROUPS,
    employees: EMPLOYEES,
    projects: PROJECTS,
    regularEntries: entries.regular,
    overtimeEntries: entries.overtime,
  };
}

function buildEntries(month: string): { regular: RegularEntry[]; overtime: OvertimeEntry[] } {
  const factor = MONTH_FACTOR[month] ?? 1;
  const working = EMPLOYEES.filter((employee) => employee.groupId !== DOC_CONTROL_GROUP);
  const regular: RegularEntry[] = [];
  const assigned = new Set<string>();

  working.forEach((employee) => {
    const random = mulberry32(hashString(`${month}:${employee.id}`));
    const count = 6 + Math.floor(random() * 5);
    pickDistinct(PROJECTS, count, random).forEach((project, index) => {
      const recordedZero = index === count - 1 && random() < 0.45;
      const quarters = recordedZero ? 0 : 8 + Math.floor(random() * 97);
      pushRegular(regular, assigned, month, employee.id, project.id, scaleHours(quarters, factor));
    });
  });

  ensureSharedProjects(regular, assigned, working, month, factor);
  ensureRecordedZero(regular, assigned, working, month);

  const overtime: OvertimeEntry[] = EMPLOYEES.map((employee) => {
    if (employee.groupId === DOC_CONTROL_GROUP) {
      return {
        id: `ot-${month}-${employee.id}`,
        month,
        employeeId: employee.id,
        hours: 0,
      };
    }
    const random = mulberry32(hashString(`ot:${month}:${employee.id}`));
    const quarters = random() < 0.22 ? 0 : Math.floor(random() * 61);
    return {
      id: `ot-${month}-${employee.id}`,
      month,
      employeeId: employee.id,
      hours: scaleHours(quarters, 1),
    };
  });

  if (!overtime.some((entry) => entry.hours > 0) && working[0]) {
    const entry = overtime.find((item) => item.employeeId === working[0].id);
    if (entry) entry.hours = 4;
  }

  return { regular, overtime };
}

function ensureSharedProjects(
  regular: RegularEntry[],
  assigned: Set<string>,
  working: Employee[],
  month: string,
  factor: number,
) {
  const employeeById = new Map(EMPLOYEES.map((employee) => [employee.id, employee]));
  const coverage = new Map<string, { groups: Set<string>; employeeIds: Set<string> }>();
  regular.forEach((entry) => {
    const employee = employeeById.get(entry.employeeId);
    if (!employee) return;
    let bucket = coverage.get(entry.projectId);
    if (!bucket) {
      bucket = { groups: new Set(), employeeIds: new Set() };
      coverage.set(entry.projectId, bucket);
    }
    bucket.groups.add(employee.groupId);
    bucket.employeeIds.add(employee.id);
  });

  PROJECTS.forEach((project) => {
    const bucket = coverage.get(project.id) ?? { groups: new Set<string>(), employeeIds: new Set<string>() };
    if (bucket.groups.size >= 2) return;
    const needed = 2 - bucket.groups.size;
    const candidates = working.filter((employee) => !bucket.groups.has(employee.groupId) && !bucket.employeeIds.has(employee.id));
    const random = mulberry32(hashString(`cover:${month}:${project.id}`));
    pickDistinct(candidates, needed, random).forEach((employee) => {
      const quarters = 4 + Math.floor(random() * 40);
      pushRegular(regular, assigned, month, employee.id, project.id, scaleHours(quarters, factor));
      bucket.groups.add(employee.groupId);
      bucket.employeeIds.add(employee.id);
    });
    coverage.set(project.id, bucket);
  });
}

function ensureRecordedZero(
  regular: RegularEntry[],
  assigned: Set<string>,
  working: Employee[],
  month: string,
) {
  if (regular.some((entry) => entry.hours === 0) || working.length === 0 || PROJECTS.length === 0) return;
  const employee = working[0];
  const project = PROJECTS[PROJECTS.length - 1];
  const existing = regular.find((entry) => entry.employeeId === employee.id && entry.projectId === project.id);
  if (existing) {
    existing.hours = 0;
    return;
  }
  pushRegular(regular, assigned, month, employee.id, project.id, 0);
}

function pushRegular(
  regular: RegularEntry[],
  assigned: Set<string>,
  month: string,
  employeeId: string,
  projectId: string,
  hours: number,
) {
  const key = `${employeeId}\u0000${projectId}`;
  if (assigned.has(key)) return;
  assigned.add(key);
  regular.push({
    id: `reg-${month}-${employeeId}-${projectId}`,
    month,
    employeeId,
    projectId,
    hours,
  });
}

function scaleHours(quarters: number, factor: number): number {
  if (quarters <= 0) return 0;
  const scaled = Math.round((quarters / 4) * factor * 4) / 4;
  return scaled > 0 ? scaled : 0.25;
}

function pickDistinct<T>(items: readonly T[], count: number, random: () => number): T[] {
  const pool = items.slice();
  const picked: T[] = [];
  const target = Math.min(count, pool.length);
  while (picked.length < target && pool.length > 0) {
    const index = Math.floor(random() * pool.length);
    const [item] = pool.splice(index, 1);
    picked.push(item);
  }
  return picked;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
