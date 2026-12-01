import { addDays } from '@/lib/date-utils';
import { QR_SOURCES, type PageKind } from '@/lib/telemetry';

export type QrSource = (typeof QR_SOURCES)[number];

export function qrSource(params: URLSearchParams): QrSource | null {
  return (
    QR_SOURCES.find(([, tags]) =>
      Object.entries(tags).every(([key, value]) => params.get(key) === value)
    ) ?? null
  );
}

export function visitKind(qr: QrSource | null, date: string, today: string): PageKind {
  if (qr) return qr[0];
  if (date === today) return 'today';
  return date === addDays(today, 1) ? 'tomorrow' : 'day';
}
