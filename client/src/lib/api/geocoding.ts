// BAN: the Base Adresse Nationale, queried through the IGN Géoplateforme. The
// browser calls it directly, so the content security policy names it too.
export const GEOCODING_ORIGIN = 'https://data.geopf.fr';

export interface BanSuggestion {
  label: string;
  lat: number;
  lon: number;
  city: string | null;
  postcode: string | null;
}

export const banApi = {
  /** Rejects when the service does not answer. */
  search: async (q: string): Promise<BanSuggestion[]> => {
    if (!q || q.length < 3) return [];
    const url = new URL('/geocodage/completion', GEOCODING_ORIGIN);
    url.searchParams.set('text', q);
    url.searchParams.set('maximumResponses', '6');
    url.searchParams.set('type', 'StreetAddress,PositionOfInterest');
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`Geocoding answered ${res.status}`);
    const json = await res.json();
    return (json.results ?? []).map(
      (r: { fulltext: string; x: number; y: number; city?: string; zipcode?: string }) => ({
        label: r.fulltext,
        lat: r.y,
        lon: r.x,
        city: r.city || null,
        postcode: r.zipcode || null,
      })
    );
  },
};
