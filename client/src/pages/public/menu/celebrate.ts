const SAFFRON = '#F5A524';
const COLORS = ['#093EAA', '#4F6BDB', '#6FA8E8', SAFFRON];

type Burst = 'confetti' | 'hearts' | 'stars';

export function burst(origin: HTMLElement | null, kind: Burst = 'confetti') {
  const rect = origin?.getBoundingClientRect();
  import('canvas-confetti')
    .then(({ default: confetti }) => {
      const at = rect
        ? {
            x: (rect.left + rect.width / 2) / window.innerWidth,
            y: (rect.top + rect.height / 2) / window.innerHeight,
          }
        : { x: 0.5, y: 0.7 };
      const shapes =
        kind === 'hearts'
          ? [confetti.shapeFromText({ text: '\u2665\ufe0e', scalar: 2, color: SAFFRON })]
          : kind === 'stars'
            ? (['star'] as const)
            : undefined;
      confetti({
        particleCount: kind === 'stars' ? 90 : 36,
        spread: kind === 'stars' ? 100 : 70,
        startVelocity: kind === 'stars' ? 38 : 24,
        scalar: kind === 'hearts' ? 1.6 : 1,
        ticks: 140,
        origin: at,
        colors: kind === 'hearts' ? [SAFFRON, '#D97A5A'] : COLORS,
        shapes: shapes ? [...shapes] : undefined,
        disableForReducedMotion: true,
      });
    })
    .catch(() => {});
}
