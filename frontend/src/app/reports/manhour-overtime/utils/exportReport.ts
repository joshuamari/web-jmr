import type { HoursCell } from '../data/types';
import { buildGroupDetailView } from './groupDetailView';
import type { GroupDetailView } from './groupDetailView';
import { categoryDenominator, categoryPercent, type PercentCell } from './categoryPercent';
import { buildDetailColumnPlan, categoryColumnSpan, displayedAggregateRows, type DetailColumnPlan } from './detailColumnLayout';
import { requestColumnsForGroups } from './pivotView';
import { roundHours } from './formatHours';
import type { AggregateRow, BuiltReport, GroupReportRow } from './reportCalculations';

/**
 * Browser-only Excel export. The download is a real Office Open XML (.xlsx)
 * package, so Excel does not warn that the extension and the file contents
 * disagree. Freeze panes, merged headers, fills, and numeric formats are
 * written into that package.
 *
 * Values come from the calculated report, not from the rendered tables, so
 * collapsed groups are still included.
 */

export type DetailLayout = 'separate' | 'combined';

export type ExportChartImages = {
  groupPng: Uint8Array;
  distributionPng: Uint8Array;
  groupWidthPx: number;
  groupHeightPx: number;
  distributionWidthPx: number;
  distributionHeightPx: number;
};

export type ExportSelection = {
  includeSummary: boolean;
  includeDetails: boolean;
  includeCharts: boolean;
  groupIds: readonly string[];
  layout: DetailLayout;
  chartImages?: ExportChartImages;
  showSummaryOTBreakdown: boolean;
  showDetailOTBreakdown: boolean;
};

export type WorkbookContext = {
  monthId: string;
  monthLabel: string;
  groupLabel: string;
  classificationLabel: string;
  projectQuery: string;
};

const INVALID_SHEET_CHARS = /[\\/?*[\]:]/g;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NUMBER_FORMAT = '#,##0.00;-#,##0.00;0.00';
const PERCENT_FORMAT = '0.0%';

const STYLE_INDEX: Record<string, number> = {
  text: 1,
  empNo: 2,
  title: 3,
  sectionTitle: 4,
  request: 5,
  classHead: 6,
  projectHead: 7,
  corner: 8,
  totalHead: 9,
  number: 10,
  subtotalNum: 11,
  groupLabel: 12,
  groupNum: 13,
  totalName: 14,
  totalNum: 15,
  percent: 16,
  percentSubtotal: 17,
  percentTotal: 18,
};

type SheetCell = {
  style: string;
  value?: string | number;
  type?: 'string' | 'number';
  mergeAcross?: number;
  mergeDown?: number;
  index?: number;
};

type SheetRow = {
  cells: SheetCell[];
  height?: number;
};

type SheetPicture = {
  name: string;
  bytes: Uint8Array;
  col: number;
  colOff: number;
  row: number;
  rowOff: number;
  cx: number;
  cy: number;
};

type BuiltSheet = {
  rows: SheetRow[];
  widths: number[];
  freezeRows: number;
  freezeColumns: number;
  pictures?: SheetPicture[];
};

type NamedSheet = {
  name: string;
  sheet: BuiltSheet;
};

export function exportFileName(monthLabel: string): string {
  const slug = monthLabel.trim().replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'Report';
  return `Manhour_Category_${slug}.xlsx`;
}

export function countExportWorksheets(selection: {
  includeSummary: boolean;
  includeDetails: boolean;
  groupCount: number;
  layout: DetailLayout;
}): number {
  if (selection.groupCount <= 0) return 0;
  if (!selection.includeSummary && !selection.includeDetails) return 0;
  if (!selection.includeDetails) return 1;
  if (selection.layout === 'combined') return selection.includeSummary ? 2 : 1;
  return (selection.includeSummary ? 1 : 0) + selection.groupCount;
}

