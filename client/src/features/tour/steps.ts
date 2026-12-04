import type { Step } from 'react-joyride';

export type TourName = 'orientation' | 'catalog' | 'stats';

export interface TourContext {
  mobile: boolean;
  /** Whether the setup guide has steps left to this account. */
  withGuide: boolean;
}

/** Preference key that records a finished tour, so it is not replayed. */
export const TOUR_FLAGS: Record<TourName, 'tour_done' | 'tour_catalog_done' | 'tour_stats_done'> = {
  orientation: 'tour_done',
  catalog: 'tour_catalog_done',
  stats: 'tour_stats_done',
};

/**
 * Cards and table are both mounted, one hidden by a breakpoint, so a plain
 * selector would hand back the copy the viewport does not show.
 */
function firstVisible(selector: string) {
  return () =>
    Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
      (element) => element.getClientRects().length > 0
    ) ?? null;
}

function orientation(mobile: boolean, withGuide: boolean): Step[] {
  const steps: Step[] = [
    {
      target: mobile ? '[data-tour="nav-mobile"]' : '[data-tour="nav"]',
      title: 'Vos espaces de travail',
      content: 'Les menus d’un côté, ce que voient les étudiants de l’autre.',
      placement: mobile ? 'top' : 'right',
    },
  ];
  if (withGuide) {
    steps.push({
      target: mobile ? '[data-tour="setup-mobile"]' : '[data-tour="setup"]',
      title: 'Pour bien démarrer',
      content:
        'Les étapes pour préparer votre restaurant, dans l’ordre.',
      placement: mobile ? 'bottom' : 'right',
    });
  }
  // The search is hidden on a phone.
  if (!mobile) {
    steps.push({
      target: '[data-tour="search"]',
      title: 'Tout à portée de main',
      content:
        'Retrouvez un plat, une date ou une actualité, et lancez les actions courantes.',
      placement: 'bottom',
    });
  }
  steps.push(
    {
      target: '[data-tour="calendar-new"]',
      title: 'Composer un menu',
      content:
        'Créez le menu d’un jour, ou reprenez celui d’une journée déjà servie pour aller plus vite.',
      placement: 'bottom',
    },
    // The publish toggle lives in the week view, which a phone never opens: it
    // opens on the day view, where the step becomes a plain centred card.
    mobile
      ? {
          target: 'body',
          title: 'Publier',
          content:
            'Un menu reste un brouillon tant que vous ne l’avez pas publié. Une fois publié, il apparaît sur la page consultée par les étudiants.',
          placement: 'center',
        }
      : {
          target: firstVisible('[data-tour="calendar-publish"]'),
          title: 'Publier',
          content:
            'Un menu reste un brouillon tant que vous ne l’avez pas publié. Une fois publié, il apparaît sur la page consultée par les étudiants.',
          placement: 'bottom',
        }
  );
  return steps;
}

function catalog(): Step[] {
  return [
    {
      target: '[data-tour="catalog-toolbar"]',
      title: 'Retrouver un plat',
      content: 'Cherchez par nom, filtrez par catégorie, par label ou par certification.',
      placement: 'bottom',
    },
    {
      target: firstVisible('[data-dish-key]'),
      title: 'Une fiche par plat',
      content:
        'Ouvrez un plat pour sa photo, ses labels, sa fréquence de service et la note que lui donnent les étudiants.',
      placement: 'bottom',
    },
  ];
}

function stats(): Step[] {
  return [
    {
      target: '[data-tour="stats-tabs"]',
      title: 'Par où commencer',
      content:
        'Combien de monde a regardé le menu, ce que les étudiants en ont pensé, et si vos menus partent à temps.',
      placement: 'bottom',
    },
    {
      target: '[data-tour="stats-period"]',
      title: 'La période',
      content:
        'Toutes les statistiques en dessous sont basées sur cette fenêtre. Resserrez-la pour voir l’effet d’un changement récent, élargissez-la pour lisser les vacances et les jours creux.',
      placement: 'bottom',
    },
    {
      target: '[data-tour="stats-tabs"]',
      title: 'Les avis des étudiants',
      content:
        'Ils peuvent donner leur avis sur le menu chaque jour. L’onglet Avis montre la part qui a aimé, plat par plat, et signale ceux à surveiller.',
      placement: 'bottom',
    },
  ];
}

export function stepsFor(tour: TourName, { mobile, withGuide }: TourContext): Step[] {
  if (tour === 'catalog') return catalog();
  if (tour === 'stats') return stats();
  return orientation(mobile, withGuide);
}
