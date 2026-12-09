import type { CSSProperties } from 'react';
import {
  Contrast,
  Eye,
  MonitorSmartphone,
  Moon,
  RotateCcw,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useDisplayPrefs, type DisplayPrefs } from '@/lib/display-prefs';
import { cn } from '@/lib/utils';

type Key = keyof DisplayPrefs;

interface Option {
  value: string;
  label: string;
  icon?: LucideIcon;
  /** A word drawn the way the option sets the text, to see it before reading the label. */
  sample?: CSSProperties;
  font?: string;
}

interface Setting {
  key: Key;
  label: string;
  help?: string;
  options: Option[];
}

const SETTINGS: Setting[] = [
  {
    key: 'theme',
    label: 'Thème',
    help: 'Système suit le réglage de votre appareil.',
    options: [
      { value: 'system', label: 'Système', icon: MonitorSmartphone },
      { value: 'light', label: 'Clair', icon: Sun },
      { value: 'dark', label: 'Sombre', icon: Moon },
    ],
  },
  {
    key: 'contrast',
    label: 'Contraste',
    help: 'Renforce les couleurs du texte et des bordures.',
    options: [
      { value: 'standard', label: 'Standard', icon: Eye },
      { value: 'more', label: 'Élevé', icon: Contrast },
    ],
  },
  {
    key: 'textSize',
    label: 'Taille du texte',
    options: [
      { value: 'standard', label: 'Standard', sample: { fontSize: '0.8rem' } },
      { value: 'large', label: 'Grande', sample: { fontSize: '1rem' } },
      { value: 'larger', label: 'Très grande', sample: { fontSize: '1.2rem' } },
    ],
  },
  {
    key: 'spacing',
    label: 'Espacement du texte',
    help: 'Écarte les lettres, les mots et les lignes.',
    options: [
      { value: 'standard', label: 'Standard', sample: { letterSpacing: 'normal' } },
      { value: 'airy', label: 'Aéré', sample: { letterSpacing: '0.2em' } },
    ],
  },
  {
    key: 'font',
    label: 'Police',
    help: 'Atkinson Hyperlegible distingue mieux les caractères ; OpenDyslexic alourdit le bas des lettres.',
    options: [
      { value: 'default', label: 'Par défaut' },
      {
        value: 'atkinson',
        label: 'Atkinson Hyperlegible',
        font: "'Atkinson Hyperlegible Next Variable'",
      },
      { value: 'opendyslexic', label: 'OpenDyslexic', font: "'OpenDyslexic'" },
    ],
  },
];

const DEFAULTS: Required<DisplayPrefs> = {
  theme: 'system',
  contrast: 'standard',
  textSize: 'standard',
  spacing: 'standard',
  font: 'default',
};

const TONES = {
  public: {
    label: 'text-site-text',
    help: 'text-site-subtle',
    option:
      'border-site-line bg-site-surface text-site-text peer-checked:border-site-brand peer-checked:bg-site-brand-soft peer-checked:text-site-brand peer-focus-visible:ring-site-brand',
    reset: 'text-site-subtle hover:text-site-text',
  },
  dashboard: {
    label: 'text-foreground',
    help: 'text-muted-foreground',
    option:
      'border-border bg-card text-foreground peer-checked:border-primary peer-checked:bg-primary/5 peer-checked:text-primary peer-focus-visible:ring-ring',
    reset: 'text-muted-foreground hover:text-foreground',
  },
};

/**
 * The reading settings of this device; `only` keeps those that apply where it is shown,
 * `compact` lays each one on a line, without its help.
 */
export function DisplaySettings({
  only,
  tone,
  compact = false,
}: {
  only?: Key[];
  tone: keyof typeof TONES;
  compact?: boolean;
}) {
  const { prefs, change, reset } = useDisplayPrefs();
  const systemContrast = useMediaQuery('(prefers-contrast: more)');
  const shown = SETTINGS.filter((setting) => !only || only.includes(setting.key));
  const styles = TONES[tone];
  const current = (key: Key) =>
    prefs[key] ?? (key === 'contrast' && systemContrast ? 'more' : DEFAULTS[key]);

  return (
    <div className={compact ? 'space-y-3' : 'space-y-6'}>
      {shown.map((setting) => (
        <div
          key={setting.key}
          role="radiogroup"
          aria-labelledby={`display-${setting.key}-label`}
          className={compact ? 'gap-3 sm:flex sm:items-center' : 'space-y-2'}
        >
          <p
            id={`display-${setting.key}-label`}
            className={cn(
              'text-sm font-semibold',
              compact && 'mb-1.5 sm:mb-0 sm:w-40 sm:shrink-0 sm:font-medium',
              styles.label
            )}
          >
            {setting.label}
          </p>
          {setting.help && !compact && <p className={cn('text-xs', styles.help)}>{setting.help}</p>}
          <div className={cn('flex flex-wrap', compact ? 'gap-1.5' : 'gap-2')}>
            {setting.options.map((option) => (
              <label key={option.value} className="cursor-pointer">
                <input
                  type="radio"
                  name={`display-${setting.key}`}
                  value={option.value}
                  checked={current(setting.key) === option.value}
                  onChange={() => change({ [setting.key]: option.value })}
                  className="peer sr-only"
                />
                <span
                  style={option.font ? { fontFamily: option.font } : undefined}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border font-medium transition-colors peer-focus-visible:ring-2',
                    compact ? 'min-h-9 px-3 text-xs' : 'min-h-11 px-4 text-sm',
                    styles.option
                  )}
                >
                  {option.icon && <option.icon aria-hidden className="h-4 w-4 shrink-0" />}
                  {option.sample && (
                    <span aria-hidden className="font-bold leading-none" style={option.sample}>
                      Abc
                    </span>
                  )}
                  {option.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => reset(shown.map((setting) => setting.key))}
        disabled={shown.every((setting) => prefs[setting.key] === undefined)}
        className={cn(
          'inline-flex items-center gap-2 font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
          compact ? 'text-xs' : 'text-sm',
          styles.reset
        )}
      >
        <RotateCcw aria-hidden className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        Rétablir les réglages par défaut
      </button>
    </div>
  );
}
