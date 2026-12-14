import { getManhourReport } from '@/lib/api';
import type { ManhourReportPayload } from './types';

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
    throw new Error(message);
  }
  return candidate;
}

function isPayload(value: unknown): value is ManhourReportPayload {
  if (!value || typeof value !== 'object') return false;
  return 'month' in value && 'groups' in value && 'projects' in value
    && 'regularEntries' in value && 'overtimeEntries' in value && 'classifications' in value;
}
