import type { HoursCell } from '../data/types';
import { buildGroupDetailView } from './groupDetailView';
import type { GroupDetailView } from './groupDetailView';
import { roundHours } from './formatHours';
import type { AggregateRow, BuiltReport, GroupReportRow, RequestColumn } from './reportCalculations';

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
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NUMBER_FORMAT = '#,##0.00;-#,##0.00;0.00';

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

type BuiltSheet = {
  rows: SheetRow[];
  widths: number[];
  freezeRows: number;
  freezeColumns: number;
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
    sheets.push({
      name: uniqueSheetName('Group Summary', usedNames),
      sheet: summarySheet(report, groups, grand, totalLabel),
    });
  }

  if (selection.includeDetails && selection.layout === 'separate') {
    groups.forEach((group) => {
      const view = buildGroupDetailView(group, report);
      sheets.push({
        name: uniqueSheetName(group.group.name, usedNames),
        sheet: groupDetailSheet(group, view),
      });
    });
  }

  if (selection.includeDetails && selection.layout === 'combined') {
    sheets.push({
      name: uniqueSheetName('Group Details', usedNames),
      sheet: combinedDetailSheet(groups, report),
    });
  }

  return packageWorkbook(sheets);
}

function summarySheet(
  report: BuiltReport,
  groups: GroupReportRow[],
  grand: AggregateRow,
  totalLabel: string,
): BuiltSheet {
  const classColumns = report.requestColumns.flatMap((band) => band.classifications);
  const rows = [titleRow()];
  rows.push(row([
    textCell('Group', 'corner'),
    ...classColumns.map((column) => textCell(column.classification.name, 'classHead')),
    textCell('Total Regular MH', 'totalHead'),
    textCell('Total OT', 'totalHead'),
    textCell('Total MH', 'totalHead'),
  ], 22));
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
  const widths = [210, ...classColumns.map(() => 120), 96, 84, 90];
  return { rows, widths, freezeRows: 2, freezeColumns: 1 };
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

function detailHeaderRows(view: GroupDetailView): SheetRow[] {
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
      textCell('Emp No.', 'corner', undefined, 1),
      textCell('Employee', 'corner', undefined, 1),
      ...view.requestColumns.flatMap((band) => band.classifications.map((column) => (
        textCell(column.classification.name, 'classHead', column.projects.length)
      ))),
      textCell('Total Regular MH', 'totalHead', undefined, 1),
      textCell('Total OT', 'totalHead', undefined, 1),
      textCell('Total MH', 'totalHead', undefined, 1),
    ], 20),
  ];
  const projectCells: SheetCell[] = [];
  view.requestColumns.forEach((band, bandIndex) => {
    band.classifications.forEach((column, columnIndex) => {
      column.projects.forEach((project, projectIndex) => {
        const index = bandIndex === 0 && columnIndex === 0 && projectIndex === 0 ? 3 : undefined;
        const label = project.jrd ? `${project.jrd}\n${project.name}` : project.name;
        projectCells.push(textCell(label, 'projectHead', undefined, undefined, index));
      });
      const subtotalIndex = column.projects.length === 0 && bandIndex === 0 && columnIndex === 0 ? 3 : undefined;
      projectCells.push(textCell('Subtotal', 'classHead', undefined, undefined, subtotalIndex));
    });
  });
  rows.push(row(projectCells, 42));
  return rows;
}

function detailBodyRows(group: GroupReportRow, view: GroupDetailView): SheetRow[] {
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
): SheetCell[] {
  const projectStyle = kind === 'group' ? 'groupNum' : 'number';
  const totalStyle = kind === 'group' ? 'groupNum' : 'subtotalNum';
  const cells: SheetCell[] = [];
  columns.forEach((band) => {
    band.classifications.forEach((column) => {
      column.projects.forEach((project) => {
        cells.push(hoursCell(totals.hoursByProject.get(project.id) ?? { status: 'missing' }, projectStyle));
      });
      cells.push(hoursCell(
        totals.hoursByClassification.get(column.classification.id) ?? { status: 'missing' },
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

function classificationNumbers(totals: AggregateRow, report: BuiltReport, style: string): SheetCell[] {
  return report.requestColumns.flatMap((band) => band.classifications.map((column) => (
    hoursCell(totals.hoursByClassification.get(column.classification.id) ?? { status: 'missing' }, style)
  )));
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
  const hoursByClassification = new Map<string, HoursCell>();
  report.classifications.forEach((classification) => {
    regularByClassification.set(classification.id, sumHoursCells(rows.map((rowItem) => (
      rowItem.regularByClassification.get(classification.id) ?? { status: 'missing' }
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

function asText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function packageWorkbook(sheets: NamedSheet[]): Uint8Array {
  const files: ZipEntry[] = [
    { name: '[Content_Types].xml', data: xmlBytes(contentTypesXml(sheets.length)) },
    { name: '_rels/.rels', data: xmlBytes(rootRelsXml()) },
    { name: 'xl/workbook.xml', data: xmlBytes(workbookXml(sheets)) },
    { name: 'xl/_rels/workbook.xml.rels', data: xmlBytes(workbookRelsXml(sheets.length)) },
    { name: 'xl/styles.xml', data: xmlBytes(stylesXml()) },
    ...sheets.map((item, index) => ({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      data: xmlBytes(worksheetXml(item.sheet)),
    })),
  ];
  return zipStore(files);
}

function contentTypesXml(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) => (
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  )).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + `<Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
    + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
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
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<dimension ref="${dimension}"/>`
    + sheetViewXml(sheet.freezeRows, sheet.freezeColumns)
    + `<cols>${cols}</cols>`
    + `<sheetData>${rows.join('')}</sheetData>`
    + mergeXml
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
    + `<numFmts count="1"><numFmt numFmtId="164" formatCode="${escapeXmlAttr(NUMBER_FORMAT)}"/></numFmts>`
    + `<fonts count="8">`
    + fontXml(11, '000000', false)
    + fontXml(10, '26333D', false)
    + fontXml(14, '1B3A5C', true)
    + fontXml(12, '1B3A5C', true)
    + fontXml(10, '234B70', true)
    + fontXml(9, '234B70', true)
    + fontXml(8, '234B70', false)
    + fontXml(10, '1E5C91', true)
    + `</fonts>`
    + `<fills count="9">`
    + `<fill><patternFill patternType="none"/></fill>`
    + `<fill><patternFill patternType="gray125"/></fill>`
    + fillXml('F3F8FB')
    + fillXml('C9DEF0')
    + fillXml('DCE9F6')
    + fillXml('EDF4FB')
    + fillXml('E6F0FA')
    + fillXml('EDF5FC')
    + fillXml('DCE8FA')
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
    + `<cellXfs count="16">`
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
