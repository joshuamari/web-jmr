'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './AppNav.module.css';

const links = [
  { href: '/', label: 'Home' },
  { href: '/jmc', label: 'JMC' },
  { href: '/reports', label: 'Reports' },
];

/** Temporary. Drop a prefix here to show the shared bar on that section again. */
const HIDDEN_NAV_PREFIXES = ['/jmc', '/reports'];

export function AppNav() {
  const pathname = usePathname();
  if (hideSharedNav(pathname)) return null;

  return (
    <header className={styles.bar}>
      <Link href="/" className={styles.brand}>
        Web JMR
      </Link>
      <nav className={styles.links} aria-label="Web JMR">
        {links.map((link) => {
          const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={active ? styles.active : styles.link}
              aria-current={active ? 'page' : undefined}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

function hideSharedNav(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return HIDDEN_NAV_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
