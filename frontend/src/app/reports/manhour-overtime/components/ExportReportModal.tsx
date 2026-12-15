'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatCount } from '../utils/formatHours';
import type { ChartMode } from '../utils/chartData';
import { ChartExportError, renderManhourChartImages } from '../utils/exportChartImages';
import {
  countExportWorksheets,
  downloadConfiguredWorkbook,
  exportFileName,
  type DetailLayout,
  type WorkbookContext,
} from '../utils/exportReport';
import type { BuiltReport } from '../utils/reportCalculations';
import styles from '../report.module.css';

export function ExportReportModal({
  report,
  context,
  chartMode,
  showSummaryOTBreakdown,
  showDetailOTBreakdown,
  onClose,
}: {
  report: BuiltReport;
  context: WorkbookContext;
  chartMode: ChartMode;
  showSummaryOTBreakdown: boolean;
  showDetailOTBreakdown: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const exportingRef = useRef(false);
  const aliveRef = useRef(true);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [includeDetails, setIncludeDetails] = useState(false);
  const [layout, setLayout] = useState<DetailLayout>('separate');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(report.groups.map((group) => group.group.id)),
  );
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groupIds = report.groups.map((group) => group.group.id);
  const selectedCount = groupIds.filter((id) => selectedIds.has(id)).length;
  const allSelected = groupIds.length > 0 && selectedCount === groupIds.length;
  const noneSelected = selectedCount === 0;
  const worksheetCount = countExportWorksheets({
    includeSummary,
    includeDetails,
    groupCount: selectedCount,
    layout,
  });
  const canExport = worksheetCount > 0 && !exporting;
  const fileName = exportFileName(context.monthLabel);

  useEffect(() => {
    exportingRef.current = exporting;
  }, [exporting]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (exportingRef.current) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), [href], [tabindex]:not([tabindex="-1"])',
      )];
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, []);

  function toggleGroup(groupId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
    setError(null);
  }

  function selectAll() {
    setSelectedIds(allSelected ? new Set() : new Set(groupIds));
    setError(null);
  }

  function toggleSummary() {
    setIncludeSummary((current) => {
      const next = !current;
      setIncludeCharts(next);
      return next;
    });
    setError(null);
  }

  function confirmExport() {
    if (!canExport || exportingRef.current) return;
    const chartsRequested = includeSummary && includeCharts;
    const selectedGroupIds = groupIds.filter((id) => selectedIds.has(id));
    exportingRef.current = true;
    setExporting(true);
    setError(null);
    window.setTimeout(() => {
      void runExport(chartsRequested, selectedGroupIds, chartMode);
    }, 40);
  }

  async function runExport(chartsRequested: boolean, selectedGroupIds: string[], mode: ChartMode) {
    try {
      const chartImages = chartsRequested
        ? await renderManhourChartImages(report, selectedGroupIds, mode, context.monthLabel)
        : undefined;
      downloadConfiguredWorkbook(report, context, {
        includeSummary,
        includeCharts: chartsRequested,
        includeDetails,
        groupIds: selectedGroupIds,
        layout,
        chartImages,
        showSummaryOTBreakdown,
        showDetailOTBreakdown,
      });
      if (aliveRef.current) onClose();
    } catch (error) {
      if (!aliveRef.current) return;
      exportingRef.current = false;
      setExporting(false);
      setError(error instanceof ChartExportError
        ? 'The chart images could not be created. Uncheck Include Charts to export without charts, or try again.'
        : 'The Excel file could not be created in the browser.');
    }
  }

  const filterParts = [
    context.monthLabel,
    context.groupLabel,
    context.classificationLabel === 'All classifications' ? 'All Classifications' : context.classificationLabel,
  ];
  if (context.projectQuery.trim()) filterParts.push(context.projectQuery.trim());

  return (
    <div
      className={`${styles.exportOverlay} ${styles.noPrint}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !exporting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={styles.exportDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <header className={styles.exportHeader}>
          <h2 id={titleId}>Export Report</h2>
          <p id={descriptionId}>Select the information to include in your Excel file.</p>
        </header>
        <div className={styles.exportBody}>
          <p className={styles.exportFilters}>{filterParts.join(' · ')}</p>

          <fieldset className={styles.exportSection}>
            <legend>Report content</legend>
            <div className={styles.exportChoices}>
              <label className={includeSummary ? styles.exportChoiceOn : styles.exportChoice}>
                <Checkbox
                  checked={includeSummary}
                  onCheckedChange={toggleSummary}
                />
                <span>
                  <span className={styles.exportChoiceTitle}>Group Man-hour Summary</span>
                  <span className={styles.exportChoiceText}>Classification totals and overtime per group.</span>
                </span>
              </label>
              <label className={`${styles.exportChoice} ${styles.exportSubChoice} ${!includeSummary ? styles.exportChoiceDisabled : includeCharts ? styles.exportChoiceOn : ''}`}>
                <Checkbox
                  checked={includeSummary && includeCharts}
                  disabled={!includeSummary}
                  onCheckedChange={() => {
                    if (!includeSummary) return;
                    setIncludeCharts((current) => !current);
                    setError(null);
                  }}
                />
                <span>
                  <span className={styles.exportChoiceTitle}>Include Charts</span>
                  <span className={styles.exportChoiceText}>Add the group and category charts to the summary worksheet.</span>
                </span>
              </label>
              <label className={includeDetails ? styles.exportChoiceOn : styles.exportChoice}>
                <Checkbox
                  checked={includeDetails}
                  onCheckedChange={() => {
                    setIncludeDetails((current) => !current);
                    setError(null);
                  }}
                />
                <span>
                  <span className={styles.exportChoiceTitle}>Group Detail Tables</span>
                  <span className={styles.exportChoiceText}>Individual project man-hours and employee contributions for selected groups.</span>
                </span>
              </label>
            </div>
          </fieldset>

          <fieldset className={styles.exportSection}>
            <legend>Select Groups</legend>
            <div className={styles.exportGroupTools}>
              <label className={styles.exportCheck}>
                <Checkbox
                  checked={allSelected}
                  indeterminate={!allSelected && !noneSelected}
                  onCheckedChange={selectAll}
                />
                Select all
              </label>
              <Button type="button" variant="link" size="inline" className="hover:text-[#3980c7]" onClick={() => { setSelectedIds(new Set()); setError(null); }}>
                Clear
              </Button>
              <span className={styles.exportCount}>{formatCount(selectedCount)} of {formatCount(groupIds.length)} selected</span>
            </div>
            <div className={styles.exportGroupList}>
              {report.groups.map((group) => (
                <label key={group.group.id} className={styles.exportGroupItem}>
                  <Checkbox
                    checked={selectedIds.has(group.group.id)}
                    onCheckedChange={() => toggleGroup(group.group.id)}
                  />
                  <span>{group.group.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {includeDetails ? (
            <fieldset className={styles.exportSection}>
              <legend>Worksheet Layout</legend>
              <div className={styles.exportChoices}>
                <label className={layout === 'separate' ? styles.exportChoiceOn : styles.exportChoice}>
                  <input
                    type="radio"
                    name="worksheet-layout"
                    checked={layout === 'separate'}
                    onChange={() => setLayout('separate')}
                  />
                  <span>
                    <span className={styles.exportChoiceTitle}>Separate worksheet per group</span>
                    <span className={styles.exportChoiceText}>Each selected group will have its own worksheet.</span>
                  </span>
                </label>
                <label className={layout === 'combined' ? styles.exportChoiceOn : styles.exportChoice}>
                  <input
                    type="radio"
                    name="worksheet-layout"
                    checked={layout === 'combined'}
                    onChange={() => setLayout('combined')}
                  />
                  <span>
                    <span className={styles.exportChoiceTitle}>Combine groups into one worksheet</span>
                    <span className={styles.exportChoiceText}>All selected group detail tables will be included in one worksheet.</span>
                  </span>
                </label>
              </div>
            </fieldset>
          ) : null}

          <div className={styles.exportPreview}>
            <p className={styles.exportFileName}>{fileName}</p>
            <p className={styles.exportFileMeta}>
              {formatCount(selectedCount)} {selectedCount === 1 ? 'group' : 'groups'}
              {' · '}
              {formatCount(worksheetCount)} {worksheetCount === 1 ? 'worksheet' : 'worksheets'}
              {includeSummary && includeCharts ? ' · Charts included' : ''}
            </p>
          </div>
          {error ? <p className={styles.inlineError} role="alert">{error}</p> : null}
        </div>
        <footer className={styles.exportFooter}>
          <Button type="button" variant="outline" onClick={onClose} disabled={exporting}>
            Cancel
          </Button>
          <Tooltip>
            <TooltipTrigger render={<span className="inline-flex" />}>
              <Button
                type="button"
                onClick={confirmExport}
                disabled={!canExport}
              >
                {exporting
                  ? <LoaderCircle size={15} strokeWidth={1.75} className={styles.spinner} aria-hidden="true" />
                  : <Download size={15} strokeWidth={1.75} aria-hidden="true" />}
                {exporting ? 'Exporting...' : 'Export to Excel'}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{canExport ? 'Create the Excel file' : 'Select report content and at least one group'}</TooltipContent>
          </Tooltip>
        </footer>
      </div>
    </div>
  );
}
