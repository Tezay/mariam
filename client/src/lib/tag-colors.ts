interface TagColor {
  icon: string;
  /** The disc behind the icon alone. */
  disc: string;
  chip: string;
}

/** Keyed by the colour names of server/app/data/taxonomy.py. */
const TAG_COLORS: Record<string, TagColor> = {
  green: {
    icon: 'text-green-600',
    disc: 'bg-green-50',
    chip: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30',
  },
  teal: {
    icon: 'text-teal-600',
    disc: 'bg-teal-50',
    chip: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  orange: {
    icon: 'text-orange-500',
    disc: 'bg-orange-50',
    chip: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  },
  blue: {
    icon: 'text-blue-600',
    disc: 'bg-blue-50',
    chip: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  },
  indigo: {
    icon: 'text-indigo-600',
    disc: 'bg-indigo-50',
    chip: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  amber: {
    icon: 'text-amber-500',
    disc: 'bg-amber-50',
    chip: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  cyan: {
    icon: 'text-cyan-600',
    disc: 'bg-cyan-50',
    chip: 'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  },
  red: {
    icon: 'text-red-600',
    disc: 'bg-red-50',
    chip: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  },
  purple: {
    icon: 'text-purple-600',
    disc: 'bg-purple-50',
    chip: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  },
  pink: {
    icon: 'text-pink-600',
    disc: 'bg-pink-50',
    chip: 'bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30',
  },
};

const UNKNOWN: TagColor = {
  icon: 'text-gray-500',
  disc: 'bg-gray-50',
  chip: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-500/15 dark:text-gray-300 dark:border-gray-500/30',
};

export function tagColor(name: string): TagColor {
  return TAG_COLORS[name] ?? UNKNOWN;
}
