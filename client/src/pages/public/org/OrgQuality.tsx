import { Leaf } from 'lucide-react';
import type { OrgOverview } from '@/lib/api/sites';
import { cn } from '@/lib/utils';
import { formatShare } from '../site/quality-view';

// The first three only: they hold on one line, even on a phone.
const SHOWN = 3;

const STYLES = {
  card: {
    box: 'border-site-line bg-site-surface p-4 sm:p-5',
    raised: 'bg-site-raised',
    subtle: 'text-site-subtle',
    leaf: 'text-site-ok',
  },
  hero: {
    box: 'border-white/20 bg-white/10 p-4 text-white backdrop-blur-md',
    raised: 'bg-white/15',
    subtle: 'text-white/75',
    leaf: 'text-white',
  },
};

/** The shares of the dishes the organization's sites served; nothing without a menu. */
export function OrgQuality({
  menus,
  variant = 'card',
  className,
}: {
  menus: OrgOverview['quality']['menus'];
  variant?: keyof typeof STYLES;
  className?: string;
}) {
  if (!menus) return null;
  const style = STYLES[variant];
  const shares = [
    { label: 'fait maison', value: menus.homemade },
    { label: 'de saison', value: menus.seasonal },
    { label: 'local', value: menus.local },
    { label: 'labellisé', value: menus.labelled },
    { label: 'plats principaux végétariens', value: menus.vegetarian ?? 0 },
  ].filter(({ value }) => value > 0);
  if (shares.length === 0) return null;

  return (
    <section className={cn('flex flex-col gap-3 rounded-[20px] border', style.box, className)}>
      <div>
        <h2 className="flex items-center gap-2 text-[0.9375rem] font-bold">
          <Leaf aria-hidden className={`h-4 w-4 ${style.leaf}`} />
          Dans les assiettes
        </h2>
        <p className={`text-[0.8125rem] ${style.subtle}`}>
          Les plats servis ces {menus.days}&nbsp;derniers jours
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {shares.slice(0, SHOWN).map(({ label, value }) => (
          <div
            key={label}
            className={`flex flex-col-reverse rounded-2xl px-2.5 py-2.5 sm:px-3 ${style.raised}`}
          >
            <dt className={`whitespace-nowrap text-xs sm:text-[0.8125rem] ${style.subtle}`}>
              {label}
            </dt>
            <dd className="text-xl font-extrabold tracking-tight">{formatShare(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
