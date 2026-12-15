# Web JMR — Development Changelog

Internal history of meaningful application changes. While a feature is still in development, update its existing entry.

## App URL during migration

**Last updated:** 2026-12-14

The new UI is mounted at `/web-jmr` so it can ship beside the current Web JMR at `/webJMR`. JMC import is `/web-jmr/jmc`. The man-hour report is `/web-jmr/reports/manhour-overtime`. This path becomes `/webjmr` only when the old app is no longer served.

`/web-jmr` and `/web-jmr/reports` are limited to Joshua Mari Coquia and Collene Keith Medrano. Anyone else is sent back to the current Web JMR. JMC and the man-hour report keep their own access checks.

## Shared frontend UI

**Last updated:** 2026-12-10

**Module:** Frontend

**Purpose:** Give the Next.js app a reusable UI foundation that can be customized in the project without restyling existing screens.

### Added

- shadcn/ui components in `frontend/src/components/ui/`, with Tailwind CSS available to those components.
- Centralized Web JMR color, type, radius, and focus tokens in `frontend/src/app/globals.css`.
- Shared button, field, checkbox, label, and tooltip usage on the JMC and man-hour report screens where the existing behavior could stay the same.

### Developer Notes

- Tailwind Preflight is not loaded. Existing CSS Modules remain the layout and print styles for the report tables, month picker, JMC upload area, and loading screen. The base layer sets border width to 0 and border style to solid so Tailwind border utilities stay visible without the browser’s default medium border.
- `--accent` and `--muted` are shadcn surface tokens. The brand blue and secondary text are `--jmr-accent` and `--jmr-muted-text`.
- Button sizes: `default` matches the report toolbar (32px), `form` matches JMC actions (38px).
- Do not overwrite customized files in `frontend/src/components/ui/` when adding components.
- The Laravel app's Tailwind setup is separate and is not used by this frontend.

## Manhour Category Report

**Last updated:** 2026-12-15

**Module:** Reports

**Requested by:** Fujita-san, through Ernesto Veloso

**Purpose:** Give KHI management reporting on man-hours and overtime, and help identify which groups are busy or may have capacity to provide additional manpower.

### Added

- Group Man-hour Summary by classification, including overtime and total man-hours. The classifications are KHI Direct, KHI Indirect, and KDT Indirect.
- Added category percentage columns and optional overtime breakdown across report tables and XLSX exports. The summary table and the detail tables each have their own overtime breakdown switch. Detail tables show each project's man-hours and, when requested, that project's overtime, with a category percentage and no category subtotal.
- Added interactive group man-hour and category distribution charts, with optional chart inclusion in XLSX exports.
- Pivot Table (one table) and By Group (separated, independently collapsible tables), with dynamic project columns.
- Employee-level contributions, classification subtotals, and group totals. The unfiltered overall total is labeled Overall KDT Total.
- Month and year picker, multiple-group selection, and classification and project filters.
- Configurable Excel export: summary, detail, or both; one or more groups; a worksheet per group or one combined detail sheet.
- Print of the summary. The detailed breakdown is left to Excel.
- Responsive layout. Employee columns stay fixed while project columns scroll; the pivot also keeps the group column fixed.
- Live month payload from `webjmrdb.dailyreport` and `projectstable`, with employee names from `kdtphdb.emp_prof`.
- Access uses the Manhour Category Report permissions. Permission 61 opens the report. Without it, the user is sent back to the Web JMR reports menu. Permission 62 shows every group. Without permission 62, the report includes only the groups assigned to the user.

### Improved

- Wide tables remain usable: horizontal scrolling, sticky identity columns, and long employee and project names truncated in the cell.

### Fixed

- Excel export downloads a real `.xlsx` workbook. Excel no longer warns that the file format and the `.xls` extension do not match.
- Very small positive category man-hours stay visible on the donut, including exported chart images. Legends show the actual hours and a two-decimal percentage. The underlying hours and percentages are unchanged.

### Developer Notes

- Frontend report: `frontend/src/app/reports/manhour-overtime/`. The API is `GET /api/reports/manhour-overtime?month=YYYY-MM`, behind the same sign-in cookie as the other APIs. It also requires permission 61. `data/loadReport.ts` loads that payload. Tables share `utils/reportCalculations.ts`.
- Assigned groups come from `kdtphdb_new.employee_group` and `group_list.abbreviation`, the same source as the other Web JMR reports. The API omits every other group from the payload.
- Category: `fldDirect` 0 is KDT Indirect. When `fldDirect` is 1, `fldKHIIndirect` 1 is KHI Indirect and any other value is KHI Direct. No projects are marked KHI Indirect yet, so that column stays at zero until they are.
- Hours belong to `projectstable.fldGroup`. Management, KDT Internal Activities, Training, Development, Analysis & IT, and Business Trip & Other have no project group, so those hours use `dailyreport.fldGroup`. The same employee can appear under more than one group. The grand total adds those rows separately.
- `fldDuration` is minutes. Each employee-project total is stored as hours rounded to two decimals. `fldMHType` 0 is regular and 1 is overtime, both per project. Classification columns and project cells show regular plus overtime. Total Regular MH and Total OT stay separate, and Total MH is their sum. Group, classification, and project filters change both. Leave (`fldMHType` 2) is excluded. Category percentage is that category's man-hours divided by the sum of the category man-hours. Show OT Breakdown separates the recorded regular hours and overtime for each project and category. It does not estimate overtime.
- The column code is `fldOrder` and the name is `fldProject`. A separated group table shows a project only when that group has a recorded value or a recorded zero, including overtime-only projects. A missing entry stays blank.
- Excel export is a browser-generated `.xlsx` workbook. Collapsed groups are still included because export uses calculated values. Chart images are PNGs of the groups chosen in the export dialog, embedded above the summary table. Category colors live in `utils/chartData.ts`. The charts use the classification columns, which already include overtime.
- The screen uses a calendar month. It does not use the old man-hour report's half-month cutoff, location split, or borrowed-employee rules.
- Overall KDT Total is used only when the user has all-group access and the group, classification, and project filters are all open.
- Category rules are covered by `backend/tests/Unit/ManhourCategoryRulesTest.php`. Group scope is covered by `backend/tests/Unit/ManhourReportAccessTest.php`. The database query itself has no automated test.
