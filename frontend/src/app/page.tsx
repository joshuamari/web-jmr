import Image from 'next/image';
import Link from 'next/link';
import webJmrLogo from './web-jmr-logo.png';
import styles from './section.module.css';

export default function HomePage() {
  return (
    <main className={styles.page}>
      <Image
        src={webJmrLogo}
        alt="Web JMR logo"
        priority
        unoptimized
        draggable={false}
        className={styles.brandLogo}
      />
      <h1 className={styles.pageTitle}>Web JMR</h1>
      <p className={styles.lead}>
        JMC import is one section of this app. New pages, starting with reports, are added here.
        The old Web JMR stays in place until each screen is moved over.
      </p>
      <div className={styles.grid}>
        <Link href="/jmc" className={styles.card}>
          <h2>JMC</h2>
          <p>Import new Job Manhour Category records from Excel.</p>
        </Link>
        <Link href="/reports" className={styles.card}>
          <h2>Reports</h2>
          <p>Report pages for the new Web JMR will be built here.</p>
        </Link>
      </div>
    </main>
  );
}
