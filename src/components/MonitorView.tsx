import React, { useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  RefreshCw,
} from 'lucide-react';
import {
  extractIndexes,
  formatCoordinates,
  formatPollutantUnits,
  getPollutantAssessment,
  getUaqiTone,
} from '../services/airQualityApi';
import type {
  CurrentConditionsResponse,
  HeatmapLayerType,
  MonitoringLocation,
  NavTab,
  SavedTestEntry,
} from '../types/airQuality';
import { AirQualityMap } from './AirQualityMap';
import { LocationSearch } from './LocationSearch';

interface MonitorViewProps {
  location: MonitoringLocation;
  data: CurrentConditionsResponse | null;
  isLoading: boolean;
  error: string | null;
  savedSites: SavedTestEntry[];
  heatmapLayer: HeatmapLayerType;
  onChangeHeatmapLayer: (layer: HeatmapLayerType) => void;
  onSelectLocation: (loc: MonitoringLocation) => void;
  onRefresh: () => void;
  onSaveSite: (customLabel: string) => void;
  onSelectSavedSite: (entry: SavedTestEntry) => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const MonitorView: React.FC<MonitorViewProps> = ({
  location,
  data,
  isLoading,
  error,
  savedSites,
  heatmapLayer,
  onChangeHeatmapLayer,
  onSelectLocation,
  onRefresh,
  onSaveSite,
  onSelectSavedSite,
  onNavigateTab,
}) => {
  const [isSavingFormOpen, setIsSavingFormOpen] = useState(false);
  const [customSiteName, setCustomSiteName] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const { uaqi, local } = extractIndexes(data?.indexes);
  const uaqiTone = getUaqiTone(uaqi?.aqi);
  const pollutants = data?.pollutants ?? [];

  const dominantPollutantObj = pollutants.find(
    (p) => p.code.toLowerCase() === uaqi?.dominantPollutant?.toLowerCase()
  );

  const formattedTime = data?.dateTime
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(data.dateTime))
    : null;

