import { useState } from 'react';
import { useSiteRef } from '@/contexts/SiteContext';
import { getApiErrorMessage } from '@/lib/api/errors';
import { sitesApi } from '@/lib/api/sites';
import { imageFileProblem } from '@/lib/image-files';
import { notify } from '@/lib/toast';
import type { SettingsState } from '../settings/useSettingsState';

type Media = 'logo' | 'cover';

const URL_FIELD = { logo: 'logo_url', cover: 'cover_url' } as const;

export function useSiteImages({ own, updateOwn }: Pick<SettingsState, 'own' | 'updateOwn'>) {
  const site = useSiteRef();
  const [busyMedia, setBusyMedia] = useState<Media | null>(null);

  const putMedia = async (media: Media, file: File) => {
    const problem = imageFileProblem(file);
    if (problem) {
      notify.error(problem);
      return;
    }
    setBusyMedia(media);
    try {
      const stored = await sitesApi.putMedia(site, media, file);
      updateOwn(() => ({ [URL_FIELD[media]]: stored[URL_FIELD[media]] }));
      notify.success(media === 'logo' ? 'Logo enregistré' : 'Photo de couverture enregistrée');
    } catch (error) {
      notify.error(getApiErrorMessage(error, "L'image n'a pas pu être envoyée."));
    } finally {
      setBusyMedia(null);
    }
  };

  const deleteMedia = async (media: Media) => {
    setBusyMedia(media);
    try {
      await sitesApi.deleteMedia(site, media);
      updateOwn(() => ({ [URL_FIELD[media]]: null }));
    } catch (error) {
      notify.error(getApiErrorMessage(error, "L'image n'a pas pu être retirée."));
    } finally {
      setBusyMedia(null);
    }
  };

  /** Rejects with the API's error, for the dialog to show it. */
  const addPhoto = async (file: File, alt: string) => {
    const photo = await sitesApi.addPhoto(site, file, alt);
    updateOwn(({ photos }) => ({ photos: [...photos, photo] }));
  };

  const updatePhoto = async (id: number, alt: string) => {
    const photo = await sitesApi.updatePhoto(site, id, alt);
    updateOwn(({ photos }) => ({
      photos: photos.map((other) => (other.id === id ? photo : other)),
    }));
  };

  const deletePhoto = async (id: number) => {
    try {
      await sitesApi.deletePhoto(site, id);
      updateOwn(({ photos }) => ({ photos: photos.filter((photo) => photo.id !== id) }));
    } catch (error) {
      notify.error(getApiErrorMessage(error, "La photo n'a pas pu être retirée."));
    }
  };

  const movePhoto = async (index: number, step: -1 | 1) => {
    const ids = own.photos.map((photo) => photo.id as number);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    try {
      const photos = await sitesApi.orderPhotos(site, ids);
      updateOwn(() => ({ photos }));
    } catch (error) {
      notify.error(getApiErrorMessage(error, "L'ordre n'a pas pu être enregistré."));
    }
  };

  return { busyMedia, putMedia, deleteMedia, addPhoto, updatePhoto, deletePhoto, movePhoto };
}

export type SiteImages = ReturnType<typeof useSiteImages>;
