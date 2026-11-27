import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { LocateFixed, Loader2 } from 'lucide-react';
import { HealthGuideView } from './components/HealthGuideView';
import { MonitorView } from './components/MonitorView';
import { PollutantsView } from './components/PollutantsView';
import { TestLogView } from './components/TestLogView';
import {
  extractIndexes,
  fetchAirQualityForecast,
  fetchAirQualityHistory,
  fetchCurrentAirQuality,
  formatCoordinates,
  getGoogleMapsApiKey,
} from './services/airQualityApi';
import type {
  CurrentConditionsResponse,
  HeatmapLayerType,
  HourlyAirQualityPoint,
  MonitoringLocation,
  NavTab,
  SavedTestEntry,
} from './types/airQuality';

const STORAGE_KEY = 'aerocheck_saved_test_log_v1';

const DEFAULT_LOCATION: MonitoringLocation = {
  lat: 37.7749,
  lng: -122.4194,
  label: '37.7749° N, 122.4194° W',
  subtitle: 'Initial monitoring coordinate',
  source: 'initial',
};

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'monitor', label: 'Monitor' },
  { id: 'pollutants', label: 'Pollutants' },
  { id: 'health', label: 'Health Guide' },
  { id: 'log', label: 'Test Log' },
];

function loadSavedSites(): SavedTestEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const apiKey = getGoogleMapsApiKey();

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('monitor');
  const [location, setLocation] = useState<MonitoringLocation>(DEFAULT_LOCATION);
  const [heatmapLayer, setHeatmapLayer] = useState<HeatmapLayerType>('OFF');

  const [currentData, setCurrentData] =
    useState<CurrentConditionsResponse | null>(null);
  const [isLoadingCurrent, setIsLoadingCurrent] = useState(false);
  const [currentError, setCurrentError] = useState<string | null>(null);

  const [historyPoints, setHistoryPoints] = useState<
    HourlyAirQualityPoint[] | null
  >(null);
  const [forecastPoints, setForecastPoints] = useState<
    HourlyAirQualityPoint[] | null
  >(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isLoadingForecast, setIsLoadingForecast] = useState(false);
  const [timelineError, setTimelineError] = useState<string | null>(null);

  const [isLocating, setIsLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [savedSites, setSavedSites] = useState<SavedTestEntry[]>(() =>
    loadSavedSites()
  );

  // Listen for Tier 1 and Tier 2 quota events across the whole app lifecycle
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Persist user's local test log
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedSites));
    } catch {
      // Ignore storage quota errors in restricted iframe environments
    }
  }, [savedSites]);

  const runAirQualityTest = useCallback(
    async (target: MonitoringLocation, forceRefresh = false) => {
      setIsLoadingCurrent(true);
      setCurrentError(null);
      setHistoryPoints(null);
      setForecastPoints(null);
      setTimelineError(null);

      try {
        const res = await fetchCurrentAirQuality(
          target.lat,
          target.lng,
          forceRefresh
        );
        setCurrentData(res);
      } catch (err) {
        setCurrentData(null);
        setCurrentError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve air quality conditions for this location.'
        );
      } finally {
        setIsLoadingCurrent(false);
      }
    },
    []
  );

  useEffect(() => {
    void runAirQualityTest(location);
  }, [location, runAirQualityTest]);

  const handleLoadHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    setTimelineError(null);
    try {
      const res = await fetchAirQualityHistory(location.lat, location.lng, 24);
      setHistoryPoints(res.hoursInfo ?? []);
    } catch (err) {
      setTimelineError(
        err instanceof Error
          ? err.message
          : 'Unable to load 24-hour historical air quality data.'
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, [location.lat, location.lng]);

  const handleLoadForecast = useCallback(async () => {
    setIsLoadingForecast(true);
    setTimelineError(null);
    try {
      const res = await fetchAirQualityForecast(location.lat, location.lng, 48);
      setForecastPoints(res.hourlyForecasts ?? []);
    } catch (err) {
      setTimelineError(
        err instanceof Error
          ? err.message
          : 'Unable to load 48-hour air quality forecast.'
      );
    } finally {
      setIsLoadingForecast(false);
    }
  }, [location.lat, location.lng]);

  // Automatically load 24h history once user opens the Pollutants tab
  useEffect(() => {
    if (
      activeTab === 'pollutants' &&
      !historyPoints &&
      !isLoadingHistory &&
      !timelineError
    ) {
      void handleLoadHistory();
    }
  }, [
    activeTab,
    historyPoints,
    isLoadingHistory,
    timelineError,
    handleLoadHistory,
  ]);

  const handleTestMyLocation = useCallback(() => {
    setGeoNotice(null);
    if (!navigator.geolocation) {
      setGeoNotice(
        'Geolocation is not supported in this browser. Search for an address or click the map instead.'
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setLocation({
          lat,
          lng,
          label: 'My Current Location',
          subtitle: formatCoordinates(lat, lng),
          source: 'geolocation',
        });
        setActiveTab('monitor');
        setIsLocating(false);
      },
      () => {
        setGeoNotice(
          'Location access was denied or unavailable. Search a street or click anywhere on the map to run a test.'
        );
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const handleSaveSite = useCallback(
    (customLabel: string) => {
      if (!currentData) return;
      const { uaqi, local } = extractIndexes(currentData.indexes);
      const findVal = (code: string) =>
        currentData.pollutants?.find((p) => p.code.toLowerCase() === code)
          ?.concentration?.value;

      const entry: SavedTestEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: customLabel,
        lat: location.lat,
        lng: location.lng,
        testedAt: currentData.dateTime || new Date().toISOString(),
        regionCode: currentData.regionCode,
        uaqi: uaqi?.aqi,
        uaqiCategory: uaqi?.category,
        localAqi: local?.aqi,
        localAqiName: local?.displayName,
        localAqiCategory: local?.category,
        dominantPollutant: uaqi?.dominantPollutant,
        pm25: findVal('pm25'),
        pm10: findVal('pm10'),
        o3: findVal('o3'),
        no2: findVal('no2'),
      };

      setSavedSites((prev) => [entry, ...prev]);
    },
    [currentData, location]
  );

  const handleSelectSavedSite = useCallback((entry: SavedTestEntry) => {
    setLocation({
      lat: entry.lat,
      lng: entry.lng,
      label: entry.label,
      subtitle: formatCoordinates(entry.lat, entry.lng),
      source: 'saved',
    });
    setActiveTab('monitor');
  }, []);

  const handleRetestSavedSite = useCallback(
    async (entry: SavedTestEntry) => {
      try {
        const fresh = await fetchCurrentAirQuality(entry.lat, entry.lng, true);
        const { uaqi, local } = extractIndexes(fresh.indexes);
        const findVal = (code: string) =>
          fresh.pollutants?.find((p) => p.code.toLowerCase() === code)
            ?.concentration?.value;

        setSavedSites((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  testedAt: fresh.dateTime || new Date().toISOString(),
                  uaqi: uaqi?.aqi,
                  uaqiCategory: uaqi?.category,
                  localAqi: local?.aqi,
                  localAqiName: local?.displayName,
                  localAqiCategory: local?.category,
                  dominantPollutant: uaqi?.dominantPollutant,
                  pm25: findVal('pm25'),
                  pm10: findVal('pm10'),
                  o3: findVal('o3'),
                  no2: findVal('no2'),
                }
              : item
          )
        );
      } catch {
        // Quota or transient fetch error handled by global listener
      }
    },
    []
  );

  const handleDeleteSavedSite = useCallback((id: string) => {
    setSavedSites((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <APIProvider
      apiKey={apiKey}
      language="en"
      region="US"
      libraries={['places', 'marker']}
    >
      <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-900">
        {/* Mandatory Google Maps Platform Demo Quota Notice Banner */}
        {quotaExceeded && (
          <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-xs md:text-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-950 underline hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Strict 3-Zone Top Bar Contract */}
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
            {/* Zone 1: Single-element brand wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('monitor')}
              className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-sm"
            >
              AeroCheck
            </button>

            {/* Zone 2: 4 clean single-line text nav links */}
            <nav
              aria-label="Primary sections"
              className="hidden md:flex items-center gap-7"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative py-5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                      isActive
                        ? 'text-teal-800 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-teal-700'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary CTA */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={handleTestMyLocation}
                disabled={isLocating}
                className="flex h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-teal-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                {isLocating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LocateFixed className="h-4 w-4" />
                )}
                <span>Test My Location</span>
              </button>
            </div>
          </div>

          {/* Mobile horizontal navigation bar */}
          <nav
            aria-label="Mobile sections"
            className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-slate-100 px-4 py-2.5"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`mobile-${item.id}`}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`text-xs font-medium whitespace-nowrap shrink-0 pb-1 ${
                    isActive
                      ? 'border-b-2 border-teal-700 text-teal-800'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main Workspace Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {geoNotice && (
            <div
              role="status"
              className="mb-5 flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700"
            >
              <span>{geoNotice}</span>
              <button
                type="button"
                onClick={() => setGeoNotice(null)}
                className="font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'monitor' && (
            <MonitorView
              location={location}
              data={currentData}
              isLoading={isLoadingCurrent}
              error={currentError}
              savedSites={savedSites}
              heatmapLayer={heatmapLayer}
              onChangeHeatmapLayer={setHeatmapLayer}
              onSelectLocation={(next) => {
                setGeoNotice(null);
                setLocation(next);
              }}
              onRefresh={() => void runAirQualityTest(location, true)}
              onSaveSite={handleSaveSite}
              onSelectSavedSite={handleSelectSavedSite}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'pollutants' && (
            <PollutantsView
              location={location}
              currentData={currentData}
              historyPoints={historyPoints}
              forecastPoints={forecastPoints}
              isLoadingHistory={isLoadingHistory}
              isLoadingForecast={isLoadingForecast}
              timelineError={timelineError}
              onRequestHistory={() => void handleLoadHistory()}
              onRequestForecast={() => void handleLoadForecast()}
            />
          )}

          {activeTab === 'health' && (
            <HealthGuideView location={location} currentData={currentData} />
          )}

          {activeTab === 'log' && (
            <TestLogView
              entries={savedSites}
              onInspectEntry={handleSelectSavedSite}
              onRetestEntry={(entry) => void handleRetestSavedSite(entry)}
              onDeleteEntry={handleDeleteSavedSite}
              onGoToMonitor={() => setActiveTab('monitor')}
            />
          )}
        </main>

        {/* Quiet Compliance & Attribution Footer */}
        <footer className="mt-12 border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <p>
              AeroCheck provides informational ambient air quality monitoring powered by Google Maps Platform. Not intended for emergency response or medical diagnosis.
            </p>
            <div className="flex items-center gap-4 whitespace-nowrap shrink-0">
              <a
                href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-800 underline-offset-2 hover:underline"
              >
                Google Maps Terms
              </a>
              <a
                href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-800 underline-offset-2 hover:underline"
              >
                Privacy Policy
              </a>
            </div>
          </div>
        </footer>
      </div>
    </APIProvider>
  );
}
