import { useEffect, useMemo, useRef, useState } from 'react';
import type { DivIcon, LayerGroup, Map as LeafletMap } from 'leaflet';
import type Supercluster from 'supercluster';
import type { SiteResult } from '@/lib/api/sites';
import type { MapTiles } from '@/lib/runtime-config';
import { cn } from '@/lib/utils';
import { siteKey } from './result-view';

const pin = (size: number, colour: string) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" stroke="#fff" stroke-width="1.5" class="${colour}" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="#fff"/></svg>`;

interface Place {
  key: string;
  name: string;
}

interface Leaflet {
  map: LeafletMap;
  pins: LayerGroup;
  index: Supercluster<Place, Record<never, never>>;
  icons: { idle: DivIcon; active: DivIcon };
}

interface SitesMapProps {
  sites: SiteResult[];
  tiles: MapTiles;
  selected: string | null;
  onSelect: (key: string) => void;
  className?: string;
}

export function SitesMap({ sites, tiles, selected, onSelect, className }: SitesMapProps) {
  const element = useRef<HTMLDivElement>(null);
  const leaflet = useRef<Leaflet | null>(null);
  const fit = useRef<() => void>(() => {});
  const draw = useRef<() => void>(() => {});
  const [L, setL] = useState<typeof import('leaflet') | null>(null);
  const placed = useMemo(
    () =>
      sites.flatMap((site) =>
        site.address_lat != null && site.address_lon != null
          ? [{ key: siteKey(site), name: site.name, lat: site.address_lat, lon: site.address_lon }]
          : []
      ),
    [sites]
  );

  useEffect(() => {
    const container = element.current;
    if (!container) return;
    let gone = false;
    void (async () => {
      const [{ default: lib }, { default: Supercluster }] = await Promise.all([
        import('leaflet'),
        import('supercluster'),
        import('leaflet/dist/leaflet.css'),
      ]);
      if (gone) return;
      const map = lib.map(container, {
        center: [46.6, 2.4],
        zoom: 5,
        scrollWheelZoom: false,
        attributionControl: false,
      });
      lib.control.attribution({ prefix: false }).addTo(map);
      lib.tileLayer(tiles.url, { attribution: tiles.attribution, maxZoom: 19 }).addTo(map);
      const icon = (size: number, colour: string) =>
        lib.divIcon({
          html: pin(size, colour),
          className: '',
          iconSize: [size, size],
          iconAnchor: [size / 2, size],
        });
      leaflet.current = {
        map,
        pins: lib.layerGroup().addTo(map),
        // Leaflet's tiles are 256 pixels wide: the radius then counts screen pixels.
        index: new Supercluster({ radius: 48, extent: 256, maxZoom: 18 }),
        icons: { idle: icon(32, 'text-site-brand-solid'), active: icon(44, 'text-site-soon') },
      };
      map.on('moveend', () => draw.current());
      setL(lib);
    })();
    // The phone's list view hides the map: shown again, it must measure itself and refit.
    let hidden = container.clientWidth === 0;
    const resize = new ResizeObserver(() => {
      const map = leaflet.current?.map;
      if (!map) return;
      map.invalidateSize();
      if (hidden) fit.current();
      hidden = container.clientWidth === 0;
    });
    resize.observe(container);
    return () => {
      gone = true;
      resize.disconnect();
      leaflet.current?.map.remove();
      leaflet.current = null;
      setL(null);
    };
  }, [tiles.url, tiles.attribution]);

  useEffect(() => {
    if (!L || !leaflet.current) return;
    const { map, index } = leaflet.current;
    index.load(
      placed.map(({ key, name, lat, lon }) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: { key, name },
      }))
    );
    const points = placed.map(({ lat, lon }) => L.latLng(lat, lon));
    fit.current = () => {
      if (points.length === 1) map.setView(points[0], 15);
      else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
    };
    fit.current();
    draw.current();
  }, [L, placed]);

  useEffect(() => {
    if (!L || !leaflet.current) return;
    const { map, pins, index, icons } = leaflet.current;
    draw.current = () => {
      pins.clearLayers();
      const view = map.getBounds();
      const bbox = [view.getWest(), view.getSouth(), view.getEast(), view.getNorth()] as const;
      for (const feature of index.getClusters([...bbox], Math.round(map.getZoom()))) {
        const [lon, lat] = feature.geometry.coordinates;
        const { properties } = feature;
        if ('cluster_id' in properties) {
          L.marker([lat, lon], {
            icon: L.divIcon({
              html: `<span class="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-site-brand-solid text-sm font-bold text-white shadow-md">${properties.point_count}</span>`,
              className: '',
              iconSize: [40, 40],
            }),
            title: `${properties.point_count} restaurants`,
          })
            .on('click', () =>
              map.setView([lat, lon], index.getClusterExpansionZoom(properties.cluster_id))
            )
            .addTo(pins);
        } else {
          const active = properties.key === selected;
          L.marker([lat, lon], {
            icon: active ? icons.active : icons.idle,
            title: properties.name,
            alt: properties.name,
            zIndexOffset: active ? 1000 : 0,
          })
            .on('click', () => onSelect(properties.key))
            .addTo(pins);
        }
      }
    };
    draw.current();
  }, [L, selected, onSelect]);

  // `isolate` keeps Leaflet's panes under the page's dialogs.
  return (
    <div
      ref={element}
      role="region"
      aria-label="Carte des restaurants"
      className={cn('relative isolate overflow-hidden bg-site-placeholder', className)}
    />
  );
}