export function downloadConfiguredWorkbook(
  report: BuiltReport,
  context: WorkbookContext,
  selection: ExportSelection,
) {
  const bytes = buildConfiguredWorkbook(report, context, selection);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFileName(context.monthLabel);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildConfiguredWorkbook(
  report: BuiltReport,
  _context: WorkbookContext,
  selection: ExportSelection,
): Uint8Array {
  const groups = selectedGroups(report, selection.groupIds);
  const worksheetCount = countExportWorksheets({
    includeSummary: selection.includeSummary,
    includeDetails: selection.includeDetails,
    groupCount: groups.length,
    layout: selection.layout,
  });
  if (worksheetCount === 0) {
    throw new Error('Choose report content and at least one group before exporting.');
  }

  const allGroupsSelected = groups.length === report.groups.length;
  const totalLabel = allGroupsSelected
    ? report.totalLabel
    : 'Selected Groups Total';
  const grand = allGroupsSelected ? report.grand : sumEmployeeAggregates(groups, report);
  const usedNames = new Set<string>();
  const sheets: NamedSheet[] = [];

  if (selection.includeSummary) {
    const chartImages = selection.includeCharts ? selection.chartImages : undefined;
    if (selection.includeCharts && !hasChartImages(chartImages)) {
      throw new Error('Chart images are missing.');
    }
    sheets.push({
      name: uniqueSheetName('Group Summary', usedNames),
      sheet: summarySheet(report, groups, grand, totalLabel, selection.showSummaryOTBreakdown, chartImages),
    });
  }

  if (selection.includeDetails && selection.layout === 'separate') {
    groups.forEach((group) => {
      const view = buildGroupDetailView(group, report);
      sheets.push({
        name: uniqueSheetName(group.group.name, usedNames),
        sheet: groupDetailSheet(group, view, selection.showDetailOTBreakdown),
      });
    });
  }

  if (selection.includeDetails && selection.layout === 'combined') {
    sheets.push({
      name: uniqueSheetName('Group Details', usedNames),
      sheet: combinedDetailSheet(groups, report, selection.showDetailOTBreakdown),
    });
  }

  return packageWorkbook(sheets);
}

function summarySheet(
  report: BuiltReport,
  groups: GroupReportRow[],
  grand: AggregateRow,
  totalLabel: string,
  showOtBreakdown: boolean,
  chartImages?: ExportChartImages,
): BuiltSheet {
  const classColumns = report.requestColumns.flatMap((band) => band.classifications);
  const subCount = showOtBreakdown ? 3 : 2;
  const header = row([
    textCell('Group', 'corner', undefined, 1),
    ...classColumns.map((column) => textCell(column.classification.name, 'classHead', subCount - 1)),
    textCell('Total Regular MH', 'totalHead', undefined, 1),
    textCell('Total OT', 'totalHead', undefined, 1),
    textCell('Total MH', 'totalHead', undefined, 1),
  ], 22);
  const subHeaders = classColumns.flatMap((column, index) => {
    const labels = showOtBreakdown ? ['Regular', 'OT', '%'] : ['MH', '%'];
    return labels.map((label, labelIndex) => textCell(
      label,
      'classHead',
      undefined,
      undefined,
      index === 0 && labelIndex === 0 ? 2 : undefined,
    ));
  });
  const headerSub = row(subHeaders, 18);
  const body = groups.map((group) => row([
    textCell(group.group.name, 'text'),
    ...classificationNumbers(group.totals, report, 'number', 'percent', showOtBreakdown),
    hoursCell(group.totals.regularHours, 'totalNum'),
    hoursCell(group.totals.overtimeHours, 'totalNum'),
    hoursCell(group.totals.totalHours, 'totalNum'),
  ]));
  body.push(row([
    textCell(totalLabel, 'totalName'),
    ...classificationNumbers(grand, report, 'totalNum', 'percentTotal', showOtBreakdown),
    hoursCell(grand.regularHours, 'totalNum'),
    hoursCell(grand.overtimeHours, 'totalNum'),
    hoursCell(grand.totalHours, 'totalNum'),
  ]));
  const widths = [210];
  classColumns.forEach(() => {
    if (showOtBreakdown) widths.push(84, 64, 56);
    else widths.push(96, 56);
  });
  widths.push(96, 84, 90);
  if (!chartImages) {
    return { rows: [titleRow(), header, headerSub, ...body], widths, freezeRows: 0, freezeColumns: 0 };
  }
  const placed = placeChartPictures(chartImages, widths);
  const spacers = Array.from({ length: placed.rowCount }, () => row([], placed.rowHeight));
  return {
    rows: [titleRow(), ...spacers, header, headerSub, ...body],
    widths,
    freezeRows: 0,
    freezeColumns: 0,
    pictures: placed.pictures,
  };
}

function groupDetailSheet(group: GroupReportRow, view: GroupDetailView, showOtBreakdown: boolean): BuiltSheet {
  const plan = buildDetailColumnPlan(
    view.requestColumns,
    displayedAggregateRows([group]),
    showOtBreakdown,
  );
  const headers = detailHeaderRows(plan);
  const rows = [
    titleRow(),
    row([textCell(group.group.name, 'sectionTitle')]),
    ...headers,
    ...detailBodyRows(group, plan),
  ];
  return {
    rows,
    widths: detailWidths(plan),
    freezeRows: 2 + headers.length,
    freezeColumns: 2,
  };
}

function combinedDetailSheet(groups: GroupReportRow[], report: BuiltReport, showOtBreakdown: boolean): BuiltSheet {
  const columns = requestColumnsForGroups(report, groups).requestColumns;
  const plan = buildDetailColumnPlan(columns, displayedAggregateRows(groups), showOtBreakdown);
  const widths = detailWidths(plan);
  const rows = [titleRow()];
  groups.forEach((group, index) => {
    if (index > 0) rows.push(row([textCell('', 'text')]));
    rows.push(row([textCell(group.group.name, 'sectionTitle', Math.max(widths.length - 1, 0))]));
    rows.push(...detailHeaderRows(plan));
    rows.push(...detailBodyRows(group, plan));
  });
  return { rows, widths, freezeRows: 1, freezeColumns: 2 };
}

function detailHeaderRows(plan: DetailColumnPlan): SheetRow[] {
  if (plan.categories.length === 0) {
    return [row([
      textCell('Emp No.', 'corner'),
      textCell('Employee', 'corner'),
      textCell('Total Regular MH', 'totalHead'),
      textCell('Total OT', 'totalHead'),
      textCell('Total MH', 'totalHead'),
    ], 22)];
  }
  const mergeDown = plan.headerDepth - 1;
  const rows = [
    row([
      textCell('Emp No.', 'corner', undefined, mergeDown),
      textCell('Employee', 'corner', undefined, mergeDown),
      ...plan.categories.map((category) => textCell(
        category.classification.name,
        'classHead',
        categoryColumnSpan(category) - 1,
      )),
      textCell('Total Regular MH', 'totalHead', undefined, mergeDown),
      textCell('Total OT', 'totalHead', undefined, mergeDown),
      textCell('Total MH', 'totalHead', undefined, mergeDown),
    ], 20),
  ];
  const projectCells: SheetCell[] = [];
  let column = 3;
  plan.categories.forEach((category) => {
    category.projects.forEach((project) => {
      const label = project.jrd ? `${project.jrd}\n${project.name}` : project.name;
      const across = category.splitProjects ? 1 : undefined;
      const down = !category.splitProjects && plan.headerDepth === 3 ? 1 : undefined;
      projectCells.push(textCell(label, 'projectHead', across, down, column));
      column += category.splitProjects ? 2 : 1;
    });
    const percentDown = plan.headerDepth === 3 ? 1 : undefined;
    projectCells.push(textCell('%', 'classHead', undefined, percentDown, column));
    column += 1;
  });
  rows.push(row(projectCells, plan.headerDepth === 3 ? 32 : 42));
  if (plan.headerDepth === 3) {
    const metricCells: SheetCell[] = [];
    let metricColumn = 3;
    plan.categories.forEach((category) => {
      if (!category.splitProjects) {
        metricColumn += categoryColumnSpan(category);
        return;
      }
      category.projects.forEach(() => {
        metricCells.push(textCell('MH', 'projectHead', undefined, undefined, metricColumn));
        metricColumn += 1;
        metricCells.push(textCell('OT', 'projectHead', undefined, undefined, metricColumn));
        metricColumn += 1;
      });
      metricColumn += 1;
    });
    rows.push(row(metricCells, 18));
  }
  return rows;
}

function detailBodyRows(group: GroupReportRow, plan: DetailColumnPlan): SheetRow[] {
  const rows = group.employees.map((employee) => row([
    textCell(employee.employee.employeeNo, 'empNo'),
    textCell(employee.employee.name, 'text'),
    ...detailNumbers(employee.totals, plan, 'employee'),
  ]));
  rows.push(row([
    textCell(`${group.group.name} Total`, 'groupLabel', 1),
    ...detailNumbers(group.totals, plan, 'group'),
  ]));
  return rows;
}

function detailNumbers(
  totals: AggregateRow,
  plan: DetailColumnPlan,
  kind: 'employee' | 'group',
): SheetCell[] {
  const projectStyle = kind === 'group' ? 'groupNum' : 'number';
  const totalStyle = kind === 'group' ? 'groupNum' : 'subtotalNum';
  const percentStyle = kind === 'group' ? 'percentTotal' : 'percentSubtotal';
  const classificationIds = plan.categories.map((category) => category.classification.id);
  const denominator = categoryDenominator(totals, classificationIds);
  const cells: SheetCell[] = [];
  plan.categories.forEach((category) => {
    const id = category.classification.id;
    category.projects.forEach((project) => {
      if (category.splitProjects) {
        cells.push(hoursCell(totals.hoursByProject.get(project.id) ?? { status: 'missing' }, projectStyle));
        cells.push(hoursCell(totals.overtimeByProject.get(project.id) ?? { status: 'missing' }, projectStyle));
      } else {
        cells.push(hoursCell(totals.hoursByProject.get(project.id) ?? { status: 'missing' }, projectStyle));
      }
    });
    const categoryHours = totals.hoursByClassification.get(id) ?? { status: 'missing' };
    cells.push(percentSheetCell(categoryPercent(categoryHours, denominator), percentStyle));
  });
  cells.push(hoursCell(totals.regularHours, totalStyle));
  cells.push(hoursCell(totals.overtimeHours, totalStyle));
  cells.push(hoursCell(totals.totalHours, totalStyle));
  return cells;
}

function detailWidths(plan: DetailColumnPlan): number[] {
  const widths = [72, 160];
  plan.categories.forEach((category) => {
    category.projects.forEach(() => {
      if (category.splitProjects) widths.push(72, 48);
      else widths.push(100);
    });
    widths.push(52);
  });
  widths.push(96, 84, 90);
  return widths;
}

function classificationNumbers(
  totals: AggregateRow,
  report: BuiltReport,
  style: string,
  percentStyle: string,
  showOtBreakdown: boolean,
): SheetCell[] {
  const classificationIds = report.requestColumns.flatMap((band) => (
    band.classifications.map((column) => column.classification.id)
  ));
  const denominator = categoryDenominator(totals, classificationIds);
  return report.requestColumns.flatMap((band) => band.classifications.flatMap((column) => {
    const id = column.classification.id;
    const category = totals.hoursByClassification.get(id) ?? { status: 'missing' };
    const percent = percentSheetCell(categoryPercent(category, denominator), percentStyle);
    if (!showOtBreakdown) return [hoursCell(category, style), percent];
    return [
      hoursCell(totals.regularByClassification.get(id) ?? { status: 'missing' }, style),
      hoursCell(totals.overtimeByClassification.get(id) ?? { status: 'missing' }, style),
      percent,
    ];
  }));
}

function titleRow(): SheetRow {
  return row([textCell('Manhour Category Report', 'title')]);
}

function selectedGroups(report: BuiltReport, groupIds: readonly string[]): GroupReportRow[] {
  const selected = new Set(groupIds);
  return report.groups.filter((group) => selected.has(group.group.id));
}

function sumEmployeeAggregates(groups: GroupReportRow[], report: BuiltReport): AggregateRow {
  const seen = new Set<string>();
  const rows: AggregateRow[] = [];
  groups.forEach((group) => {
    group.employees.forEach((employee) => {
      if (seen.has(employee.employee.id)) return;
      seen.add(employee.employee.id);
      rows.push(employee.totals);
    });
  });
  const regularByProject = new Map<string, HoursCell>();
  const overtimeByProject = new Map<string, HoursCell>();
  const hoursByProject = new Map<string, HoursCell>();
  report.projects.forEach((project) => {
    regularByProject.set(project.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.regularByProject.get(project.id) ?? { status: 'missing' }
    ))));
    overtimeByProject.set(project.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.overtimeByProject.get(project.id) ?? { status: 'missing' }
    ))));
    hoursByProject.set(project.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.hoursByProject.get(project.id) ?? { status: 'missing' }
    ))));
  });
  const regularByClassification = new Map<string, HoursCell>();
  const overtimeByClassification = new Map<string, HoursCell>();
  const hoursByClassification = new Map<string, HoursCell>();
  report.classifications.forEach((classification) => {
    regularByClassification.set(classification.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.regularByClassification.get(classification.id) ?? { status: 'missing' }
    ))));
    overtimeByClassification.set(classification.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.overtimeByClassification.get(classification.id) ?? { status: 'missing' }
    ))));
    hoursByClassification.set(classification.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.hoursByClassification.get(classification.id) ?? { status: 'missing' }
    ))));
  });
  const regularHours = sumHoursCells(rows.map((rowItem) => rowItem.regularHours));
  const overtimeHours = sumHoursCells(rows.map((rowItem) => rowItem.overtimeHours));
  return {
    regularByProject,
    overtimeByProject,
    hoursByProject,
    regularByClassification,
    overtimeByClassification,
    hoursByClassification,
    regularHours,
    overtimeHours,
    totalHours: sumHoursCells(rows.map((rowItem) => rowItem.totalHours)),
  };
}

