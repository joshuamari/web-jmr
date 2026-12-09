import Link from 'next/link';
import styles from '../section.module.css';

const reports = [
  {
    href: '/reports/manhour-overtime',
    title: 'Man-hour & Overtime Report',
    text: 'Regular man-hours and overtime by group, classification, and project.',
  },
];

export default function ReportsPage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.pageTitle}>Reports</h1>
      <p className={styles.lead}>
        Choose a report. More reports will be added here.
        Reports that still live in the old Web JMR stay there until they are moved.
      </p>
      <div className={styles.grid}>
        {reports.map((report) => (
          <Link key={report.href} href={report.href} className={styles.card}>
            <h2>{report.title}</h2>
            <p>{report.text}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
