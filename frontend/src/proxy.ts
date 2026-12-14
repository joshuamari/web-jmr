import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost/newwebjmr/api';
const LOGIN_URL = process.env.NEXT_PUBLIC_KDT_LOGIN_URL || 'http://localhost/KDTPortalLogin/';

/**
 * The new home page and reports list are limited to two people.
 * JMC and an individual report keep their own checks.
 */
export async function proxy(request: NextRequest) {
  const area = shellArea(request.nextUrl.pathname);
  if (area === null) {
    return NextResponse.next();
  }

  const cookie = request.headers.get('cookie') ?? '';
  if (!cookie.includes('userID=')) {
    return NextResponse.redirect(LOGIN_URL);
  }

  let allowed = false;
  let signedOut = false;
  try {
    const response = await fetch(`${API_BASE}/app-shell-access`, {
      headers: {
        Accept: 'application/json',
        cookie,
      },
      cache: 'no-store',
    });
    allowed = response.ok;
    signedOut = response.status === 401;
  } catch {
    allowed = false;
  }

  if (signedOut) {
    return NextResponse.redirect(LOGIN_URL);
  }

  if (!allowed) {
    const target = area === 'reports' ? '/webJMR/Reports' : '/webJMR/';
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

function shellArea(pathname: string): 'home' | 'reports' | null {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (path === '/' || path === '/web-jmr') return 'home';
  if (path === '/reports' || path === '/web-jmr/reports') return 'reports';
  return null;
}

export const config = {
  matcher: ['/', '/reports', '/web-jmr', '/web-jmr/reports'],
};