function sumHoursCells(cells: HoursCell[]): HoursCell {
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

function uniqueSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw.replace(INVALID_SHEET_CHARS, ' ').replace(/\s+/g, ' ').trim() || 'Sheet';
  const base = cleaned.slice(0, 31).trim() || 'Sheet';
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const ending = ` ${suffix}`;
    candidate = `${base.slice(0, 31 - ending.length).trim()}${ending}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function row(cells: SheetCell[], height?: number): SheetRow {
  return height ? { cells, height } : { cells };
}

function textCell(
  value: string,
  style: string,
  mergeAcross?: number,
  mergeDown?: number,
  index?: number,
): SheetCell {
  return {
    style,
    type: 'string',
    value: asText(value),
    mergeAcross,
    mergeDown,
    index,
  };
}

function hoursCell(cell: HoursCell, style: string): SheetCell {
  if (cell.status === 'missing') return { style };
  return {
    style,
    type: 'number',
    value: cell.status === 'zero' ? 0 : cell.hours,
  };
}

function percentSheetCell(cell: PercentCell, style: string): SheetCell {
  if (cell.status === 'value') return { style, type: 'number', value: cell.ratio };
  if (cell.status === 'zero') return { style, type: 'number', value: 0 };
  return { style };
}

function asText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

const EMU_PER_PX = 9525;
const CHART_DISPLAY_HEIGHT_PX = 300;
const CHART_LEFT_PAD_PX = 6;
const CHART_GAP_PX = 14;
const CHART_TOP_PAD_PX = 8;
const CHART_BOTTOM_PAD_PX = 12;
const CHART_ROW_PT = 15;

function hasChartImages(images: ExportChartImages | undefined): images is ExportChartImages {
  if (!images) return false;
  return isPng(images.groupPng)
    && isPng(images.distributionPng)
    && images.groupWidthPx > 0
    && images.groupHeightPx > 0
    && images.distributionWidthPx > 0
    && images.distributionHeightPx > 0;
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47;
}

function placeChartPictures(images: ExportChartImages, widths: number[]): {
  pictures: SheetPicture[];
  rowCount: number;
  rowHeight: number;
} {
  const groupWidth = Math.round(CHART_DISPLAY_HEIGHT_PX * images.groupWidthPx / images.groupHeightPx);
  const distributionWidth = Math.round(CHART_DISPLAY_HEIGHT_PX * images.distributionWidthPx / images.distributionHeightPx);
  const blockPx = CHART_TOP_PAD_PX + CHART_DISPLAY_HEIGHT_PX + CHART_BOTTOM_PAD_PX;
  const rowCount = Math.max(1, Math.ceil((blockPx * 72 / 96) / CHART_ROW_PT));
  const left = anchorX(CHART_LEFT_PAD_PX, widths);
  const right = anchorX(CHART_LEFT_PAD_PX + groupWidth + CHART_GAP_PX, widths);
  const rowOff = pxToEmu(CHART_TOP_PAD_PX);
  const cy = pxToEmu(CHART_DISPLAY_HEIGHT_PX);
  return {
    rowCount,
    rowHeight: CHART_ROW_PT,
    pictures: [
      picture('Man-hours by Group', images.groupPng, left, pxToEmu(groupWidth), rowOff, cy),
      picture('Total Man-hours by Category', images.distributionPng, right, pxToEmu(distributionWidth), rowOff, cy),
    ],
  };
}

function picture(
  name: string,
  bytes: Uint8Array,
  anchor: { col: number; colOff: number },
  cx: number,
  rowOff: number,
  cy: number,
): SheetPicture {
  return {
    name,
    bytes,
    col: anchor.col,
    colOff: anchor.colOff,
    row: 1,
    rowOff,
    cx,
    cy,
  };
}

function anchorX(pixels: number, widths: number[]): { col: number; colOff: number } {
  let remaining = Math.max(pixels, 0);
  let col = 0;
  const edges = widths.map((points) => excelUnitsToPixels(Number(columnWidth(points))));
  while (col < edges.length && remaining >= edges[col]) {
    remaining -= edges[col];
    col += 1;
  }
  const fallback = excelUnitsToPixels(8.43);
  while (col >= edges.length && remaining >= fallback && fallback > 0) {
    remaining -= fallback;
    col += 1;
  }
  return { col, colOff: pxToEmu(remaining) };
}

function excelUnitsToPixels(units: number): number {
  const digitWidth = 7;
  return Math.trunc(((256 * units + Math.trunc(128 / digitWidth)) / 256) * digitWidth);
}

function pxToEmu(pixels: number): number {
  return Math.round(pixels * EMU_PER_PX);
}

function sheetDrawingRelsXml(drawingNumber: number): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${drawingNumber}.xml"/>`
    + `</Relationships>`;
}

