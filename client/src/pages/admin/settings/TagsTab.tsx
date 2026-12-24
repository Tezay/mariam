import { useQuery } from '@tanstack/react-query';
import { publicApi } from '@/lib/api/public';
import { getErrorType } from '@/lib/api/errors';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { InlineError } from '@/components/InlineError';
import { Skeleton } from '@/components/ui/skeleton';
import { TagIcon } from '@/components/TagIcon';
import type { SettingsState } from './useSettingsState';

function toggled(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
}

export function TagsTab({ state }: { state: SettingsState }) {
  const { form, update } = state;
  const {
    data: taxonomy,
    error,
    refetch,
  } = useQuery({ queryKey: ['taxonomy'], queryFn: publicApi.getTaxonomy });

  if (error) return <InlineError type={getErrorType(error)} onRetry={refetch} compact />;
  if (!taxonomy) return <Skeleton className="h-72 rounded-xl" />;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Étiquettes alimentaires</CardTitle>
          <CardDescription>
            Activez les régimes alimentaires que vous souhaitez pouvoir indiquer
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {taxonomy.dietary_tag_categories.map((cat) => (
            <div key={cat.id}>
              <p className="mb-2 text-sm font-medium text-muted-foreground">{cat.name}</p>
              <div className="flex flex-wrap gap-2">
                {cat.tags.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={form.tagIds.includes(tag.id)}
                    onClick={() => update({ tagIds: toggled(form.tagIds, tag.id) })}
                    className={`flex items-center gap-2 rounded-xl border-2 px-4 py-2 transition-all ${
                      form.tagIds.includes(tag.id)
                        ? 'border-green-500 bg-green-500/10 text-green-600 dark:text-green-400'
                        : 'border-border text-muted-foreground hover:border-muted-foreground'
                    }`}
                  >
                    <TagIcon name={tag.icon} className="h-4 w-4" />
                    <span>{tag.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Certifications et labels</CardTitle>
          <CardDescription>
            Activez les certifications officielles que vous souhaitez pouvoir afficher
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {taxonomy.certification_categories.map((cat) => (
            <div key={cat.id}>
              <p className="mb-3 text-sm font-medium text-muted-foreground">{cat.name}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {cat.certifications.map((cert) => {
                  const isActive = form.certificationIds.includes(cert.id);
                  return (
                    <button
                      key={cert.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() =>
                        update({ certificationIds: toggled(form.certificationIds, cert.id) })
                      }
                      className={`flex w-full items-start gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition-all ${
                        isActive
                          ? 'border-blue-500 bg-blue-500/10'
                          : 'border-border hover:border-muted-foreground'
                      }`}
                    >
                      <img
                        src={cert.logo_url}
                        alt=""
                        className="mt-0.5 h-8 w-8 shrink-0 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium leading-tight ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-foreground'}`}
                        >
                          {cert.official_name}
                        </p>
                        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                          {cert.guarantee}
                        </p>
                        <p className="mt-0.5 break-words text-[0.6875rem] text-muted-foreground/70">
                          {cert.issuer}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
