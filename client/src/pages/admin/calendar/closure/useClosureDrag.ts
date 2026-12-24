import { useCallback, useEffect, useState } from 'react';
import { closuresApi } from '@/lib/api/closures';
import type { Closure } from '@/lib/api/closures';
import { getApiErrorMessage } from '@/lib/api/errors';
import { notify } from '@/lib/toast';
import { useSiteRef } from '@/contexts/SiteContext';
import type { CalendarData } from '../useCalendarData';

interface Drag {
  start: string;
  hover: string;
  /** Pressed on its first or last day, a closure stretches. */
  resized: { closure: Closure; fixedDay: string } | null;
}

function orderDates(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

function span({ start, hover, resized }: Drag): [string, string] {
  return orderDates(resized ? resized.fixedDay : start, hover);
}

/** The gestures of a grid of days: a click, a range, or the edge of a closure moved. */
export function useClosureDrag({
  data,
  canEdit,
  onDay,
  onClosure,
  onRange,
  onReload,
}: {
  data: CalendarData;
  canEdit: boolean;
  onDay: (date: string) => void;
  onClosure: (closure: Closure) => void;
  onRange: (start: string, end: string) => void;
  onReload: () => void;
}) {
  const site = useSiteRef();
  const [drag, setDrag] = useState<Drag | null>(null);

  const press = (date: string) => {
    if (!canEdit) return;
    const closure = data[date]?.closure;
    const fixedDay =
      closure?.start_date === date
        ? closure.end_date
        : closure?.end_date === date
          ? closure.start_date
          : null;
    setDrag({
      start: date,
      hover: date,
      resized: closure && fixedDay ? { closure, fixedDay } : null,
    });
  };

  const hover = (date: string) => setDrag((prev) => prev && { ...prev, hover: date });

  const release = useCallback(async () => {
    if (!drag) return;
    setDrag(null);
    const closure = data[drag.start]?.closure;
    if (drag.hover === drag.start) {
      if (closure) onClosure(closure);
      else onDay(drag.start);
      return;
    }
    const [start, end] = span(drag);
    if (!drag.resized) {
      onRange(start, end);
      return;
    }
    try {
      await closuresApi.update(site, drag.resized.closure.id, { start_date: start, end_date: end });
      onReload();
    } catch (error) {
      notify.error(getApiErrorMessage(error, 'Impossible de déplacer la fermeture.'));
    }
  }, [site, drag, data, onDay, onClosure, onRange, onReload]);

  useEffect(() => {
    if (!drag) return;
    window.addEventListener('mouseup', release);
    return () => window.removeEventListener('mouseup', release);
  }, [drag, release]);

  /** The shade of a day under the gesture. */
  const shade = (date: string): string => {
    if (!drag) return '';
    const [start, end] = span(drag);
    if (date < start || date > end) return '';
    return drag.resized ? 'bg-primary/30' : 'bg-primary/20';
  };

  return { press, hover, shade };
}