function drawingRelsXml(rels: { id: string; file: string }[]): string {
  const items = rels.map((item) => (
    `<Relationship Id="${item.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${item.file}"/>`
  )).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + items
    + `</Relationships>`;
}

function drawingXml(pictures: SheetPicture[]): string {
  const anchors = pictures.map((item, index) => (
    `<xdr:oneCellAnchor>`
    + `<xdr:from>`
    + `<xdr:col>${item.col}</xdr:col>`
    + `<xdr:colOff>${item.colOff}</xdr:colOff>`
    + `<xdr:row>${item.row}</xdr:row>`
    + `<xdr:rowOff>${item.rowOff}</xdr:rowOff>`
    + `</xdr:from>`
    + `<xdr:ext cx="${item.cx}" cy="${item.cy}"/>`
    + `<xdr:pic>`
    + `<xdr:nvPicPr>`
    + `<xdr:cNvPr id="${index + 1}" name="${escapeXmlAttr(item.name)}" descr="${escapeXmlAttr(item.name)}"/>`
    + `<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>`
    + `</xdr:nvPicPr>`
    + `<xdr:blipFill>`
    + `<a:blip r:embed="rId${index + 1}"/>`
    + `<a:stretch><a:fillRect/></a:stretch>`
    + `</xdr:blipFill>`
    + `<xdr:spPr>`
    + `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${item.cx}" cy="${item.cy}"/></a:xfrm>`
    + `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`
    + `</xdr:spPr>`
    + `</xdr:pic>`
    + `<xdr:clientData/>`
    + `</xdr:oneCellAnchor>`
  )).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + anchors
    + `</xdr:wsDr>`;
}

