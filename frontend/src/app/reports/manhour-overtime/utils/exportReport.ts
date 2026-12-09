import type { HoursCell } from '../data/types';
import { buildGroupDetailView } from './groupDetailView';
import type { GroupDetailView } from './groupDetailView';
import { roundHours } from './formatHours';
import type { AggregateRow, BuiltReport, GroupReportRow, RequestColumn } from './reportCalculations';

/**
 * Browser-only Excel export. The workbook is SpreadsheetML, which Excel opens
 * without an extra library. It is saved as .xls because this format is not an
 * Office Open XML (.xlsx) package. Freeze panes, merged headers, fills, and
 * numeric formats are supported here.
 *
 * Values come from the calculated report, not from the rendered tables, so
 * collapsed groups are still included.
 */

export type DetailLayout = 'separate' | 'combined';

export type ExportSelection = {
  includeSummary: boolean;
  includeDetails: boolean;
  groupIds: readonly string[];
  layout: DetailLayout;
};

export type WorkbookContext = {
  monthId: string;
  monthLabel: string;
  groupLabel: string;
  classificationLabel: string;
  projectQuery: string;
};

const INVALID_SHEET_CHARS = /[\\/?*[\]:]/g;

export function exportFileName(monthLabel: string): string {
  const slug = monthLabel.trim().replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'Report';
  return `Manhour_Overtime_${slug}.xls`;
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
  const xml = buildConfiguredWorkbook(report, context, selection);
  const blob = new Blob(['\uFEFF', xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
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
): string {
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
  const sheets: string[] = [];

  if (selection.includeSummary) {
    const built = summarySheet(report, groups, grand, totalLabel);
    sheets.push(worksheet(uniqueSheetName('Group Summary', usedNames), built));
  }

  if (selection.includeDetails && selection.layout === 'separate') {
    groups.forEach((group) => {
      const view = buildGroupDetailView(group, report);
      const built = groupDetailSheet(group, view);
      sheets.push(worksheet(uniqueSheetName(group.group.name, usedNames), built));
    });
  }

  if (selection.includeDetails && selection.layout === 'combined') {
    const built = combinedDetailSheet(groups, report);
    sheets.push(worksheet(uniqueSheetName('Group Details', usedNames), built));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    styles(),
    ...sheets,
    '</Workbook>',
  ].join('');
}

type BuiltSheet = {
  rows: string[];
  widths: number[];
  freezeRows: number;
  freezeColumns: number;
};

function summarySheet(
  report: BuiltReport,
  groups: GroupReportRow[],
  grand: AggregateRow,
  totalLabel: string,
): BuiltSheet {
  const rows = [titleRow()];
  rows.push(row([
    textCell('Group', 'corner', undefined, 1),
    ...report.requestColumns.map((band) => textCell(
      band.requestType.name,
      'request',
      Math.max(band.classifications.length - 1, 0),
    )),
    textCell('Total Regular MH', 'totalHead', undefined, 1),
    textCell('Total OT', 'totalHead', undefined, 1),
    textCell('Total MH', 'totalHead', undefined, 1),
  ], 22));
  const classCells = report.requestColumns.flatMap((band) => band.classifications.map((column) => (
    textCell(column.classification.name, 'classHead')
  )));
  if (classCells.length > 0) {
    classCells[0] = textCell(
      report.requestColumns[0].classifications[0].classification.name,
      'classHead',
      undefined,
      undefined,
      2,
    );
  }
  if (classCells.length > 0) rows.push(row(classCells, 22));
  groups.forEach((group) => {
    rows.push(row([
      textCell(group.group.name, 'text'),
      ...classificationNumbers(group.totals, report, 'number'),
      hoursCell(group.totals.regularHours, 'totalNum'),
      hoursCell(group.totals.overtimeHours, 'totalNum'),
      hoursCell(group.totals.totalHours, 'totalNum'),
    ]));
  });
  rows.push(row([
    textCell(totalLabel, 'totalName'),
    ...classificationNumbers(grand, report, 'totalNum'),
    hoursCell(grand.regularHours, 'totalNum'),
    hoursCell(grand.overtimeHours, 'totalNum'),
    hoursCell(grand.totalHours, 'totalNum'),
  ]));
  const classColumns = report.requestColumns.flatMap((band) => band.classifications);
  const widths = [210, ...classColumns.map(() => 120), 96, 84, 90];
  const headerRows = classCells.length > 0 ? 2 : 1;
  return { rows, widths, freezeRows: 1 + headerRows, freezeColumns: 1 };
}

function groupDetailSheet(group: GroupReportRow, view: GroupDetailView): BuiltSheet {
  const headers = detailHeaderRows(view);
  const rows = [
    titleRow(),
    row([textCell(group.group.name, 'sectionTitle')]),
    ...headers,
    ...detailBodyRows(group, view),
  ];
  return {
    rows,
    widths: detailWidths(view),
    freezeRows: 2 + headers.length,
    freezeColumns: 2,
  };
}

function combinedDetailSheet(groups: GroupReportRow[], report: BuiltReport): BuiltSheet {
  const rows = [titleRow()];
  let widest = detailWidths(buildGroupDetailView(groups[0], report));
  groups.forEach((group, index) => {
    const view = buildGroupDetailView(group, report);
    const widths = detailWidths(view);
    if (widths.length > widest.length) widest = widths;
    if (index > 0) rows.push(row([textCell('', 'text')]));
    rows.push(row([textCell(group.group.name, 'sectionTitle', Math.max(widths.length - 1, 0))]));
    rows.push(...detailHeaderRows(view));
    rows.push(...detailBodyRows(group, view));
  });
  return { rows, widths: widest, freezeRows: 1, freezeColumns: 2 };
}

function detailHeaderRows(view: GroupDetailView): string[] {
  if (view.requestColumns.length === 0) {
    return [row([
      textCell('Emp No.', 'corner'),
      textCell('Employee', 'corner'),
      textCell('Total Regular MH', 'totalHead'),
      textCell('Total OT', 'totalHead'),
      textCell('Total MH', 'totalHead'),
    ], 22)];
  }
  const rows = [
    row([
      textCell('Emp No.', 'corner', undefined, 2),
      textCell('Employee', 'corner', undefined, 2),
      ...view.requestColumns.map((band) => textCell(band.requestType.name, 'request', Math.max(band.columnCount - 1, 0))),
      textCell('Total Regular MH', 'totalHead', undefined, 2),
      textCell('Total OT', 'totalHead', undefined, 2),
      textCell('Total MH', 'totalHead', undefined, 2),
    ], 20),
  ];
  const classCells: string[] = [];
  view.requestColumns.forEach((band, bandIndex) => {
    band.classifications.forEach((column, columnIndex) => {
      const span = column.projects.length + 1;
      const index = bandIndex === 0 && columnIndex === 0 ? 3 : undefined;
      classCells.push(textCell(column.classification.name, 'classHead', span - 1, undefined, index));
    });
  });
  rows.push(row(classCells, 20));
  const projectCells: string[] = [];
  view.requestColumns.forEach((band, bandIndex) => {
    band.classifications.forEach((column, columnIndex) => {
      column.projects.forEach((project, projectIndex) => {
        const index = bandIndex === 0 && columnIndex === 0 && projectIndex === 0 ? 3 : undefined;
        projectCells.push(textCell(`${project.jrd}\n${project.name}`, 'projectHead', undefined, undefined, index));
      });
      const subtotalIndex = column.projects.length === 0 && bandIndex === 0 && columnIndex === 0 ? 3 : undefined;
      projectCells.push(textCell('Subtotal', 'classHead', undefined, undefined, subtotalIndex));
    });
  });
  rows.push(row(projectCells, 42));
  return rows;
}

function detailBodyRows(group: GroupReportRow, view: GroupDetailView): string[] {
  const rows = group.employees.map((employee) => row([
    textCell(employee.employee.employeeNo, 'empNo'),
    textCell(employee.employee.name, 'text'),
    ...detailNumbers(employee.totals, view.requestColumns, 'employee'),
  ]));
  rows.push(row([
    textCell(`${group.group.name} Total`, 'groupLabel', 1),
    ...detailNumbers(group.totals, view.requestColumns, 'group'),
  ]));
  return rows;
}

function detailNumbers(
  totals: AggregateRow,
  columns: RequestColumn[],
  kind: 'employee' | 'group',
): string[] {
  const projectStyle = kind === 'group' ? 'groupNum' : 'number';
  const totalStyle = kind === 'group' ? 'groupNum' : 'subtotalNum';
  const cells: string[] = [];
  columns.forEach((band) => {
    band.classifications.forEach((column) => {
      column.projects.forEach((project) => {
        cells.push(hoursCell(totals.regularByProject.get(project.id) ?? { status: 'missing' }, projectStyle));
      });
      cells.push(hoursCell(
        totals.regularByClassification.get(column.classification.id) ?? { status: 'missing' },
        totalStyle,
      ));
    });
  });
  cells.push(hoursCell(totals.regularHours, totalStyle));
  cells.push(hoursCell(totals.overtimeHours, totalStyle));
  cells.push(hoursCell(totals.totalHours, totalStyle));
  return cells;
}

function detailWidths(view: GroupDetailView): number[] {
  const widths = [72, 160];
  view.requestColumns.forEach((band) => {
    band.classifications.forEach((column) => {
      column.projects.forEach(() => widths.push(100));
      widths.push(88);
    });
  });
  widths.push(96, 84, 90);
  return widths;
}

function classificationNumbers(totals: AggregateRow, report: BuiltReport, style: string): string[] {
  return report.requestColumns.flatMap((band) => band.classifications.map((column) => (
    hoursCell(totals.regularByClassification.get(column.classification.id) ?? { status: 'missing' }, style)
  )));
}

function titleRow(): string {
  return row([textCell('Man-hour & Overtime Report', 'title')]);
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
  report.projects.forEach((project) => {
    regularByProject.set(project.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.regularByProject.get(project.id) ?? { status: 'missing' }
    ))));
  });
  const regularByClassification = new Map<string, HoursCell>();
  report.classifications.forEach((classification) => {
    regularByClassification.set(classification.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.regularByClassification.get(classification.id) ?? { status: 'missing' }
    ))));
  });
  const regularHours = sumHoursCells(rows.map((rowItem) => rowItem.regularHours));
  const overtimeHours = sumHoursCells(rows.map((rowItem) => rowItem.overtimeHours));
  return {
    regularByProject,
    regularByClassification,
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

function worksheet(name: string, sheet: BuiltSheet): string {
  return `<Worksheet ss:Name="${escapeXml(name)}"><Table>${columnsXml(sheet.widths)}${sheet.rows.join('')}</Table>${freezeXml(sheet.freezeRows, sheet.freezeColumns)}</Worksheet>`;
}

function columnsXml(widths: number[]): string {
  return widths.map((width, index) => (
    `<Column ss:Index="${index + 1}" ss:AutoFitWidth="0" ss:Width="${width}"/>`
  )).join('');
}

function freezeXml(rowsFrozen: number, columnsFrozen: number): string {
  if (rowsFrozen <= 0 && columnsFrozen <= 0) return '';
  const parts = ['<FreezePanes/>', '<FrozenNoSplit/>'];
  if (rowsFrozen > 0) {
    parts.push(`<SplitHorizontal>${rowsFrozen}</SplitHorizontal>`);
    parts.push(`<TopRowBottomPane>${rowsFrozen}</TopRowBottomPane>`);
  }
  if (columnsFrozen > 0) {
    parts.push(`<SplitVertical>${columnsFrozen}</SplitVertical>`);
    parts.push(`<LeftColumnRightPane>${columnsFrozen}</LeftColumnRightPane>`);
  }
  parts.push('<ActivePane>0</ActivePane>');
  return `<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">${parts.join('')}</WorksheetOptions>`;
}

function row(cells: string[], height?: number): string {
  const heightAttr = height ? ` ss:AutoFitHeight="0" ss:Height="${height}"` : '';
  return `<Row${heightAttr}>${cells.join('')}</Row>`;
}

function textCell(value: string, style: string, mergeAcross?: number, mergeDown?: number, index?: number): string {
  return `<Cell ${attrs(style, mergeAcross, mergeDown, index)}><Data ss:Type="String">${escapeXml(asText(value))}</Data></Cell>`;
}

function hoursCell(cell: HoursCell, style: string): string {
  if (cell.status === 'missing') return `<Cell ss:StyleID="${style}"/>`;
  const value = cell.status === 'zero' ? 0 : cell.hours;
  return `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${value}</Data></Cell>`;
}

function attrs(style: string, mergeAcross?: number, mergeDown?: number, index?: number): string {
  const parts = [`ss:StyleID="${style}"`];
  if (index) parts.push(`ss:Index="${index}"`);
  if (mergeAcross && mergeAcross > 0) parts.push(`ss:MergeAcross="${mergeAcross}"`);
  if (mergeDown && mergeDown > 0) parts.push(`ss:MergeDown="${mergeDown}"`);
  return parts.join(' ');
}

function asText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function borderXml(): string {
  return `<Borders>
      <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D5E2EC"/>
      <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D5E2EC"/>
      <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D5E2EC"/>
      <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D5E2EC"/>
    </Borders>`;
}

function styles(): string {
  const numberFormat = '#,##0.00;-#,##0.00;0.00';
  const borders = borderXml();
  return `<Styles>
    <Style ss:ID="text"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#26333D"/>${borders}</Style>
    <Style ss:ID="empNo"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#26333D"/>${borders}<Alignment ss:Horizontal="Left"/></Style>
    <Style ss:ID="title"><Font ss:FontName="Calibri" ss:Size="14" ss:Bold="1" ss:Color="#1B3A5C"/></Style>
    <Style ss:ID="sectionTitle"><Font ss:FontName="Calibri" ss:Size="12" ss:Bold="1" ss:Color="#1B3A5C"/><Interior ss:Color="#F3F8FB" ss:Pattern="Solid"/></Style>
    <Style ss:ID="request"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#234B70"/><Interior ss:Color="#C9DEF0" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/></Style>
    <Style ss:ID="classHead"><Font ss:FontName="Calibri" ss:Size="9" ss:Bold="1" ss:Color="#234B70"/><Interior ss:Color="#DCE9F6" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/></Style>
    <Style ss:ID="projectHead"><Font ss:FontName="Calibri" ss:Size="8" ss:Color="#234B70"/><Interior ss:Color="#EDF4FB" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/></Style>
    <Style ss:ID="corner"><Font ss:FontName="Calibri" ss:Size="9" ss:Bold="1" ss:Color="#234B70"/><Interior ss:Color="#E6F0FA" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/></Style>
    <Style ss:ID="totalHead"><Font ss:FontName="Calibri" ss:Size="9" ss:Bold="1" ss:Color="#234B70"/><Interior ss:Color="#C9DEF0" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/></Style>
    <Style ss:ID="number"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#26333D"/>${borders}<Alignment ss:Horizontal="Right"/><NumberFormat ss:Format="${numberFormat}"/></Style>
    <Style ss:ID="subtotalNum"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E5C91"/>${borders}<Alignment ss:Horizontal="Right"/><NumberFormat ss:Format="${numberFormat}"/></Style>
    <Style ss:ID="groupLabel"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E5C91"/><Interior ss:Color="#EDF5FC" ss:Pattern="Solid"/>${borders}</Style>
    <Style ss:ID="groupNum"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E5C91"/><Interior ss:Color="#EDF5FC" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Right"/><NumberFormat ss:Format="${numberFormat}"/></Style>
    <Style ss:ID="totalName"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E5C91"/><Interior ss:Color="#DCE8FA" ss:Pattern="Solid"/>${borders}</Style>
    <Style ss:ID="totalNum"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E5C91"/><Interior ss:Color="#DCE8FA" ss:Pattern="Solid"/>${borders}<Alignment ss:Horizontal="Right"/><NumberFormat ss:Format="${numberFormat}"/></Style>
  </Styles>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
