/** One save bar for the sections that share the site's settings; the others save as they go. */
import { NavLink, Navigate, Outlet, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { Page } from '@/components/layout/Page';
import { useSitePage, useSiteRef } from '@/contexts/SiteContext';
import { useSiteSubscription } from '@/features/subscription/useSubscription';
import { statusBadge } from '@/features/subscription/subscription-view';
import { UnsavedChanges } from './settings/UnsavedChanges';
import { useSettingsState } from './settings/useSettingsState';
import { SettingsForm } from './settings/SettingsForm';
import { InfosTab } from './settings/InfosTab';
import { HorairesTab } from './settings/HorairesTab';
import { AccessibiliteTab } from './settings/AccessibiliteTab';
import { CapacityCard } from './settings/CapacityCard';
import { CategoriesTab } from './settings/CategoriesTab';
import { TagsTab } from './settings/TagsTab';
import { SatisfactionTab } from './settings/SatisfactionTab';
import { CalendriersTab } from './settings/CalendriersTab';
import { SETTINGS_SECTIONS } from '@/lib/settings-sections';

export function SettingsLayout() {
  const state = useSettingsState();
  const sitePage = useSitePage();
  const { data: subscription } = useSiteSubscription(useSiteRef());
  const hasSubscription = Boolean(subscription && subscription.state !== 'none');

  const sections = SETTINGS_SECTIONS.filter(
    (section) => section.path !== 'subscription' || hasSubscription
  );

  return (
    <div className="flex min-h-full flex-col md:h-full md:flex-row">
      <nav
        aria-label="Rubriques des réglages"
        className="shrink-0 border-b border-border bg-card px-3 py-4 md:w-60 md:overflow-y-auto md:border-b-0 md:border-r"
      >
        <p className="px-2 pb-2 text-lg font-semibold text-foreground">Réglages</p>
        <div className="flex gap-1 overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
          {sections.map((section, index) => (
            <div key={section.path} className="shrink-0">
              {section.group !== sections[index - 1]?.group && (
                <p className="hidden px-2 pb-1.5 pt-5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground/70 md:block">
                  {section.group}
                </p>
              )}
              <NavLink
                to={sitePage(`/settings/${section.path}`)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-foreground transition-colors',
                    isActive ? 'bg-muted font-semibold' : 'hover:bg-muted'
                  )
                }
              >
                {section.label}
                {section.path === 'subscription' && subscription && (
                  <span className="hidden text-xs text-muted-foreground md:inline">
                    {statusBadge(subscription).label}
                  </span>
                )}
              </NavLink>
            </div>
          ))}
        </div>
      </nav>

      <div className="min-w-0 flex-1 md:overflow-y-auto">
        <Outlet context={state} />
        <UnsavedChanges
          className="container-mariam mb-6 max-w-reading"
          hasChanges={state.hasChanges}
          isSaving={state.isSaving}
          onSave={state.save}
          keptUnder={sitePage('/settings')}
        />
      </div>
    </div>
  );
}

export function InfosSection() {
  return (
    <SettingsForm description="Ce que les étudiants lisent pour trouver et contacter le restaurant.">
      {(state) => (
        <>
          <InfosTab state={state} />
          <AccessibiliteTab state={state} />
        </>
      )}
    </SettingsForm>
  );
}

export function HoursSection() {
  return (
    <SettingsForm description="Les jours et horaires de service, la capacité et le rappel du menu de demain.">
      {(state) => (
        <>
          <HorairesTab state={state} />
          <CapacityCard state={state} />
        </>
      )}
    </SettingsForm>
  );
}

export function CategoriesSection() {
  return (
    <Page
      width="reading"
      description="Les rubriques du menu, dans l'ordre où les étudiants les lisent."
    >
      <CategoriesTab />
    </Page>
  );
}

export function LabelsSection() {
  return (
    <SettingsForm description="Les étiquettes alimentaires et les labels que votre équipe utilise.">
      {(state) => <TagsTab state={state} />}
    </SettingsForm>
  );
}

export function HolidaysSection() {
  return (
    <SettingsForm description="Ce que le calendrier affiche, et les fermetures qu'il vous propose.">
      {(state) => <CalendriersTab state={state} />}
    </SettingsForm>
  );
}

export function ReviewsSection() {
  return (
    <SettingsForm description="Le vote proposé aux étudiants sur le menu du jour.">
      {(state) => <SatisfactionTab state={state} />}
    </SettingsForm>
  );
}

/** Keeps links and bookmarks to a page's other address working. */
export function Moved({ to }: { to: string }) {
  const sitePage = useSitePage();
  const { search } = useLocation();
  return <Navigate to={sitePage(to) + search} replace />;
}