function packageWorkbook(sheets: NamedSheet[]): Uint8Array {
  const drawings = sheets.flatMap((item, index) => (
    item.sheet.pictures && item.sheet.pictures.length > 0
      ? [{ sheetIndex: index, pictures: item.sheet.pictures }]
      : []
  ));
  const files: ZipEntry[] = [
    { name: '[Content_Types].xml', data: xmlBytes(contentTypesXml(sheets.length, drawings.length > 0)) },
    { name: '_rels/.rels', data: xmlBytes(rootRelsXml()) },
    { name: 'xl/workbook.xml', data: xmlBytes(workbookXml(sheets)) },
    { name: 'xl/_rels/workbook.xml.rels', data: xmlBytes(workbookRelsXml(sheets.length)) },
    { name: 'xl/styles.xml', data: xmlBytes(stylesXml()) },
    ...sheets.map((item, index) => ({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      data: xmlBytes(worksheetXml(item.sheet)),
    })),
  ];
  let imageCount = 0;
  drawings.forEach((drawing, index) => {
    const drawingNumber = index + 1;
    const rels: { id: string; file: string }[] = [];
    drawing.pictures.forEach((picture, pictureIndex) => {
      imageCount += 1;
      files.push({ name: `xl/media/image${imageCount}.png`, data: picture.bytes });
      rels.push({ id: `rId${pictureIndex + 1}`, file: `../media/image${imageCount}.png` });
    });
    files.push({
      name: `xl/worksheets/_rels/sheet${drawing.sheetIndex + 1}.xml.rels`,
      data: xmlBytes(sheetDrawingRelsXml(drawingNumber)),
    });
    files.push({
      name: `xl/drawings/drawing${drawingNumber}.xml`,
      data: xmlBytes(drawingXml(drawing.pictures)),
    });
    files.push({
      name: `xl/drawings/_rels/drawing${drawingNumber}.xml.rels`,
      data: xmlBytes(drawingRelsXml(rels)),
    });
  });
  return zipStore(files);
}

