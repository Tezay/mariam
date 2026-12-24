import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useSiteRef } from '@/contexts/SiteContext';
import { getApiErrorMessage } from '@/lib/api/errors';
import { sitesApi, type CalendarSettings, type Site } from '@/lib/api/sites';
import { linkProblem } from '@/lib/site-profile';
import { notify } from '@/lib/toast';
import {
  changesOf,
  FIELD_RULES,
  formOf,
  patchOf,
  type CheckedField,
  type SiteForm,
} from './site-form';

type FieldErrors = Partial<Record<CheckedField, string | null>>;

export function useSettingsState() {
  const site = useSiteRef();
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  const [own, setOwn] = useState<Site | null>(null);
  const [form, setForm] = useState<SiteForm | null>(null);
  const [savedCalendar, setSavedCalendar] = useState<CalendarSettings | null>(null);
  const [calendar, setCalendar] = useState<CalendarSettings | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showLinkProblems, setShowLinkProblems] = useState(false);
  const [addressSearchDown, setAddressSearchDown] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [ownSite, ownCalendar] = await Promise.all([
        sitesApi.getOwn(site),
        sitesApi.getCalendarSettings(site),
      ]);
      setOwn(ownSite);
      setForm(formOf(ownSite));
      setSavedCalendar(ownCalendar);
      setCalendar(ownCalendar);
    } catch (error) {
      setLoadError(error);
    }
  }, [site]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = useMemo(() => (form && own ? patchOf(form, formOf(own)) : {}), [form, own]);
  const calendarPatch = useMemo(
    () => (calendar && savedCalendar ? changesOf(calendar, savedCalendar) : {}),
    [calendar, savedCalendar]
  );
  const siteChanged = Object.keys(patch).length > 0;
  const calendarChanged = Object.keys(calendarPatch).length > 0;

  const linkProblems = useMemo(() => (form ? form.links.map(linkProblem) : []), [form]);
  const addressUnlocated =
    !!form?.addressLabel &&
    form.addressLat === null &&
    ('address_label' in patch || 'address_lat' in patch);

  const update = useCallback((changes: Partial<SiteForm>) => {
    setForm((previous) => previous && { ...previous, ...changes });
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(changes)) delete next[key as CheckedField];
      return next;
    });
  }, []);

  const updateCalendar = useCallback((changes: Partial<CalendarSettings>) => {
    setCalendar((previous) => previous && { ...previous, ...changes });
  }, []);

  /** For what is stored at once, outside the save bar. */
  const updateOwn = useCallback((change: (previous: Site) => Partial<Site>) => {
    setOwn((previous) => previous && { ...previous, ...change(previous) });
  }, []);

  const checkField = (field: CheckedField) => {
    if (form) setErrors((previous) => ({ ...previous, [field]: FIELD_RULES[field](form[field]) }));
  };

  const refusal = (): string | null => {
    if (!form) return null;
    const checked: FieldErrors = {
      name: FIELD_RULES.name(form.name),
      email: FIELD_RULES.email(form.email),
      phone: FIELD_RULES.phone(form.phone),
    };
    setErrors(checked);
    if (Object.values(checked).some(Boolean) || (addressUnlocated && !addressSearchDown)) {
      return "Corrigez les champs signalés dans « Informations et accès » avant d'enregistrer.";
    }
    if (linkProblems.some(Boolean)) {
      setShowLinkProblems(true);
      return "Corrigez les liens signalés dans « Page étudiante » avant d'enregistrer.";
    }
    return null;
  };

  const save = async () => {
    if (!form) return;
    const problem = refusal();
    if (problem) {
      notify.error(problem);
      return;
    }
    setIsSaving(true);
    try {
      if (siteChanged) {
        const saved = await sitesApi.update(site, patch);
        setOwn(saved);
        // What was typed while the save travelled stays, unsaved.
        setForm((current) => current && { ...formOf(saved), ...changesOf(current, form) });
        setShowLinkProblems(false);
        queryClient.setQueryData(['site', site.org, site.site], saved);
        // The account carries the names of its sites.
        if (patch.name) refreshUser().catch(() => {});
      }
      if (calendar && calendarChanged) {
        const saved = await sitesApi.updateCalendarSettings(site, calendarPatch);
        setSavedCalendar(saved);
        setCalendar((current) => current && { ...saved, ...changesOf(current, calendar) });
      }
      notify.success('Réglages enregistrés');
    } catch (error) {
      notify.error(getApiErrorMessage(error, "L'enregistrement a échoué. Réessayez."));
    } finally {
      setIsSaving(false);
    }
  };

  return {
    loadError,
    reload: load,
    isSaving,
    hasChanges: siteChanged || calendarChanged,
    save,
    own,
    updateOwn,
    form,
    update,
    errors,
    checkField,
    addressUnlocated,
    addressSearchDown,
    setAddressSearchDown,
    linkProblems,
    showLinkProblems,
    calendar,
    updateCalendar,
  };
}

type State = ReturnType<typeof useSettingsState>;

/** The state once loaded, as the sections read it. */
export type SettingsState = State & { own: Site; form: SiteForm; calendar: CalendarSettings };

export type SettingsContext = State;

export function isLoaded(state: State): state is SettingsState {
  return state.own !== null && state.form !== null && state.calendar !== null;
}
