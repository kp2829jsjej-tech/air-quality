import React, { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { Crosshair, Layers } from 'lucide-react';
import {
  formatCoordinates,
  getGoogleMapsApiKey,
  getUaqiTone,
} from '../services/airQualityApi';
import type {
  HeatmapLayerType,
  MonitoringLocation,
  SavedTestEntry,
} from '../types/airQuality';

const USAGE_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const HEATMAP_OPTIONS: { id: HeatmapLayerType; label: string; scaleNote: string }[] = [
  { id: 'OFF', label: 'Off', scaleNote: '' },
  { id: 'UAQI_RED_GREEN', label: 'Universal AQI', scaleNote: 'Poor (Red) to Clean (Green)' },
  { id: 'US_AQI', label: 'US AQI', scaleNote: 'Good (Green) to Hazardous (Maroon)' },
  { id: 'PM25_INDIGO_PERSIAN', label: 'PM2.5', scaleNote: 'Low (Light) to High PM2.5 (Deep Violet)' },
];

interface MapControllerProps {
  location: MonitoringLocation;
  heatmapLayer: HeatmapLayerType;
  apiKey: string;
}

const MapController: React.FC<MapControllerProps> = ({
  location,
  heatmapLayer,
  apiKey,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: location.lat, lng: location.lng });
    const currentZoom = map.getZoom();
    if (currentZoom !== undefined && currentZoom < 11) {
      map.setZoom(12);
    }
  }, [map, location.lat, location.lng]);

  useEffect(() => {
    if (!map) return;

    map.overlayMapTypes.clear();

    if (heatmapLayer === 'OFF' || !apiKey) {
      return;
    }

    const airQualityMapType = new google.maps.ImageMapType({
      getTileUrl: (coord, zoom) => {
        if (zoom < 0 || zoom > 16) return null;
        const numTiles = 1 << zoom;
        if (coord.y < 0 || coord.y >= numTiles) return null;
        const x = ((coord.x % numTiles) + numTiles) % numTiles;
        return `https://airquality.googleapis.com/v1/mapTypes/${heatmapLayer}/heatmapTiles/${zoom}/${x}/${coord.y}?key=${encodeURIComponent(apiKey)}`;
      },
      tileSize: new google.maps.Size(256, 256),
      maxZoom: 16,
      minZoom: 0,
      name: 'Air Quality Heatmap',
      opacity: 0.62,
    });

    map.overlayMapTypes.insertAt(0, airQualityMapType);

    return () => {
      map.overlayMapTypes.clear();
    };
  }, [map, heatmapLayer, apiKey]);

  return null;
};

interface SavedSiteMarkerProps {
  entry: SavedTestEntry;
  isSelected: boolean;
  onOpenInfo: (id: string | null) => void;
  onInspect: (entry: SavedTestEntry) => void;
}

const SavedSiteMarker: React.FC<SavedSiteMarkerProps> = ({
  entry,
  isSelected,
  onOpenInfo,
  onInspect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const tone = getUaqiTone(entry.uaqi);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: entry.lat, lng: entry.lng }}
        onClick={() => onOpenInfo(isSelected ? null : entry.id)}
        title={`${entry.label} — UAQI ${entry.uaqi ?? 'N/A'}`}
      >
        <div
          className="flex items-center gap-1 rounded-md border border-white bg-slate-900 px-2 py-1 text-white shadow-md transition-transform hover:scale-105"
          style={{ borderBottomWidth: '3px', borderBottomColor: tone.accentHex }}
        >
          <span className="font-mono text-xs font-semibold tabular-nums">
            {entry.uaqi ?? '—'}
          </span>
          <span className="max-w-[96px] truncate text-[11px] text-slate-200">
            {entry.label}
          </span>
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={240}
          onCloseClick={() => onOpenInfo(null)}
        >
          <div className="p-1 text-slate-900">
            <div className="text-sm font-semibold text-slate-900">
              {entry.label}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              {formatCoordinates(entry.lat, entry.lng)}
            </div>
            <div className="mt-2 flex items-baseline gap-2 border-t border-slate-100 pt-2">
              <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {entry.uaqi ?? '—'}
              </span>
              <span className="text-xs text-slate-600">
                {entry.uaqiCategory || tone.label}
              </span>
            </div>
            {entry.dominantPollutant && (
              <div className="mt-1 text-xs text-slate-500">
                Dominant pollutant: {entry.dominantPollutant.toUpperCase()}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                onInspect(entry);
                onOpenInfo(null);
              }}
              className="mt-2.5 w-full rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
            >
              Run live re-test here
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface AirQualityMapProps {
  location: MonitoringLocation;
  activeUaqi?: number;
  activeCategory?: string;
  isLoading: boolean;
  savedSites: SavedTestEntry[];
  heatmapLayer: HeatmapLayerType;
  onChangeHeatmapLayer: (layer: HeatmapLayerType) => void;
  onMapClickLocation: (loc: MonitoringLocation) => void;
  onSelectSavedSite: (entry: SavedTestEntry) => void;
}

