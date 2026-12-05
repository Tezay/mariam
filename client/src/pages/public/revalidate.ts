import type { ShouldRevalidateFunctionArgs } from 'react-router';

/** Loaders that read only the path: the query (a day, a search) changes nothing they return. */
export function revalidateOnNewPath({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs): boolean {
  return currentUrl.pathname === nextUrl.pathname ? false : defaultShouldRevalidate;
}
