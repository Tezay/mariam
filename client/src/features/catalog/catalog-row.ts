import {
  ArrowDownAZ,
  Building2,
  CalendarClock,
  Clock,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  UtensilsCrossed,
} from 'lucide-react';
import type { Reliability } from '@/features/rating/reading';
import type { CertificationItem, DietaryTag } from '@/lib/api/taxonomy';
import type { Dish, DishSort } from '@/lib/api/dishes';
import type { OrgCatalogDish, OrgCatalogSort } from '@/lib/api/org';

export type CatalogScope = 'site' | 'org';

/**
 * One line of either catalogue. A site row is a dish; an org row is every site's
 * dish of that name folded together, hence the two extra counts.
 */
export interface CatalogRow {
  key: string;
  id?: number;
  categoryId?: number | null;
  name: string;
  imageUrl: string | null;
  usageCount: number;
  votes: number;
  /** Share that liked it, drawn towards the site's while it has few votes. */
  adjusted: number | null;
  reliability: Reliability | null;
  lastServed?: string | null;
  siteCount?: number;
  photoCount?: number;
  /** Empty on an org row: a pooled line spans sites that label the dish differently. */
  tags: DietaryTag[];
  certifications: CertificationItem[];
}

export function rowFromDish(dish: Dish): CatalogRow {
  return {
    key: String(dish.id),
    id: dish.id,
    categoryId: dish.category_id,
    name: dish.name,
    imageUrl: dish.image_url,
    usageCount: dish.usage_count,
    votes: dish.votes,
    adjusted: dish.adjusted,
    reliability: dish.reliability,
    lastServed: dish.last_served,
    tags: dish.tags,
    certifications: dish.certifications,
  };
}

export function rowFromPooled(dish: OrgCatalogDish): CatalogRow {
  return {
    key: dish.normalized_name,
    name: dish.display_name,
    imageUrl: dish.image_url,
    usageCount: dish.usage_count,
    votes: dish.votes,
    adjusted: dish.adjusted,
    reliability: dish.reliability,
    siteCount: dish.site_count,
    photoCount: dish.photo_count,
    tags: [],
    certifications: [],
  };
}

/** Each criterion wears the icon its figure wears on the cards and in the table. */
export const SITE_SORTS: { value: DishSort; label: string; icon: typeof Heart }[] = [
  { value: 'usage', label: 'Servis', icon: UtensilsCrossed },
  { value: 'votes', label: 'Avis reçus', icon: MessageSquare },
  { value: 'liked', label: 'Plus aimés', icon: Heart },
  { value: 'last_served', label: 'Dernier passage', icon: CalendarClock },
  { value: 'name', label: 'Nom', icon: ArrowDownAZ },
  { value: 'recent', label: 'Ajout', icon: Clock },
];

export const ORG_SORTS: { value: OrgCatalogSort; label: string; icon: typeof Heart }[] = [
  { value: 'usage', label: 'Servis', icon: UtensilsCrossed },
  { value: 'liked', label: 'Plus aimés', icon: Heart },
  { value: 'sites', label: 'Sites', icon: Building2 },
  { value: 'photos', label: 'Photos', icon: ImageIcon },
  { value: 'name', label: 'Nom', icon: ArrowDownAZ },
];
