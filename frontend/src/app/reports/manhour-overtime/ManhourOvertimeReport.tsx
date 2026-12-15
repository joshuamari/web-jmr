'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Inbox, Info, LoaderCircle, SearchX, SlidersHorizontal, Users } from 'lucide-react';
import { getLoginUrl, getWebJmrReportsUrl } from '@/lib/api';
import { currentReportMonth, formatReportMonth } from './components/MonthYearPicker';
import { loadManhourReport, ReportLoadError } from './data/loadReport';
import type { Classification, Group, ManhourReportPayload } from './data/types';
import { ExportReportModal } from './components/ExportReportModal';
import { GroupDetailTables } from './components/GroupDetailTables';
import { OtBreakdownSwitch } from './components/OtBreakdownSwitch';
import { PivotTable } from './components/PivotTable';
import { GroupSummaryTable } from './components/GroupSummaryTable';
import { ReportCharts } from './components/ReportCharts';
import { ReportEmptyState } from './components/ReportEmptyState';
import { ReportFilters } from './components/ReportFilters';
import { ReportSummaryCards } from './components/ReportSummaryCards';
import { type ChartMode } from './utils/chartData';
import { buildReport } from './utils/reportCalculations';
import styles from './report.module.css';

type DetailView = 'pivot' | 'group';