function contentTypesXml(sheetCount: number, includePng: boolean): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) => (
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  )).join('');
  const png = includePng ? `<Default Extension="png" ContentType="image/png"/>` : '';
  const drawing = includePng
    ? `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + `<Default Extension="xml" ContentType="application/xml"/>`
    + png
    + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
    + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
    + drawing
    + sheets
    + `</Types>`;
}

function rootRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
    + `</Relationships>`;
}

function workbookXml(sheets: NamedSheet[]): string {
  const items = sheets.map((item, index) => (
    `<sheet name="${escapeXmlAttr(item.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
  )).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<sheets>${items}</sheets>`
    + `</workbook>`;
}

function workbookRelsXml(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) => (
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  )).join('');
  const styleId = sheetCount + 1;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + sheets
    + `<Relationship Id="rId${styleId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    + `</Relationships>`;
}

function worksheetXml(sheet: BuiltSheet): string {
  const merges: string[] = [];
  let maxColumn = sheet.widths.length;
  const rows = sheet.rows.map((sheetRow, rowOffset) => {
    const rowIndex = rowOffset + 1;
    let column = 1;
    const cells: string[] = [];
    sheetRow.cells.forEach((cell) => {
      if (cell.index) column = cell.index;
      const ref = `${columnName(column)}${rowIndex}`;
      cells.push(cellXml(ref, cell));
      const across = cell.mergeAcross && cell.mergeAcross > 0 ? cell.mergeAcross : 0;
      const down = cell.mergeDown && cell.mergeDown > 0 ? cell.mergeDown : 0;
      if (across > 0 || down > 0) {
        merges.push(`${ref}:${columnName(column + across)}${rowIndex + down}`);
      }
      maxColumn = Math.max(maxColumn, column + across);
      column += 1 + across;
    });
    const height = sheetRow.height ? ` ht="${sheetRow.height}" customHeight="1"` : '';
    return `<row r="${rowIndex}"${height}>${cells.join('')}</row>`;
  });
  const lastRow = Math.max(sheet.rows.length, 1);
  const dimension = `A1:${columnName(Math.max(maxColumn, 1))}${lastRow}`;
  const cols = sheet.widths.map((width, index) => (
    `<col min="${index + 1}" max="${index + 1}" width="${columnWidth(width)}" customWidth="1"/>`
  )).join('');
  const mergeXml = merges.length === 0
    ? ''
    : `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`;
  const pictures = sheet.pictures && sheet.pictures.length > 0;
  const xmlns = pictures
    ? ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
    : '';
  const drawing = pictures ? '<drawing r:id="rId1"/>' : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"${xmlns}>`
    + `<dimension ref="${dimension}"/>`
    + sheetViewXml(sheet.freezeRows, sheet.freezeColumns)
    + `<cols>${cols}</cols>`
    + `<sheetData>${rows.join('')}</sheetData>`
    + mergeXml
    + drawing
    + `</worksheet>`;
}