  const handleOpenSaveForm = () => {
    setCustomSiteName(
      location.source === 'map-click' ? '' : location.label
    );
    setIsSavingFormOpen(true);
    setJustSaved(false);
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customSiteName.trim() || location.label;
    onSaveSite(trimmed);
    setIsSavingFormOpen(false);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 3000);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left Diagnostic Panel */}
      <section
        aria-label="Local air quality test readout"
        className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5 xl:col-span-4"
      >
        {/* Search & Site Identity */}
        <div className="border-b border-slate-200 p-5">
          <LocationSearch onSelectLocation={onSelectLocation} />

          <div className="mt-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">
                {location.label}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  {formatCoordinates(location.lat, location.lng)}
                </span>
                {data?.regionCode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Region {data.regionCode.toUpperCase()}</span>
                  </>
                )}
                {formattedTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Updated {formattedTime}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isLoading}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                title="Refresh live air quality test"
                aria-label="Refresh live air quality test"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={handleOpenSaveForm}
                disabled={!data || isLoading}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                {justSaved ? (
                  <>
                    <BookmarkCheck className="h-4 w-4 text-emerald-700" />
                    <span className="text-emerald-800">Saved</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-4 w-4 text-slate-500" />
                    <span>Log Site</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Inline Save-to-Log Form */}
          {isSavingFormOpen && (
            <form
              onSubmit={handleConfirmSave}
              className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3"
            >
              <label htmlFor="site-log-label" className="sr-only">
                Label for this test location
              </label>
              <input
                id="site-log-label"
                type="text"
                value={customSiteName}
                onChange={(e) => setCustomSiteName(e.target.value)}
                placeholder="Name this spot (e.g. Home Street, Park)"
                className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                className="h-9 rounded-md bg-teal-700 px-3 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-teal-800"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsSavingFormOpen(false)}
                className="h-9 rounded-md px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </form>
          )}
        </div>

        {/* Loading / Error / Primary AQI Readout */}
        {isLoading && !data ? (
          <div className="space-y-5 p-5" aria-busy="true">
            <div className="space-y-2.5">
              <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
              <div className="h-12 w-36 animate-pulse rounded bg-slate-200" />
              <div className="h-2 w-full animate-pulse rounded bg-slate-100" />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[1, 2, 3, 4, 5, 6].map((slot) => (
                <div
                  key={slot}
                  className="h-16 animate-pulse rounded-lg bg-slate-100"
                />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="p-5">
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-4">
              <h2 className="text-sm font-semibold text-rose-900">
                Unable to test air quality at this coordinate
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-rose-800">
                {error}
              </p>
              <button
                type="button"
                onClick={onRefresh}
                className="mt-3 rounded-md bg-rose-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-900"
              >
                Retry test
              </button>
            </div>
          </div>
        ) : data && uaqi ? (
          <>
            {/* Dominant Focal Anchor: Primary AQI Instrument Readout */}
            <div className="border-b border-slate-200 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Universal Air Quality Index (0–100, higher is cleaner)
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-3">
                    <span className="font-mono text-5xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {uaqi.aqiDisplay}
                    </span>
                    <div>
                      <div className={`text-sm font-semibold ${uaqiTone.textClass}`}>
                        {uaqi.category || uaqiTone.label}
                      </div>
                      {uaqi.dominantPollutant && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          Primary driver:{' '}
                          <span className="font-mono font-medium text-slate-800">
                            {dominantPollutantObj?.displayName ||
                              uaqi.dominantPollutant.toUpperCase()}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {local && (
                  <div className="border-l border-slate-200 pl-4 text-right shrink-0">
                    <div className="text-xs text-slate-500 whitespace-nowrap">
                      {local.displayName}
                    </div>
                    <div className="mt-0.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {local.aqiDisplay}
                    </div>
                    <div className="text-[11px] text-slate-500 max-w-[110px] truncate">
                      {local.category}
                    </div>
                  </div>
                )}
              </div>

              {/* Calibrated Scale Bar */}
              <div className="mt-4">
                <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${uaqiTone.barClass}`}
                    style={{
                      width: `${Math.max(4, Math.min(100, uaqi.aqi ?? 0))}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                  <span>0 Poor</span>
                  <span>40 Moderate</span>
                  <span>60 Good</span>
                  <span>100 Excellent</span>
                </div>
              </div>
            </div>

            {/* Key Pollutants Hairline Grid */}
            <div className="border-b border-slate-200 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Measured pollutants
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('pollutants')}
                  className="flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                >
                  <span>Full lab view</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {pollutants.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Detailed pollutant concentrations are not reported for this location.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-2 divide-x divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                  {pollutants.slice(0, 6).map((pollutant) => {
                    const assessment = getPollutantAssessment(pollutant);
                    const isDominant =
                      pollutant.code.toLowerCase() ===
                      uaqi.dominantPollutant?.toLowerCase();
                    return (
                      <button
                        key={pollutant.code}
                        type="button"
                        onClick={() => onNavigateTab('pollutants')}
                        className="group flex flex-col justify-between bg-white p-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-slate-800">
                            {pollutant.displayName}
                          </span>
                          {isDominant && (
                            <span className="text-[11px] font-medium text-teal-700">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-1">
                          <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                            {pollutant.concentration?.value !== undefined
                              ? pollutant.concentration.value.toFixed(1)
                              : '—'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatPollutantUnits(pollutant.concentration?.units)}
                          </span>
                        </div>
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${assessment.barClass}`}
                            style={{
                              width: `${Math.min(100, Math.max(8, assessment.ratio * 65))}%`,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Public Guidance Summary */}
            <div className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Public outdoor guidance
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('health')}
                  className="flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                >
                  <span>Sensitive groups</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {data.healthRecommendations?.generalPopulation ||
                  'Outdoor conditions are currently available for inspection across all local pollutant channels.'}
              </p>
            </div>
          </>
        ) : null}
      </section>

      {/* Right Interactive Urban Map Stage */}
      <section
        aria-label="Interactive urban air quality map"
        className="lg:col-span-7 xl:col-span-8"
      >
        <AirQualityMap
          location={location}
          activeUaqi={uaqi?.aqi}
          activeCategory={uaqi?.category}
          isLoading={isLoading}
          savedSites={savedSites}
          heatmapLayer={heatmapLayer}
          onChangeHeatmapLayer={onChangeHeatmapLayer}
          onMapClickLocation={onSelectLocation}
          onSelectSavedSite={onSelectSavedSite}
        />
      </section>
    </div>
  );
};