export const AirQualityMap: React.FC<AirQualityMapProps> = ({
  location,
  activeUaqi,
  activeCategory,
  isLoading,
  savedSites,
  heatmapLayer,
  onChangeHeatmapLayer,
  onMapClickLocation,
  onSelectSavedSite,
}) => {
  const [openSavedId, setOpenSavedId] = useState<string | null>(null);
  const apiKey = getGoogleMapsApiKey();
  const activeTone = getUaqiTone(activeUaqi);
  const activeHeatmapMeta = HEATMAP_OPTIONS.find((opt) => opt.id === heatmapLayer);

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      const latLng = event.detail?.latLng;
      if (!latLng) return;
      setOpenSavedId(null);
      onMapClickLocation({
        lat: latLng.lat,
        lng: latLng.lng,
        label: formatCoordinates(latLng.lat, latLng.lng),
        subtitle: 'Custom urban test point',
        source: 'map-click',
      });
    },
    [onMapClickLocation]
  );

  return (
    <div className="relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Map Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Layers className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="font-medium text-slate-800 whitespace-nowrap">
            Heatmap layer
          </span>
          <div
            className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
            role="group"
            aria-label="Air quality heatmap overlay"
          >
            {HEATMAP_OPTIONS.map((option) => {
              const isActive = heatmapLayer === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChangeHeatmapLayer(option.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Crosshair className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span>Click anywhere on the map to test local air quality</span>
        </div>
      </div>

      {/* Explicit-height Map Canvas (CF2 compliant) */}
      <div className="relative h-[440px] w-full lg:h-[640px]">
        {!apiKey ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-slate-50 p-6 text-center">
            <p className="text-sm font-medium text-slate-800">
              Google Maps API key is missing
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Configure VITE_GOOGLE_MAPS_API_KEY in your environment to render live urban air quality maps and heatmap tiles.
            </p>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: location.lat, lng: location.lng }}
            defaultZoom={12}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={true}
            zoomControl={true}
            clickableIcons={false}
            onClick={handleMapClick}
            internalUsageAttributionIds={USAGE_ATTRIBUTION_IDS}
            style={{ width: '100%', height: '100%' }}
          >
            <MapController
              location={location}
              heatmapLayer={heatmapLayer}
              apiKey={apiKey}
            />

            {/* Active Test Probe Marker */}
            <AdvancedMarker
              position={{ lat: location.lat, lng: location.lng }}
              zIndex={50}
              title={`Active test point: ${location.label}`}
            >
              <div className="flex flex-col items-center">
                <div
                  className="flex items-center gap-2 rounded-lg border-2 border-white bg-white px-2.5 py-1.5 shadow-lg"
                  style={{
                    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.22)',
                  }}
                >
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-md font-mono text-sm font-semibold text-white tabular-nums"
                    style={{ backgroundColor: activeTone.accentHex }}
                  >
                    {isLoading ? '…' : activeUaqi ?? '—'}
                  </div>
                  <div className="pr-1 text-left">
                    <div className="max-w-[140px] truncate text-xs font-semibold text-slate-900">
                      {location.label}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isLoading ? 'Sampling…' : activeCategory || activeTone.label}
                    </div>
                  </div>
                </div>
                <div
                  className="h-2.5 w-2.5 -mt-1.5 rotate-45 border-b border-r border-slate-200 bg-white"
                  aria-hidden="true"
                />
              </div>
            </AdvancedMarker>

            {/* Saved Local Test Log Pins */}
            {savedSites
              .filter(
                (site) =>
                  Math.abs(site.lat - location.lat) > 0.0005 ||
                  Math.abs(site.lng - location.lng) > 0.0005
              )
              .map((entry) => (
                <SavedSiteMarker
                  key={entry.id}
                  entry={entry}
                  isSelected={openSavedId === entry.id}
                  onOpenInfo={setOpenSavedId}
                  onInspect={onSelectSavedSite}
                />
              ))}
          </GoogleMap>
        )}

        {/* Active Heatmap Scale Legend */}
        {heatmapLayer !== 'OFF' && activeHeatmapMeta && (
          <div className="pointer-events-none absolute bottom-4 left-4 z-10 rounded-lg border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-sm backdrop-blur-xs">
            <div className="text-xs font-semibold text-slate-900">
              {activeHeatmapMeta.label} Overlay
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              {heatmapLayer === 'PM25_INDIGO_PERSIAN' ? (
                <div
                  className="h-2 w-36 rounded-xs"
                  style={{
                    background:
                      'linear-gradient(90deg, #E0E7FF 0%, #818CF8 35%, #6366F1 65%, #4C1D95 100%)',
                  }}
                />
              ) : heatmapLayer === 'US_AQI' ? (
                <div
                  className="h-2 w-36 rounded-xs"
                  style={{
                    background:
                      'linear-gradient(90deg, #16A34A 0%, #EAB308 30%, #F97316 55%, #DC2626 78%, #7E22CE 100%)',
                  }}
                />
              ) : (
                <div
                  className="h-2 w-36 rounded-xs"
                  style={{
                    background:
                      'linear-gradient(90deg, #B91C1C 0%, #EA580C 28%, #EAB308 55%, #16A34A 100%)',
                  }}
                />
              )}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {activeHeatmapMeta.scaleNote}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
