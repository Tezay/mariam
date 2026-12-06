import { useEffect, useMemo, useRef, useState } from 'react';
import type { DivIcon, Map as LeafletMap, Marker, MarkerClusterGroup } from 'leaflet';
import type { SiteResult } from '@/lib/api/sites';
import type { MapTiles } from '@/lib/runtime-config';
import { cn } from '@/lib/utils';
import { siteKey } from './result-view';

const pin = (size: number, colour: string) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" stroke="#fff" stroke-width="1.5" class="${colour}" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="#fff"/></svg>`;

interface Leaflet {
  map: LeafletMap;
  pins: MarkerClusterGroup;
  markers: Map<string, Marker>;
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
      const [{ default: lib }] = await Promise.all([
        import('leaflet'),
        import('leaflet/dist/leaflet.css'),
        import('leaflet.markercluster/dist/MarkerCluster.css'),
      ]);
      // The clustering plugin extends the global `L` and has no other way in.
      window.L = lib;
      await import('leaflet.markercluster');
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
      const pins = lib.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 48,
        iconCreateFunction: (cluster) =>
          lib.divIcon({
            html: `<span class="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-site-brand-solid text-sm font-bold text-white shadow-md">${cluster.getChildCount()}</span>`,
            className: '',
            iconSize: [40, 40],
          }),
      });
      leaflet.current = {
        map,
        pins: pins.addTo(map),
        markers: new Map(),
        icons: { idle: icon(32, 'text-site-brand-solid'), active: icon(44, 'text-site-soon') },
      };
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
    const { map, pins, markers, icons } = leaflet.current;
    pins.clearLayers();
    markers.clear();
    const points = placed.map(({ key, name, lat, lon }) => {
      const point = L.latLng(lat, lon);
      const marker = L.marker(point, { icon: icons.idle, title: name, alt: name })
        .on('click', () => onSelect(key))
        .addTo(pins);
      markers.set(key, marker);
      return point;
    });
    fit.current = () => {
      if (points.length === 1) map.setView(points[0], 15);
      else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
    };
    fit.current();
  }, [L, placed, onSelect]);

  useEffect(() => {
    const current = leaflet.current;
    if (!L || !current || !selected) return;
    const marker = current.markers.get(selected);
    if (!marker) return;
    marker.setIcon(current.icons.active).setZIndexOffset(1000);
    return () => {
      marker.setIcon(current.icons.idle).setZIndexOffset(0);
    };
  }, [L, placed, selected]);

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
