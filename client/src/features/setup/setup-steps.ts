import {
  BellRing,
  BookOpen,
  CalendarCheck,
  Clock,
  Gauge,
  ImageIcon,
  LayoutList,
  Leaf,
  MapPin,
  Monitor,
  Printer,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { ACCOUNT_PATH } from '@/lib/dashboard-routes';
import type { SetupStep } from './useSiteTodo';

export type SetupKey = SetupStep['key'];

/**
 * `page` is a site page, the account, or `tv` for the screen itself; `anchor`
 * names the part of the page to bring into view.
 */
export interface StepInfo {
  group: string;
  label: string;
  description: string;
  action: string;
  icon: LucideIcon;
  page: string;
  anchor?: string;
}

export const SETUP: Record<SetupKey, StepInfo> = {
  service_hours: {
    group: 'Base du menu',
    label: "Horaires d'ouverture",
    description:
      'Les jours et heures de service, affichés aux étudiants et repris par les rappels.',
    action: 'Renseigner',
    icon: Clock,
    page: '/settings/hours',
  },
  categories: {
    group: 'Base du menu',
    label: 'Catégories du menu',
    description: 'Entrées, plats, desserts : la structure que suit chaque menu.',
    action: 'Organiser',
    icon: LayoutList,
    page: '/settings/categories',
  },
  catalogue: {
    group: 'Base du menu',
    label: '10 plats au catalogue',
    description: 'Vos plats habituels, à piocher ensuite pour composer un menu en quelques clics.',
    action: 'Ajouter',
    icon: BookOpen,
    page: '/catalogue',
  },
  first_menu: {
    group: 'Base du menu',
    label: 'Premier menu publié',
    description:
      'Composez le menu d’un jour et publiez-le : il paraît aussitôt sur la page étudiante.',
    action: 'Composer',
    icon: CalendarCheck,
    page: '/calendar',
  },
  contact: {
    group: 'Fiche du restaurant',
    label: 'Adresse et contact',
    description: 'Pour que les étudiants vous trouvent et vous joignent.',
    action: 'Renseigner',
    icon: MapPin,
    page: '/settings/infos',
  },
  capacity: {
    group: 'Fiche du restaurant',
    label: 'Capacité maximale',
    description: 'Le nombre de repas par service, pour signaler en direct quand il est atteint.',
    action: 'Indiquer',
    icon: Gauge,
    page: '/settings/hours',
    anchor: 'capacity',
  },
  presentation: {
    group: 'Fiche du restaurant',
    label: 'Photo et présentation',
    description: 'Une photo de couverture et quelques lignes en tête de votre page.',
    action: 'Ajouter',
    icon: ImageIcon,
    page: '/settings/student-page',
  },
  egalim: {
    group: 'Fiche du restaurant',
    label: 'Chiffres EGalim',
    description: 'Vos parts de produits durables et bio, déclarées par année.',
    action: 'Déclarer',
    icon: Leaf,
    page: '/settings/student-page',
    anchor: 'quality',
  },
  team: {
    group: 'Équipe et outils',
    label: 'Inviter un collègue',
    description: 'Partagez la préparation des menus avec votre équipe.',
    action: 'Inviter',
    icon: UserPlus,
    page: '/settings/team',
  },
  push: {
    group: 'Équipe et outils',
    label: 'Notifications',
    description:
      'Un rappel quand le menu de demain manque, sur votre téléphone ou votre ordinateur.',
    action: 'Activer',
    icon: BellRing,
    page: ACCOUNT_PATH,
    anchor: 'notifications',
  },
  tv: {
    group: 'En salle',
    label: 'Écran TV',
    description: 'Ouvrez l’affichage sur l’écran de la salle : le menu du jour, en grand.',
    action: 'Ouvrir',
    icon: Monitor,
    page: 'tv',
  },
  poster: {
    group: 'En salle',
    label: 'Affiche du vote',
    description: 'Imprimez l’affiche : son QR code mène les étudiants à votre page et à leur vote.',
    action: 'Imprimer',
    icon: Printer,
    page: '/stats?tab=avis',
    anchor: 'poster',
  },
};
