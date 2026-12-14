import { getManhourReport } from '@/lib/api';
import type { ManhourReportPayload } from './types';

export class ReportLoadError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ReportLoadError';
    this.status = status;
  }
}

/**
 * Loads one calendar month from the man-hour report API.
 * Filtering stays in the browser through `buildReport`.
 */
export async function loadManhourReport(month: string): Promise<ManhourReportPayload> {
  const result = await getManhourReport(month);
  const body = result.body;
  const candidate = body && typeof body === 'object' && 'data' in body ? body.data : undefined;
  if (!result.ok || !isPayload(candidate)) {
    const message = body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
      ? body.message
      : 'The report could not be loaded.';
    throw new ReportLoadError(message, result.status);
  }
  return candidate;
}

function isPayload(value: unknown): value is ManhourReportPayload {
  if (!value || typeof value !== 'object') return false;
  if (!('groupScope' in value)) return false;
  const scope = value.groupScope;
  if (scope !== 'all' && scope !== 'assigned') return false;
  return 'month' in value && 'groups' in value && 'projects' in value
    && 'regularEntries' in value && 'overtimeEntries' in value && 'classifications' in value;
}
