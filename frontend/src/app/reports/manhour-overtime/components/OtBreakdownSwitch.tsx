'use client';

import { useId } from 'react';
import { Switch } from '@/components/ui/switch';
import styles from '../report.module.css';

export function OtBreakdownSwitch({
  checked,
  onCheckedChange,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const switchId = useId();
  return (
    <label htmlFor={switchId} className={`${styles.otSwitch} ${styles.noPrint}`}>
      <span>Show OT Breakdown</span>
      <Switch id={switchId} checked={checked} onCheckedChange={onCheckedChange} />
    </label>
  );
}
