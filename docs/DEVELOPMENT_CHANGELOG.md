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

**Last updated:** 2026-12-09

**Module:** Reports

**Requested by:** Fujita-san, through Ernesto Veloso

**Purpose:** Give KHI management reporting on man-hours and overtime, and help identify which BUs are busy or may have capacity to provide additional manpower.

### Added

- Group Man-hour Summary by request type and classification, including overtime and total man-hours.
- Pivot Table (one table) and By Group (separated, independently collapsible tables), with dynamic project columns.
- Employee-level contributions, classification subtotals, and group totals. The unfiltered overall total is labeled Overall KDT Total.
- Month and year picker, multiple-group selection, and classification and project filters.
- Configurable Excel export: summary, detail, or both; one or more groups; a worksheet per group or one combined detail sheet.
- Print of the summary. The detailed breakdown is left to Excel.
- Responsive layout. Employee columns stay fixed while project columns scroll; the pivot also keeps the group column fixed.

### Improved

- Wide tables remain usable: horizontal scrolling, sticky identity columns, and long employee and project names truncated in the cell.

### Developer Notes

- Frontend report: `frontend/src/app/reports/manhour-overtime/`. The Reports index is `frontend/src/app/reports/`.
- `data/loadReport.ts` is the data entry point and currently returns mock data from `data/mockData.ts`. Tables share `utils/reportCalculations.ts`.
- Excel is browser-generated SpreadsheetML saved as `.xls`, not an `.xlsx` package. Collapsed groups are still included because export uses calculated values.
- Temporary overtime assumption, not a confirmed business rule: regular project hours and overtime do not overlap. Overtime is one amount per employee per month, not per project or classification. Total man-hours are regular plus overtime. Project and classification filters change regular hours only.
- The screen rolls hours up by group. It does not label a group as a BU. Overall KDT Total is used only when group, classification, and project filters are all open.
- The mock catalog stands in for the requested grouping: KHI Request (KHI Direct, KHI Indirect) and KDT Request (KHI Indirect / Idling Work, including Training and Development; KDT Indirect, including KDT Activity, Training, and GOW). Sample projects and hours are not production data.
- A separated group table shows a project only when that group has a recorded value or a recorded zero. A missing entry stays blank.
- Months outside the mock series return an empty payload.
- There are no automated tests for this report.

### Pending Integration

- Replace the mock payload with the backend response for the selected month: actual groups and employees, project classification mapping, and which reporting periods exist.
- Confirm production rules for regular-hour aggregation and for overtime scope (employee, BU, and/or project), including whether recorded project hours already include overtime.
- Validate those rules against the temporary overtime assumption above.