function sheetViewXml(rowsFrozen: number, columnsFrozen: number): string {
  if (rowsFrozen <= 0 && columnsFrozen <= 0) {
    return `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
  }
  const topLeft = `${columnName(columnsFrozen + 1)}${rowsFrozen + 1}`;
  let activePane = 'bottomRight';
  if (rowsFrozen > 0 && columnsFrozen <= 0) activePane = 'bottomLeft';
  if (rowsFrozen <= 0 && columnsFrozen > 0) activePane = 'topRight';
  const xSplit = columnsFrozen > 0 ? ` xSplit="${columnsFrozen}"` : '';
  const ySplit = rowsFrozen > 0 ? ` ySplit="${rowsFrozen}"` : '';
  return `<sheetViews><sheetView workbookViewId="0">`
    + `<pane${xSplit}${ySplit} topLeftCell="${topLeft}" activePane="${activePane}" state="frozen"/>`
    + `<selection pane="${activePane}" activeCell="${topLeft}" sqref="${topLeft}"/>`
    + `</sheetView></sheetViews>`;
}

function cellXml(ref: string, cell: SheetCell): string {
  const style = STYLE_INDEX[cell.style] ?? 0;
  if (cell.type === 'string') {
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(cell.value ?? ''))}</t></is></c>`;
  }
  if (cell.type === 'number') {
    return `<c r="${ref}" s="${style}"><v>${cell.value}</v></c>`;
  }
  return `<c r="${ref}" s="${style}"/>`;
}

