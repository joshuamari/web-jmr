# Web JMR — Development Changelog

Internal history of meaningful application changes. While a feature is still in development, update its existing entry.

## App URL during migration

**Last updated:** 2026-12-11

The new UI is mounted at `/web-jmr` so it can ship beside the current Web JMR at `/webJMR`. JMC import is `/web-jmr/jmc`. The man-hour report is `/web-jmr/reports/manhour-overtime`. This path becomes `/webjmr` only when the old app is no longer served.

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

**Last updated:** 2026-12-11

**Module:** Reports

**Requested by:** Fujita-san, through Ernesto Veloso

**Purpose:** Give KHI management reporting on man-hours and overtime, and help identify which groups are busy or may have capacity to provide additional manpower.

### Added

- Group Man-hour Summary by classification, including overtime and total man-hours. The classifications are KHI Direct, KHI Indirect, and KDT Indirect.
- Pivot Table (one table) and By Group (separated, independently collapsible tables), with dynamic project columns.
- Employee-level contributions, classification subtotals, and group totals. The unfiltered overall total is labeled Overall KDT Total.
- Month and year picker, multiple-group selection, and classification and project filters.
- Configurable Excel export: summary, detail, or both; one or more groups; a worksheet per group or one combined detail sheet.
- Print of the summary. The detailed breakdown is left to Excel.
- Responsive layout. Employee columns stay fixed while project columns scroll; the pivot also keeps the group column fixed.
- Live month payload from `webjmrdb.dailyreport` and `projectstable`, with employee names from `kdtphdb.emp_prof`.

### Improved

- Wide tables remain usable: horizontal scrolling, sticky identity columns, and long employee and project names truncated in the cell.

### Developer Notes

- Frontend report: `frontend/src/app/reports/manhour-overtime/`. The API is `GET /api/reports/manhour-overtime?month=YYYY-MM`, behind the same sign-in cookie as the other APIs. `data/loadReport.ts` loads that payload. Tables share `utils/reportCalculations.ts`.
- Category: `fldDirect` 0 is KDT Indirect. When `fldDirect` is 1, `fldKHIIndirect` 1 is KHI Indirect and any other value is KHI Direct. No projects are marked KHI Indirect yet, so that column stays at zero until they are.
- Hours belong to `projectstable.fldGroup`. Management, KDT Internal Activities, Training, Development, Analysis & IT, and Business Trip & Other have no project group, so those hours use `dailyreport.fldGroup`. The same employee can appear under more than one group. The grand total adds those rows separately.
- `fldDuration` is minutes. Each employee-project total is stored as hours rounded to two decimals. `fldMHType` 0 is regular and 1 is overtime, both per project. Classification columns and project cells show regular plus overtime. Total Regular MH and Total OT stay separate, and Total MH is their sum. Group, classification, and project filters change both. Leave (`fldMHType` 2) is excluded.
- The column code is `fldOrder` and the name is `fldProject`. A separated group table shows a project only when that group has a recorded value or a recorded zero, including overtime-only projects. A missing entry stays blank.
- Excel is browser-generated SpreadsheetML saved as `.xls`, not an `.xlsx` package. Collapsed groups are still included because export uses calculated values.
- The screen uses a calendar month. It does not use the old man-hour report's half-month cutoff, location split, or borrowed-employee rules.
- Overall KDT Total is used only when group, classification, and project filters are all open.
- Category and group rules are covered by `backend/tests/Unit/ManhourCategoryRulesTest.php`. The database query itself has no automated test.
