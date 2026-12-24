import { api, fileForm, sitePath, UPLOAD, type SiteRef } from './client';
import type { components } from './schema.gen';

type Schemas = components['schemas'];

export type MenuImport = Schemas['MenuImport'];
export type MenuImportInput = Schemas['MenuImportInput'];
export type MenuImportPreview = Schemas['MenuImportPreview'];
export type MenuImportResult = Schemas['MenuImportResult'];
export type DishImport = Schemas['DishImport'];
export type DishImportInput = Schemas['DishImportInput'];
export type DishImportPreview = Schemas['DishImportPreview'];
export type DishImportResult = Schemas['DishImportResult'];

export const menuImportsApi = {
  create: async (ref: SiteRef, file: File): Promise<MenuImport> =>
    (await api.post(`${sitePath(ref)}/menu-imports`, fileForm(file), UPLOAD)).data,

  preview: async (
    ref: SiteRef,
    importId: string,
    params: MenuImportInput
  ): Promise<MenuImportPreview> =>
    (await api.post(`${sitePath(ref)}/menu-imports/${importId}/preview`, params)).data,

  confirm: async (
    ref: SiteRef,
    importId: string,
    params: MenuImportInput
  ): Promise<MenuImportResult> =>
    (await api.post(`${sitePath(ref)}/menu-imports/${importId}/confirm`, params)).data,
};

export const dishImportsApi = {
  create: async (ref: SiteRef, file: File): Promise<DishImport> =>
    (await api.post(`${sitePath(ref)}/dish-imports`, fileForm(file), UPLOAD)).data,

  preview: async (
    ref: SiteRef,
    importId: string,
    params: DishImportInput
  ): Promise<DishImportPreview> =>
    (await api.post(`${sitePath(ref)}/dish-imports/${importId}/preview`, params)).data,

  confirm: async (
    ref: SiteRef,
    importId: string,
    params: DishImportInput
  ): Promise<DishImportResult> =>
    (await api.post(`${sitePath(ref)}/dish-imports/${importId}/confirm`, params)).data,
};
