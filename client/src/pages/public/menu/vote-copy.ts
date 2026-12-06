import type { RatingValue } from '@/features/rating/scale';

const QUESTIONS = [
  'Ce menu vous a plu ?',
  'Alors, ce repas ?',
  'Votre verdict sur le menu du jour ?',
  'Comment était votre repas ?',
  'Le menu du jour était à la hauteur ?',
  'Qu’avez-vous pensé du menu ?',
  'Un avis sur ce repas ?',
  'Comment avez-vous trouvé ce repas ?',
  'Le menu vous a convaincu ?',
  'On a visé juste aujourd’hui ?',
  'À refaire, ce menu ?',
  'Satisfait du menu du jour ?',
];

const INVITATIONS = [
  'Anonyme, et un seul geste suffit.',
  'L’équipe de cuisine lit chaque avis.',
  'Votre avis aide à composer les prochains menus.',
  'Anonyme. Vos avis désignent les plats préférés du restaurant.',
  'Un geste, et c’est anonyme.',
  'Deux secondes, et la cuisine sait ce qui a plu.',
  'Les avis sont lus par l’équipe, sans nom ni compte.',
  'C’est ce qui aide l’équipe à ajuster ses recettes.',
  'Bon ou moins bon, chaque avis compte.',
];

const DISH_QUESTIONS = [
  'Qu’avez-vous choisi ?',
  'Et dans votre assiette ?',
  'Quel plat avez-vous pris ?',
  'Vous avez pris quoi ?',
  'Quel plat avez-vous goûté ?',
  'Vous avez choisi lequel ?',
  'Qu’y avait-il sur votre plateau ?',
];

const DISH_INVITATIONS = [
  'Votre choix compte pour les plats préférés du restaurant.',
  'Pour savoir quel plat vous a plu.',
  'Un plat désigné, c’est un avis bien plus utile à la cuisine.',
  'La cuisine saura à quel plat attribuer votre note.',
  'Facultatif, mais c’est ce qui aide le plus.',
  'Pour savoir quels plats refaire.',
];

const THANKS: Record<RatingValue, string[]> = {
  3: [
    'Ravi que ça vous ait plu.',
    'Une belle note, merci.',
    'Merci, la cuisine va être contente.',
    'Bonne nouvelle pour la cuisine.',
    'Content que ce soit réussi.',
    'Merci, ce sera transmis à l’équipe.',
  ],
  2: [
    'Merci pour votre avis.',
    'C’est noté, merci.',
    'Merci, à bientôt.',
    'Bien reçu, merci.',
    'Merci pour ce retour.',
  ],
  1: [
    'Merci, l’équipe en tiendra compte.',
    'Dommage. Merci de nous l’avoir dit.',
    'Merci, votre avis aide à faire mieux.',
    'Merci pour votre franchise.',
    'Pas une réussite, c’est noté.',
    'Merci, ce retour sera utile.',
  ],
};

const MILESTONE_LINES: Record<number, string> = {
  5: 'Une semaine de service complète.',
  10: 'Dix repas notés, bravo.',
  20: 'Vingt repas : un vrai habitué.',
  50: 'Cinquante repas notés. Chapeau.',
};

const CONTINUING = [
  'Votre série continue.',
  'Belle régularité.',
  'Vous ne lâchez rien.',
  'La série tient bon.',
  'La série s’allonge.',
  'Un de plus au compteur.',
  'Fidèle au poste.',
];

/** The same line all day, another one the next: consecutive days never repeat. */
function pick<T>(items: T[], day: string): T {
  const number = Math.round(Date.parse(`${day}T12:00:00Z`) / 86_400_000);
  return items[number % items.length];
}

export const voteCopy = {
  question: (day: string) => pick(QUESTIONS, day),
  invitation: (day: string) => pick(INVITATIONS, day),
  dishQuestion: (day: string) => pick(DISH_QUESTIONS, day),
  dishInvitation: (day: string) => pick(DISH_INVITATIONS, day),
  thanks: (rating: RatingValue, day: string) => pick(THANKS[rating], day),
  streak: (count: number, day: string) => MILESTONE_LINES[count] ?? pick(CONTINUING, day),
};
