const SAFFRON = '#F5A524';
const COLORS = ['#093EAA', '#4F6BDB', '#6FA8E8', SAFFRON];

const BURSTS = {
  confetti: { particleCount: 36, spread: 70, startVelocity: 24 },
  hearts: { particleCount: 36, spread: 70, startVelocity: 24, scalar: 1.6 },
  stars: { particleCount: 90, spread: 100, startVelocity: 38 },
  celebration: { particleCount: 90, spread: 70, startVelocity: 38 },
};

export function burst(origin: HTMLElement | null, kind: keyof typeof BURSTS = 'confetti') {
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
      // The library's worker comes from a blob: URL, which the Content-Security-Policy refuses.
      const fire = confetti.create(undefined, { resize: true, useWorker: false });
      fire({
        ...BURSTS[kind],
        ticks: 140,
        origin: at,
        colors: kind === 'hearts' ? [SAFFRON, '#D97A5A'] : COLORS,
        shapes: shapes ? [...shapes] : undefined,
        disableForReducedMotion: true,
      });
    })
    .catch(() => {});
}
