import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  Check,
  ChevronDown,
  Layers,
  Map as MapIcon,
  Mountain,
  Satellite,
} from 'lucide-react';

const STORAGE_KEY = 'miniload_map_style';

export const LEAFLET_MAP_STYLES = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Streets & roads',
    icon: MapIcon,
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  {
    id: 'satellite',
    label: 'Satellite',
    description: 'Aerial imagery',
    icon: Satellite,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
    labelsOverlayUrl:
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  },
  {
    id: 'terrain',
    label: 'Terrain',
    description: 'Topographic view',
    icon: Mountain,
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution:
      'Map data: &copy; OpenStreetMap contributors, SRTM | Style: &copy; OpenTopoMap (CC-BY-SA)',
    maxZoom: 17,
  },
];

const readStoredStyle = (fallback = 'standard') => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LEAFLET_MAP_STYLES.some((s) => s.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return fallback;
};

export default function LeafletMapStyleControl({
  position = 'topright',
  defaultStyle = 'standard',
}) {
  const map = useMap();
  const [styleId, setStyleId] = useState(() => readStoredStyle(defaultStyle));
  const [open, setOpen] = useState(false);

  // Pre-create a stable DOM container for the Leaflet L.Control portal
  const [controlContainer] = useState(() => {
    const el = L.DomUtil.create('div', 'leaflet-control leaflet-map-style-control');
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    return el;
  });

  // Register and clean up the native Leaflet L.Control on the map instance
  useEffect(() => {
    const CustomStyleControl = L.Control.extend({
      options: { position },
      onAdd() {
        return controlContainer;
      },
    });

    const controlInstance = new CustomStyleControl();
    map.addControl(controlInstance);

    const handleMapClick = () => setOpen(false);
    map.on('click', handleMapClick);

    return () => {
      map.off('click', handleMapClick);
      map.removeControl(controlInstance);
    };
  }, [map, position, controlContainer]);

  // Prevent dark-mode CSS tile inversion on Satellite and Terrain imagery
  useEffect(() => {
    const container = map.getContainer();
    if (!container) return undefined;

    container.classList.toggle('leaflet-map-no-invert', styleId !== 'standard');
    return () => {
      container.classList.remove('leaflet-map-no-invert');
    };
  }, [map, styleId]);

  // Close menu on Escape key
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const activeStyle =
    LEAFLET_MAP_STYLES.find((style) => style.id === styleId) ||
    LEAFLET_MAP_STYLES[0];

  const handleSelectStyle = (nextId) => {
    setStyleId(nextId);
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, nextId);
    } catch {
      // Ignore storage write errors
    }
  };

  return (
    <>
      <TileLayer
        key={activeStyle.id}
        url={activeStyle.url}
        attribution={activeStyle.attribution}
        maxZoom={activeStyle.maxZoom}
      />

      {activeStyle.labelsOverlayUrl && (
        <TileLayer
          key={`${activeStyle.id}-labels`}
          url={activeStyle.labelsOverlayUrl}
          maxZoom={activeStyle.maxZoom}
          opacity={0.85}
        />
      )}

      {createPortal(
        <div className="relative font-body select-none">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label={`Change map style, currently ${activeStyle.label}`}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#14161D]/95 text-[#15140F] dark:text-[#F5F4F0] border border-black/15 dark:border-white/20 shadow-md backdrop-blur-sm flex items-center gap-2 text-xs font-display font-bold hover:bg-white dark:hover:bg-[#1E212B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow transition-colors cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">{activeStyle.label}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>

          {open && (
            <div
              role="menu"
              aria-label="Map styles"
              className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white/98 dark:bg-[#14161D]/98 border border-black/15 dark:border-white/20 shadow-xl p-1.5 space-y-1 backdrop-blur-md"
            >
              {LEAFLET_MAP_STYLES.map((style) => {
                const Icon = style.icon;
                const isSelected = style.id === activeStyle.id;

                return (
                  <button
                    key={style.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectStyle(style.id)}
                    className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow ${
                      isSelected
                        ? 'bg-brand-yellow text-[#15140F]'
                        : 'text-[#15140F] dark:text-[#F5F4F0] hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-xs font-display font-bold leading-tight">
                          {style.label}
                        </span>
                        <span
                          className={`block text-[10px] leading-tight mt-0.5 ${
                            isSelected
                              ? 'text-[#15140F]/75'
                              : 'text-[#6B6459] dark:text-[#ACA9A1]'
                          }`}
                        >
                          {style.description}
                        </span>
                      </span>
                    </span>

                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>,
        controlContainer
      )}
    </>
  );
}
