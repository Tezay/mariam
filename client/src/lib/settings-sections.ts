/** The sections of a site's settings, in the order of their menu. */
export interface SettingsSection {
  path: string;
  label: string;
  group: string;
  /** Set where the section has no header of its own. */
  description?: string;
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    path: 'infos',
    label: 'Informations et accès',
    group: 'Restaurant',
    description: 'Ce que les étudiants lisent pour trouver et contacter le restaurant.',
  },
  {
    path: 'hours',
    label: 'Horaires et capacité',
    group: 'Restaurant',
    description: 'Les jours et horaires de service, la capacité et le rappel du menu de demain.',
  },
  { path: 'student-page', label: 'Page étudiante', group: 'Restaurant' },
  {
    path: 'categories',
    label: 'Catégories',
    group: 'Menus',
    description: "Les rubriques du menu, dans l'ordre où les étudiants les lisent.",
  },
  {
    path: 'labels',
    label: 'Étiquettes et labels',
    group: 'Menus',
    description: 'Les étiquettes alimentaires et les labels que votre équipe utilise.',
  },
  {
    path: 'holidays',
    label: 'Jours fériés et vacances',
    group: 'Menus',
    description: "Ce que le calendrier affiche, et les fermetures qu'il vous propose.",
  },
  {
    path: 'reviews',
    label: 'Avis des étudiants',
    group: 'Menus',
    description: 'Le vote proposé aux étudiants sur le menu du jour.',
  },
  { path: 'team', label: 'Équipe', group: 'Administration' },
  { path: 'subscription', label: 'Abonnement', group: 'Administration' },
  { path: 'activity', label: "Journal d'activité", group: 'Administration' },
];
