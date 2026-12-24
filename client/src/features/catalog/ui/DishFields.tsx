import type { CertificationItem, DietaryTag } from '@/lib/api/taxonomy';
import type { MenuCategory } from '@/lib/api/categories';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { leafCategories } from '../categories';
import type { DishDraft } from '../dish-draft';
import { CertificationPicker, TagPicker } from './LabelPicker';

export function DishFields({
  draft,
  onChange,
  categories,
  allTags,
  allCerts,
}: {
  draft: DishDraft;
  onChange: (next: DishDraft) => void;
  categories: MenuCategory[];
  allTags: DietaryTag[];
  allCerts: CertificationItem[];
}) {
  return (
    <div className="space-y-5">
      <div>
        <Label htmlFor="dish-name" className="mb-1.5 block text-xs text-muted-foreground">
          Nom
        </Label>
        <Input
          id="dish-name"
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          className="h-10"
        />
      </div>

      <div>
        <Label htmlFor="dish-category" className="mb-1.5 block text-xs text-muted-foreground">
          Catégorie
        </Label>
        <select
          id="dish-category"
          value={draft.categoryId ?? ''}
          onChange={(event) =>
            onChange({
              ...draft,
              categoryId: event.target.value ? Number(event.target.value) : null,
            })
          }
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground md:text-sm"
        >
          <option value="">Aucune catégorie</option>
          {leafCategories(categories).map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </div>

      {allTags.length > 0 && (
        <div>
          <Label className="mb-2 block text-xs text-muted-foreground">Labels alimentaires</Label>
          <TagPicker
            items={allTags}
            selected={draft.tagIds}
            onChange={(tagIds) => onChange({ ...draft, tagIds })}
          />
        </div>
      )}

      {allCerts.length > 0 && (
        <div>
          <Label className="mb-2 block text-xs text-muted-foreground">Certifications</Label>
          <CertificationPicker
            items={allCerts}
            selected={draft.certIds}
            onChange={(certIds) => onChange({ ...draft, certIds })}
          />
        </div>
      )}
    </div>
  );
}
