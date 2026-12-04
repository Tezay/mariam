/** The sections of a site's settings, in the order of their menu. */
export interface SettingsSection {
  path: string;
  label: string;
  group: string;
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { path: 'infos', label: 'Informations et accès', group: 'Restaurant' },
  { path: 'hours', label: 'Horaires et capacité', group: 'Restaurant' },
  { path: 'student-page', label: 'Page étudiante', group: 'Restaurant' },
  { path: 'categories', label: 'Catégories', group: 'Menus' },
  { path: 'labels', label: 'Étiquettes et labels', group: 'Menus' },
  { path: 'holidays', label: 'Jours fériés et vacances', group: 'Menus' },
  { path: 'reviews', label: 'Avis des étudiants', group: 'Menus' },
  { path: 'team', label: 'Équipe', group: 'Administration' },
  { path: 'subscription', label: 'Abonnement', group: 'Administration' },
  { path: 'activity', label: "Journal d'activité", group: 'Administration' },
];
