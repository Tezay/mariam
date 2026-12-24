type DeltaTone = 'positive' | 'negative' | 'neutral';

export const TONE_CLASS: Record<DeltaTone, string> = {
  positive: 'text-emerald-600 dark:text-emerald-400',
  negative: 'text-red-600 dark:text-red-400',
  neutral: 'text-muted-foreground',
};

export interface KpiDelta {
  text: string;
  tone: DeltaTone;
}

/** Higher is better for every rate we surface, so the sign drives the tone. */
export function rateDelta(delta: number | null | undefined, text: string | null): KpiDelta | null {
  if (!text || delta === null || delta === undefined) return null;
  return { text, tone: delta > 0 ? 'positive' : delta < 0 ? 'negative' : 'neutral' };
}
