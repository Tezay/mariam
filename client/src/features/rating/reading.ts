import type { components } from '@/lib/api/schema.gen';

export type Reliability = NonNullable<components['schemas']['Dish']['reliability']>;

export const RELIABILITY: Record<Reliability, { label: string; hint: string; tone: string }> = {
  indicative: {
    label: 'Indicatif',
    hint: 'Peu d’avis : le chiffre peut encore beaucoup bouger.',
    tone: 'bg-muted text-muted-foreground',
  },
  first_signal: {
    label: 'Premier signal',
    hint: 'Une tendance se dessine.',
    tone: 'bg-primary/10 text-primary',
  },
  solid: {
    label: 'Solide',
    hint: 'Assez d’avis pour un résultat fiable.',
    tone: 'bg-green-500/10 text-green-600 dark:text-green-400',
  },
};

export const ADJUSTED_HINT =
  'Part des avis positifs, ramenée vers la moyenne du site tant que le plat en a peu.';
