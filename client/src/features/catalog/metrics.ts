import { Heart, MessageSquare, UtensilsCrossed } from 'lucide-react';
import { formatNumber, formatPercent } from '@/features/analytics/format';

export interface DishMetric {
  icon: typeof Heart;
  label: string;
  value: string;
}

export function metricsOf(row: {
  usageCount: number;
  votes: number;
  adjusted: number | null;
}): DishMetric[] {
  return [
    { icon: UtensilsCrossed, label: 'Passages au menu', value: formatNumber(row.usageCount) },
    { icon: MessageSquare, label: 'Avis reçus', value: formatNumber(row.votes) },
    { icon: Heart, label: 'Ont aimé (part ajustée)', value: formatPercent(row.adjusted) },
  ];
}