function columnName(index: number): string {
  let n = index;
  let name = '';
  while (n > 0) {
    const remainder = (n - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function columnWidth(points: number): string {
  const pixels = points * 96 / 72;
  const width = Math.max((pixels - 5) / 7, 0);
  return (Math.round(width * 100) / 100).toFixed(2);
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<numFmts count="2"><numFmt numFmtId="164" formatCode="${escapeXmlAttr(NUMBER_FORMAT)}"/><numFmt numFmtId="165" formatCode="${escapeXmlAttr(PERCENT_FORMAT)}"/></numFmts>`
    + `<fonts count="9">`
    + fontXml(11, '000000', false)
    + fontXml(10, '26333D', false)
    + fontXml(14, '1B3A5C', true)
    + fontXml(12, '1B3A5C', true)
    + fontXml(10, '234B70', true)
    + fontXml(9, '234B70', true)
    + fontXml(8, '234B70', false)
    + fontXml(10, '1E5C91', true)
    + fontXml(10, '245C91', false)
    + `</fonts>`
    + `<fills count="10">`
    + `<fill><patternFill patternType="none"/></fill>`
    + `<fill><patternFill patternType="gray125"/></fill>`
    + fillXml('F3F8FB')
    + fillXml('C9DEF0')
    + fillXml('DCE9F6')
    + fillXml('EDF4FB')
    + fillXml('E6F0FA')
    + fillXml('EDF5FC')
    + fillXml('DCE8FA')
    + fillXml('EAF3FB')
    + `</fills>`
    + `<borders count="2">`
    + `<border><left/><right/><top/><bottom/><diagonal/></border>`
    + `<border>`
    + borderSide('left')
    + borderSide('right')
    + borderSide('top')
    + borderSide('bottom')
    + `<diagonal/>`
    + `</border>`
    + `</borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="19">`
    + xf(0, 0, 0, 0)
    + xf(0, 1, 0, 1)
    + xf(0, 1, 0, 1, { horizontal: 'left' })
    + xf(0, 2, 0, 0)
    + xf(0, 3, 2, 0)
    + xf(0, 4, 3, 1, { horizontal: 'center', vertical: 'center', wrap: true })
    + xf(0, 5, 4, 1, { horizontal: 'center', vertical: 'center', wrap: true })
    + xf(0, 6, 5, 1, { horizontal: 'center', vertical: 'center', wrap: true })
    + xf(0, 5, 6, 1, { horizontal: 'center', vertical: 'center', wrap: true })
    + xf(0, 5, 3, 1, { horizontal: 'center', vertical: 'center', wrap: true })
    + xf(164, 1, 0, 1, { horizontal: 'right' })
    + xf(164, 7, 0, 1, { horizontal: 'right' })
    + xf(0, 7, 7, 1)
    + xf(164, 7, 7, 1, { horizontal: 'right' })
    + xf(0, 7, 8, 1)
    + xf(164, 7, 8, 1, { horizontal: 'right' })
    + xf(165, 8, 9, 1, { horizontal: 'right' })
    + xf(165, 7, 9, 1, { horizontal: 'right' })
    + xf(165, 7, 8, 1, { horizontal: 'right' })
    + `</cellXfs>`
    + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>`
    + `</styleSheet>`;
}

function fontXml(size: number, rgb: string, bold: boolean): string {
  return `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${rgb}"/><name val="Calibri"/><family val="2"/></font>`;
}

function fillXml(rgb: string): string {
  return `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
}

function borderSide(position: string): string {
  return `<${position} style="thin"><color rgb="FFD5E2EC"/></${position}>`;
}

function xf(
  numFmtId: number,
  fontId: number,
  fillId: number,
  borderId: number,
  alignment?: { horizontal?: string; vertical?: string; wrap?: boolean },
): string {
  const applyNumber = numFmtId === 0 ? '' : ' applyNumberFormat="1"';
  const applyAlign = alignment ? ' applyAlignment="1"' : '';
  const open = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${applyNumber}${applyAlign}`;
  if (!alignment) return `${open}/>`;
  const horizontal = alignment.horizontal ? ` horizontal="${alignment.horizontal}"` : '';
  const vertical = alignment.vertical ? ` vertical="${alignment.vertical}"` : '';
  const wrap = alignment.wrap ? ' wrapText="1"' : '';
  return `${open}><alignment${horizontal}${vertical}${wrap}/></xf>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlAttr(value: string): string {
  return escapeXml(value).replace(/"/g, '&quot;');
}

type ZipEntry = {
  name: string;
  data: Uint8Array;
};

function xmlBytes(xml: string): Uint8Array {
  return new TextEncoder().encode(xml);
}

function zipStore(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const time = 0;
  const date = ((2026 - 1980) << 9) | (12 << 5) | 14;
  const parts: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  entries.forEach((entry) => {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, time, true);
    view.setUint16(12, date, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, size, true);
    view.setUint32(22, size, true);
    view.setUint16(26, name.length, true);
    view.setUint16(28, 0, true);
    local.set(name, 30);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, time, true);
    centralView.setUint16(14, date, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, size, true);
    centralView.setUint32(24, size, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);

    parts.push(local, entry.data);
    centrals.push(central);
    offset += local.length + size;
  });

  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  endView.setUint16(20, 0, true);
  return concatBytes([...parts, ...centrals, end]);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let position = 0;
  parts.forEach((part) => {
    out.set(part, position);
    position += part.length;
  });
  return out;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
