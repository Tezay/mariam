import type { ReactNode } from 'react';
import { Accessibility, ChevronDown, Clock } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { FORMULAS, PAYMENT_OPTIONS, SERVICES } from '@/lib/site-profile';
import { cn } from '@/lib/utils';
import { SORTS, type SearchFilters, type Sort } from './search-params';

const CHIP =
  'flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[0.8125rem] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-site-brand';
const IDLE = 'border-site-line bg-site-surface hover:border-site-brand';
const ACTIVE = 'border-site-brand-solid bg-site-brand-solid text-white';

function Toggle({
  pressed,
  onChange,
  icon,
  children,
}: {
  pressed: boolean;
  onChange: (pressed: boolean) => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      className={cn(CHIP, pressed ? ACTIVE : IDLE)}
    >
      {icon}
      {children}
    </button>
  );
}

function Choices<T extends string>({
  label,
  options,
  chosen,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  chosen: T[];
  onChange: (chosen: T[]) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger className={cn(CHIP, chosen.length > 0 ? ACTIVE : IDLE)}>
        {label}
        {chosen.length > 0 && <span>({chosen.length})</span>}
        <ChevronDown aria-hidden className="h-4 w-4" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 rounded-2xl border-site-line bg-site-surface p-2 text-site-text"
      >
        <fieldset>
          <legend className="sr-only">{label}</legend>
          {options.map((option) => (
            <label
              key={option.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm hover:bg-site-raised"
            >
              <input
                type="checkbox"
                checked={chosen.includes(option.id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  onChange(
                    options
                      .map((o) => o.id)
                      .filter((id) => (id === option.id ? checked : chosen.includes(id)))
                  );
                }}
                className="h-4 w-4 accent-[rgb(var(--site-brand-solid))]"
              />
              {option.label}
            </label>
          ))}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}

interface FilterBarProps {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}

export function FilterBar({ filters, onChange }: FilterBarProps) {
  const set = (change: Partial<SearchFilters>) => onChange({ ...filters, ...change });

  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
      <Toggle
        pressed={filters.openNow}
        onChange={(openNow) => set({ openNow })}
        icon={<Clock aria-hidden className="h-4 w-4" />}
      >
        Ouvert maintenant
      </Toggle>
      <Toggle
        pressed={filters.pmr}
        onChange={(pmr) => set({ pmr })}
        icon={<Accessibility aria-hidden className="h-4 w-4" />}
      >
        Accessible PMR
      </Toggle>
      <Choices
        label="Formules"
        options={FORMULAS}
        chosen={filters.formula}
        onChange={(formula) => set({ formula })}
      />
      <Choices
        label="Paiement"
        options={PAYMENT_OPTIONS}
        chosen={filters.payment}
        onChange={(payment) => set({ payment })}
      />
      <Choices
        label="Services"
        options={SERVICES}
        chosen={filters.service}
        onChange={(service) => set({ service })}
      />
    </div>
  );
}

interface SortSelectProps {
  value: Sort | null;
  onChange: (sort: Sort) => void;
  /** The order the server applies when none is chosen. */
  defaultSort: Sort;
  sorts: Sort[];
}

export function SortSelect({ value, onChange, defaultSort, sorts }: SortSelectProps) {
  return (
    <label className="flex items-center gap-2 text-[0.8125rem] text-site-subtle">
      <span className="max-sm:sr-only">Trier par</span>
      <select
        value={value && sorts.includes(value) ? value : defaultSort}
        onChange={(event) => onChange(event.target.value as Sort)}
        className={cn(CHIP, IDLE, 'pr-2 text-base text-site-text md:text-[0.8125rem]')}
      >
        {SORTS.filter((choice) => sorts.includes(choice.id)).map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.label}
          </option>
        ))}
      </select>
    </label>
  );
}
