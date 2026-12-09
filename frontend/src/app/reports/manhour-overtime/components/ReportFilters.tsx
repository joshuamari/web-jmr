'use client';

import { useEffect, useId, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { ChevronDown, Download, Printer, Search, X } from 'lucide-react';
import type { Classification, Group } from '../data/types';
import { MonthYearPicker } from './MonthYearPicker';
import styles from '../report.module.css';

type ReportFiltersProps = {
  month: string;
  groups: Group[];
  selectedGroupIds: readonly string[];
  groupLabel: string;
  classifications: Classification[];
  selectedClassificationIds: readonly string[];
  classificationLabel: string;
  projectQuery: string;
  disabled: boolean;
  exportDisabled: boolean;
  exportTitle: string;
  onMonthChange: (month: string) => void;
  onGroupsChange: (ids: string[]) => void;
  onClassificationsChange: (ids: string[]) => void;
  onProjectQueryChange: (query: string) => void;
  onPrint: () => void;
  onExport: () => void;
};

export function ReportFilters({
  month,
  groups,
  selectedGroupIds,
  groupLabel,
  classifications,
  selectedClassificationIds,
  classificationLabel,
  projectQuery,
  disabled,
  exportDisabled,
  exportTitle,
  onMonthChange,
  onGroupsChange,
  onClassificationsChange,
  onProjectQueryChange,
  onPrint,
  onExport,
}: ReportFiltersProps) {
  const [classOpen, setClassOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const classRootRef = useRef<HTMLDivElement>(null);
  const groupRootRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  if (disabled && classOpen) setClassOpen(false);
  if (disabled && groupOpen) setGroupOpen(false);
  const monthId = useId();
  const groupButtonId = useId();
  const groupMenuId = useId();
  const classButtonId = useId();
  const classMenuId = useId();
  const searchId = useId();

  const selectedGroupSet = new Set(selectedGroupIds);
  const selectedCount = groups.filter((group) => selectedGroupSet.has(group.id)).length;
  const allGroupsSelected = groups.length > 0 && selectedCount === groups.length;
  const noGroupsSelected = selectedCount === 0;

  useMenuDismiss(classOpen, classRootRef, setClassOpen);
  useMenuDismiss(groupOpen, groupRootRef, setGroupOpen);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = !allGroupsSelected && !noGroupsSelected;
    }
  }, [groupOpen, allGroupsSelected, noGroupsSelected]);

  function toggleClassification(id: string) {
    const next = new Set(selectedClassificationIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onClassificationsChange(classifications.filter((item) => next.has(item.id)).map((item) => item.id));
  }

  function toggleGroup(id: string) {
    const next = new Set(selectedGroupIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onGroupsChange(groups.filter((group) => next.has(group.id)).map((group) => group.id));
  }

  function toggleAllGroups() {
    onGroupsChange(allGroupsSelected ? [] : groups.map((group) => group.id));
  }

  return (
    <div className={styles.toolbar}>
      <div className={`${styles.field} ${styles.fieldMonth}`}>
        <label className={styles.label} id={`${monthId}-label`} htmlFor={monthId}>Month</label>
        <MonthYearPicker
          id={monthId}
          labelledBy={`${monthId}-label`}
          value={month}
          disabled={disabled}
          onChange={onMonthChange}
        />
      </div>

      <div className={`${styles.field} ${styles.fieldGroup}`} ref={groupRootRef}>
        <span className={styles.label} id={`${groupButtonId}-label`}>Group</span>
        <button
          type="button"
          id={groupButtonId}
          className={styles.classButton}
          aria-labelledby={`${groupButtonId}-label ${groupButtonId}`}
          aria-expanded={groupOpen}
          aria-controls={groupMenuId}
          disabled={disabled}
          title={groupLabel}
          onClick={() => {
            setGroupOpen((current) => !current);
            setClassOpen(false);
          }}
        >
          <span className={styles.classButtonLabel}>{groupLabel}</span>
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={groupOpen ? styles.chevronOpen : styles.chevron} />
        </button>
        {groupOpen ? (
          <div className={`${styles.menu} ${styles.groupMenu}`} id={groupMenuId}>
            <label className={`${styles.option} ${styles.groupSelectAll}`}>
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={allGroupsSelected}
                onChange={toggleAllGroups}
              />
              <span>Select All Groups</span>
            </label>
            <div className={styles.groupMenuList} role="group" aria-label="Groups">
              {groups.map((group) => (
                <label key={group.id} className={styles.option}>
                  <input
                    type="checkbox"
                    checked={selectedGroupSet.has(group.id)}
                    onChange={() => toggleGroup(group.id)}
                  />
                  <span className={styles.optionName}>{group.name}</span>
                </label>
              ))}
            </div>
            <div className={styles.menuFooter}>
              <span className={styles.menuCount}>{selectedCount} selected</span>
              <button type="button" className={styles.menuDone} onClick={() => setGroupOpen(false)}>
                Done
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className={`${styles.field} ${styles.fieldClass}`} ref={classRootRef}>
        <span className={styles.label} id={`${classButtonId}-label`}>Classification</span>
        <button
          type="button"
          id={classButtonId}
          className={styles.classButton}
          aria-labelledby={`${classButtonId}-label ${classButtonId}`}
          aria-expanded={classOpen}
          aria-controls={classMenuId}
          disabled={disabled}
          onClick={() => {
            setClassOpen((current) => !current);
            setGroupOpen(false);
          }}
        >
          <span className={styles.classButtonLabel}>{classificationLabel}</span>
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={classOpen ? styles.chevronOpen : styles.chevron} />
        </button>
        {classOpen ? (
          <div className={styles.menu} id={classMenuId}>
            <div className={styles.menuActions}>
              <button type="button" onClick={() => onClassificationsChange(classifications.map((item) => item.id))}>
                Select all
              </button>
              <button type="button" onClick={() => onClassificationsChange([])}>
                Clear
              </button>
            </div>
            <div role="group" aria-label="Classifications">
              {classifications.map((classification) => (
                <label key={classification.id} className={styles.option}>
                  <input
                    type="checkbox"
                    checked={selectedClassificationIds.includes(classification.id)}
                    onChange={() => toggleClassification(classification.id)}
                  />
                  <span>{classification.name}</span>
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className={`${styles.field} ${styles.fieldSearch}`}>
        <label className={styles.label} htmlFor={searchId}>Project</label>
        <div className={styles.searchControl}>
          <span className={styles.searchIcon} aria-hidden="true">
            <Search size={14} strokeWidth={1.75} />
          </span>
          <input
            id={searchId}
            className={`${styles.input} ${styles.searchInput}`}
            type="search"
            value={projectQuery}
            disabled={disabled}
            placeholder="Search projects..."
            onChange={(event) => onProjectQueryChange(event.target.value)}
          />
          {projectQuery ? (
            <button
              type="button"
              className={styles.clearButton}
              aria-label="Clear project search"
              disabled={disabled}
              onClick={() => onProjectQueryChange('')}
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          ) : null}
        </div>
      </div>

      <div className={`${styles.actions} ${styles.noPrint}`}>
        <button type="button" className={styles.outline} disabled={disabled} title="Print the summary report" onClick={onPrint}>
          <Printer size={15} strokeWidth={1.75} aria-hidden="true" />
          Print
        </button>
        <button type="button" className={styles.primary} disabled={disabled || exportDisabled} title={exportTitle} onClick={onExport}>
          <Download size={15} strokeWidth={1.75} aria-hidden="true" />
          Export to Excel
        </button>
      </div>
    </div>
  );
}

function useMenuDismiss(
  open: boolean,
  rootRef: RefObject<HTMLDivElement | null>,
  setOpen: Dispatch<SetStateAction<boolean>>,
) {
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, rootRef, setOpen]);
}