export function ManhourOvertimeReport() {
  const [month, setMonth] = useState<string | null>(null);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedClassificationIds, setSelectedClassificationIds] = useState<string[]>([]);
  const [projectQuery, setProjectQuery] = useState('');
  const [payload, setPayload] = useState<ManhourReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [chartMode, setChartMode] = useState<ChartMode>('percent');
  const [detailView, setDetailView] = useState<DetailView>('group');
  const [showSummaryOTBreakdown, setShowSummaryOTBreakdown] = useState(false);
  const [showDetailOTBreakdown, setShowDetailOTBreakdown] = useState(false);

  useEffect(() => {
    document.body.classList.add('manhour-report-page');
    return () => document.body.classList.remove('manhour-report-page');
  }, []);

  useEffect(() => {
    setMonth(currentReportMonth());
  }, []);

  useEffect(() => {
    if (!month) return undefined;
    let cancelled = false;
    loadManhourReport(month).then((next) => {
      if (cancelled) return;
      setPayload(next);
      setSelectedGroupIds(next.groups.map((group) => group.id));
      setSelectedClassificationIds(next.classifications.map((classification) => classification.id));
      setLoadError(null);
      setLoading(false);
    }).catch((error: unknown) => {
      if (cancelled) return;
      if (error instanceof ReportLoadError && error.status === 401) {
        window.location.href = getLoginUrl();
        return;
      }
      if (error instanceof ReportLoadError && error.status === 403) {
        window.location.href = getWebJmrReportsUrl();
        return;
      }
      setPayload(null);
      setLoadError(error instanceof Error && error.message ? error.message : 'The report could not be loaded.');
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [month]);

  const report = useMemo(() => {
    if (!payload) return null;
    return buildReport(payload, {
      groupIds: selectedGroupIds,
      classificationIds: selectedClassificationIds,
      projectQuery,
    });
  }, [payload, selectedGroupIds, selectedClassificationIds, projectQuery]);

  const monthIsEmpty = !!payload && payload.groups.length === 0 && payload.projects.length === 0
    && payload.regularEntries.length === 0 && payload.overtimeEntries.length === 0;
  const monthLabel = month ? formatReportMonth(month) : '';
  const groups = payload?.groups ?? [];
  const classifications = payload?.classifications ?? [];
  const groupLabel = describeGroups(groups, selectedGroupIds);
  const noGroupsSelected = selectedGroupIds.length === 0;
  const classificationLabel = describeClassifications(classifications, selectedClassificationIds);
  const searchLabel = projectQuery.trim() ? projectQuery.trim() : 'All projects';

  const exportDisabled = !report || monthIsEmpty || report.noClassificationsSelected || report.groups.length === 0;
  let exportTitle = 'Export to Excel';
  if (loading) exportTitle = 'Report is still loading';
  else if (monthIsEmpty || !report) exportTitle = 'No report data to export for this month';
  else if (noGroupsSelected) exportTitle = 'Select a group before exporting';
  else if (report.noClassificationsSelected) exportTitle = 'Select a classification before exporting';
  else if (report.groups.length === 0) exportTitle = 'No groups to export';

  const showSummary = !!report && !monthIsEmpty && !report.noClassificationsSelected && report.groups.length > 0;
  const showDetail = !!report && showSummary && report.projects.length > 0;
  const showNoProjects = !!report && showSummary && report.projects.length === 0;

  function onMonthChange(next: string) {
    setMonth(next);
    setPayload(null);
    setLoading(true);
    setLoadError(null);
    setExportOpen(false);
  }

  function onExport() {
    if (!report || exportDisabled) return;
    setExportOpen(true);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>Manhour Category Report</h1>
      </header>
      <div className={styles.content}>
        <a href={getWebJmrReportsUrl()} className={`${styles.back} ${styles.noPrint}`}>
          <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
          Back to Reports
        </a>

        <ReportFilters
          month={month ?? ''}
          groups={groups}
          selectedGroupIds={selectedGroupIds}
          groupLabel={groupLabel}
          classifications={classifications}
          selectedClassificationIds={selectedClassificationIds}
          classificationLabel={classificationLabel}
          projectQuery={projectQuery}
          disabled={loading || !month}
          exportDisabled={exportDisabled}
          exportTitle={exportTitle}
          onMonthChange={onMonthChange}
          onGroupsChange={setSelectedGroupIds}
          onClassificationsChange={setSelectedClassificationIds}
          onProjectQueryChange={setProjectQuery}
          onPrint={() => window.print()}
          onExport={onExport}
        />
        <p className={styles.filterSummary}>
          {monthLabel}. Group: {groupLabel}. Classifications: {classificationLabel}. Project: {searchLabel}.
        </p>

        {loading ? (
          <div className={styles.loading} role="status">
            <LoaderCircle size={18} strokeWidth={1.75} className={styles.spinner} aria-hidden="true" />
            Loading man-hour data...
          </div>
        ) : null}

        {!loading && loadError ? (
          <ReportEmptyState
            icon={<Inbox size={20} strokeWidth={1.75} aria-hidden="true" />}
            title="Report unavailable"
            text={loadError}
          />
        ) : null}

        {!loading && !loadError && report ? (
          <>
            <ReportSummaryCards
              regularHours={monthIsEmpty ? 0 : report.summary.regularHours}
              overtimeHours={monthIsEmpty ? 0 : report.summary.overtimeHours}
              projectCount={monthIsEmpty ? 0 : report.summary.projectCount}
              groupCount={monthIsEmpty ? 0 : report.summary.groupCount}
            />

            {monthIsEmpty ? (
              <ReportEmptyState
                icon={<Inbox size={20} strokeWidth={1.75} aria-hidden="true" />}
                title="No report data"
                text={
                  payload?.groupScope === 'assigned'
                    ? `No man-hour data for your groups is available for ${monthLabel}.`
                    : `No man-hour data is available for ${monthLabel}.`
                }
              />
            ) : null}

            {!monthIsEmpty && noGroupsSelected ? (
              <ReportEmptyState
                icon={<Users size={20} strokeWidth={1.75} aria-hidden="true" />}
                title="No groups selected"
                text="Select at least one group to calculate regular man-hours and overtime."
              />
            ) : null}

            {!monthIsEmpty && !noGroupsSelected && report.noClassificationsSelected ? (
              <ReportEmptyState
                icon={<SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />}
                title="No classifications selected"
                text="Select at least one classification to calculate regular man-hours and overtime."
              />
            ) : null}

            {!monthIsEmpty && !noGroupsSelected && !report.noClassificationsSelected && report.groups.length === 0 ? (
              <ReportEmptyState
                icon={<Users size={20} strokeWidth={1.75} aria-hidden="true" />}
                title="No matching groups"
                text="No groups match the current selection."
              />
            ) : null}

            {showSummary && report.summary.regularHours === 0 ? (
              <p className={styles.inlineNote}>No regular man-hours are recorded for this selection. Group rows stay visible.</p>
            ) : null}

            {showSummary ? (
              <ReportCharts report={report} monthLabel={monthLabel} mode={chartMode} onModeChange={setChartMode} />
            ) : null}

            {showSummary ? (
              <GroupSummaryTable
                report={report}
                showOtBreakdown={showSummaryOTBreakdown}
                onShowOtBreakdown={setShowSummaryOTBreakdown}
              />
            ) : null}

            {showDetail ? (
              <p className={styles.printOnly}>
                The detailed breakdown has {report.projects.length} project columns and is not printed, so those columns are not squeezed onto the page.
                Export to Excel for the full breakdown, including employees in groups that are collapsed on screen.
              </p>
            ) : null}

            {showDetail ? (
              <div className={`${styles.detailSection} ${styles.detailStack}`}>
                <div className={`${styles.viewModeBar} ${styles.noPrint}`}>
                  <span className={styles.viewModeLabel} id="detail-view-mode-label">View Mode:</span>
                  <div className={styles.segment} role="group" aria-labelledby="detail-view-mode-label">
                    <button
                      type="button"
                      className={detailView === 'pivot' ? styles.segmentOn : styles.segmentOff}
                      aria-pressed={detailView === 'pivot'}
                      onClick={() => setDetailView('pivot')}
                    >
                      Pivot Table (One Table)
                    </button>
                    <button
                      type="button"
                      className={detailView === 'group' ? styles.segmentOn : styles.segmentOff}
                      aria-pressed={detailView === 'group'}
                      onClick={() => setDetailView('group')}
                    >
                      By Group (Separated Tables)
                    </button>
                  </div>
                  {detailView === 'pivot' ? (
                    <p className={styles.viewHint}>
                      <Info size={14} strokeWidth={1.75} aria-hidden="true" />
                      Group, Employee No. and Employee stay fixed while project columns scroll.
                    </p>
                  ) : null}
                  {detailView === 'pivot' ? (
                    <OtBreakdownSwitch checked={showDetailOTBreakdown} onCheckedChange={setShowDetailOTBreakdown} />
                  ) : null}
                </div>
                {detailView === 'pivot'
                  ? <PivotTable report={report} showOtBreakdown={showDetailOTBreakdown} />
                  : (
                    <GroupDetailTables
                      report={report}
                      showOtBreakdown={showDetailOTBreakdown}
                      onShowOtBreakdown={setShowDetailOTBreakdown}
                    />
                  )}
              </div>
            ) : null}

            {showNoProjects ? (
              <ReportEmptyState
                icon={<SearchX size={20} strokeWidth={1.75} aria-hidden="true" />}
                title="No matching projects"
                text={projectQuery.trim()
                  ? 'No projects match this search. Regular man-hours and overtime above are zero because no project columns are included.'
                  : 'No projects are available for the selected classifications.'}
              />
            ) : null}
          </>
        ) : null}
      </div>
      {exportOpen && report && month && !exportDisabled ? (
        <ExportReportModal
          key={`${month}|${selectedGroupIds.join(',')}|${selectedClassificationIds.join(',')}|${projectQuery}`}
          report={report}
          context={{
            monthId: month,
            monthLabel,
            groupLabel,
            classificationLabel,
            projectQuery,
          }}
          chartMode={chartMode}
          showSummaryOTBreakdown={showSummaryOTBreakdown}
          showDetailOTBreakdown={showDetailOTBreakdown}
          onClose={() => setExportOpen(false)}
        />
      ) : null}
    </main>
  );
}

function describeGroups(groups: readonly Group[], selectedIds: readonly string[]): string {
  const selected = new Set(selectedIds);
  const chosen = groups.filter((group) => selected.has(group.id));
  if (chosen.length === 0) return 'Select Groups';
  if (groups.length > 0 && chosen.length === groups.length) return 'All Groups';
  if (chosen.length === 1) return chosen[0].name;
  return `${chosen.length} Groups Selected`;
}

function describeClassifications(classifications: readonly Classification[], selectedIds: readonly string[]): string {
  if (selectedIds.length === 0) return 'None selected';
  if (classifications.length > 0 && selectedIds.length === classifications.length) return 'All classifications';
  if (selectedIds.length === 1) {
    return classifications.find((classification) => classification.id === selectedIds[0])?.name ?? '1 selected';
  }
  return `${selectedIds.length} selected`;
}
