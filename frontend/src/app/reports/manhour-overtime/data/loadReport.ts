import type { ManhourReportPayload } from './types';
import { getMockPayload } from './mockData';

/**
 * Frontend stand-in for the man-hour report API.
 *
 * Replace this function with a request that returns one `ManhourReportPayload`
 * for the selected month. Table components should keep reading that payload
 * through `buildReport`. Filtering currently runs in the browser on the month
 * payload. Move it server-side only if the API starts returning a narrower set.
 *
 * Temporary overtime assumption (see `utils/reportCalculations.ts`):
 * regular project hours and overtime are separate. Overtime is per employee
 * per month, not per project or classification. Total MH = regular + overtime.
 * Project and classification filters do not change overtime.
 *
 * The short delay below only demonstrates the loading state.
 */
export function loadManhourReport(month: string): Promise<ManhourReportPayload> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(getMockPayload(month)), 350);
  });
}
