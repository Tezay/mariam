import { Heart } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import type { MenuItemData } from '../menu-types';
import type { DietaryTag, CertificationItem } from '@/lib/api/taxonomy';
import { TagIcon } from '@/components/TagIcon';
import { tagColor } from '@/lib/tag-colors';

/** Keyed by the categories of server/app/data/taxonomy.py. */
const TAG_CATEGORY_NAMES: Record<string, string> = {
  regime_composition: 'Régime alimentaire',
  exclusions: 'Allergènes et exclusions',
  preparation: 'Préparation',
  taste_profile: 'Goût',
};

const JURISDICTION_LABELS: Record<string, string> = {
  france: '🇫🇷 France',
  eu: '🇪🇺 Union européenne',
  international: '🌍 International',
};

const SCHEME_LABELS: Record<string, string> = {
  public: 'Label officiel',
  private: 'Label privé',
};

function TagChip({ tag }: { tag: DietaryTag }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tagColor(tag.color).chip}`}
    >
      <TagIcon name={tag.icon} className="h-3 w-3 shrink-0" />
      {tag.label}
    </span>
  );
}

function CertRow({ cert }: { cert: CertificationItem }) {
  return (
    <div className="flex items-start gap-3 py-2">
      {/* The labels' logos are drawn for a light ground. */}
      <img
        src={cert.logo_url}
        alt={cert.name}
        className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain p-0.5"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{cert.name}</p>
        {cert.official_name && cert.official_name !== cert.name && (
          <p className="mt-0.5 text-xs text-site-subtle">{cert.official_name}</p>
        )}
        {cert.guarantee && (
          <p className="mt-1 text-xs leading-snug text-site-subtle">{cert.guarantee}</p>
        )}
        <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-site-subtle">
          {cert.issuer && <span>{cert.issuer}</span>}
          <span>{JURISDICTION_LABELS[cert.jurisdiction]}</span>
          <span>{SCHEME_LABELS[cert.scheme_type]}</span>
        </div>
      </div>
    </div>
  );
}

interface ItemDetailSheetProps {
  item: MenuItemData | null;
  open: boolean;
  onClose: () => void;
}

export function ItemDetailSheet({ item, open, onClose }: ItemDetailSheetProps) {
  const dishName = item?.dish?.name ?? '';
  const dishImage = item?.dish?.image_url ?? null;
  const tags = item?.dish?.tags ?? [];
  const certs = item?.dish?.certifications ?? [];
  const isOutOfStock = item?.is_out_of_stock ?? false;
  const favourite = item?.dish?.crowd_favourite;

  const tagsByCategory: Record<string, DietaryTag[]> = {};
  tags.forEach((tag) => {
    if (!tagsByCategory[tag.category_id]) tagsByCategory[tag.category_id] = [];
    tagsByCategory[tag.category_id].push(tag);
  });

  return (
    <Drawer
      open={open}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DrawerContent className="flex h-[70vh] flex-col bg-site-surface p-0 text-site-text">
        {item && (
          <>
            <DrawerHeader className="shrink-0 px-5 pb-3 pt-2">
              <DrawerTitle className="pr-8 text-left text-xl font-bold leading-snug">
                {dishName}
              </DrawerTitle>
              {isOutOfStock && (
                <p className="mt-1 text-sm text-site-danger">
                  Cet article est actuellement en rupture de service.
                </p>
              )}
            </DrawerHeader>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-8">
              {favourite && (
                <p className="flex items-start gap-2.5 rounded-2xl bg-[#F5A524]/15 px-3.5 py-3 text-sm leading-snug">
                  <Heart
                    aria-hidden
                    className="mt-0.5 h-4 w-4 shrink-0 fill-[#F5A524] text-[#F5A524]"
                  />
                  <span>
                    <span className="font-semibold">Coup de cœur des étudiants.</span>{' '}
                    {Math.round((favourite.liked / favourite.votes) * 100)}&nbsp;% des{' '}
                    {favourite.votes}&nbsp;étudiants qui l&rsquo;ont choisi en votant ont aimé leur
                    repas, ces six derniers mois.
                  </span>
                </p>
              )}
              {dishImage && (
                <div className="overflow-hidden rounded-2xl bg-site-placeholder">
                  <div className="aspect-[4/3] w-full">
                    <img src={dishImage} alt={dishName} className="h-full w-full object-cover" />
                  </div>
                </div>
              )}

              {Object.entries(tagsByCategory).length > 0 && (
                <div className="space-y-3">
                  {Object.entries(tagsByCategory).map(([categoryId, groupTags]) => (
                    <div key={categoryId}>
                      {TAG_CATEGORY_NAMES[categoryId] && (
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-site-subtle">
                          {TAG_CATEGORY_NAMES[categoryId]}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {groupTags.map((tag) => (
                          <TagChip key={tag.id} tag={tag} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {certs.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-site-subtle">
                    Certifications
                  </p>
                  <div className="divide-y divide-site-line">
                    {certs.map((cert) => (
                      <CertRow key={cert.id} cert={cert} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
