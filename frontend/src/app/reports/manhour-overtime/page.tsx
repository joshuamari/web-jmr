import type { Metadata } from 'next';
import { ManhourOvertimeReport } from './ManhourOvertimeReport';

export const metadata: Metadata = {
  title: 'Manhour Category Report · Web JMR',
  description: 'Group and employee man-hours by classification and project, with overtime totals.',
};

export default function ManhourOvertimeReportPage() {
  return <ManhourOvertimeReport />;
}
