import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  extractIndexes,
  formatCoordinates,
  formatPollutantUnits,
  getPollutantAssessment,
  getUaqiTone,
} from '../services/airQualityApi';
import type {
  CurrentConditionsResponse,
  HourlyAirQualityPoint,
  MonitoringLocation,
} from '../types/airQuality';

type TimelineMode = 'history' | 'forecast';

interface PollutantsViewProps {
  location: MonitoringLocation;
  currentData: CurrentConditionsResponse | null;
  historyPoints: HourlyAirQualityPoint[] | null;
  forecastPoints: HourlyAirQualityPoint[] | null;
  isLoadingHistory: boolean;
  isLoadingForecast: boolean;
  timelineError: string | null;
  onRequestHistory: () => void;
  onRequestForecast: () => void;
}

export const PollutantsView: React.FC<PollutantsViewProps> = ({
  location,
  currentData,
  historyPoints,
  forecastPoints,
  isLoadingHistory,
  isLoadingForecast,
  timelineError,
  onRequestHistory,
  onRequestForecast,
}) => {
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('history');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedPollutantCode, setSelectedPollutantCode] = useState<string | null>(
    null
  );

  const pollutants = currentData?.pollutants ?? [];
  const { uaqi } = extractIndexes(currentData?.indexes);

  const activeSeries = useMemo(() => {
    const raw = timelineMode === 'history' ? historyPoints : forecastPoints;
    if (!raw || raw.length === 0) return [];
    const sorted = [...raw].sort(
      (a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime()
    );
    return sorted.map((pt) => {
      const idx = extractIndexes(pt.indexes);
      return {
        dateTime: pt.dateTime,
        uaqi: idx.uaqi?.aqi ?? null,
        category: idx.uaqi?.category ?? 'Unavailable',
        localAqi: idx.local?.aqi ?? null,
        localName: idx.local?.displayName,
        dominantPollutant: idx.uaqi?.dominantPollutant,
      };
    });
  }, [timelineMode, historyPoints, forecastPoints]);

  const isLoadingTimeline =
    timelineMode === 'history' ? isLoadingHistory : isLoadingForecast;

  const handleSwitchTimeline = (mode: TimelineMode) => {
    setTimelineMode(mode);
    setHoveredIndex(null);
    if (mode === 'history' && !historyPoints) {
      onRequestHistory();
    } else if (mode === 'forecast' && !forecastPoints) {
      onRequestForecast();
    }
  };

  // SVG chart geometry
  const chartWidth = 860;
  const chartHeight = 220;
  const padLeft = 44;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const validPoints = activeSeries
    .map((pt, i) => ({ ...pt, index: i }))
    .filter((pt) => pt.uaqi !== null);

  const getX = (index: number) => {
    if (activeSeries.length <= 1) return padLeft;
    return padLeft + (index / (activeSeries.length - 1)) * innerW;
  };

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + innerH - (clamped / 100) * innerH;
  };

  const linePath = validPoints
    .map((pt, idx) => {
      const x = getX(pt.index);
      const y = getY(pt.uaqi as number);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    validPoints.length > 1
      ? `${linePath} L ${getX(validPoints[validPoints.length - 1].index).toFixed(1)} ${(
          padTop + innerH
        ).toFixed(1)} L ${getX(validPoints[0].index).toFixed(1)} ${(
          padTop + innerH
        ).toFixed(1)} Z`
      : '';

  const activePoint =
    hoveredIndex !== null && activeSeries[hoveredIndex]
      ? activeSeries[hoveredIndex]
      : activeSeries.length > 0
      ? activeSeries[activeSeries.length - 1]
      : null;

  const formatHourLabel = (iso: string) =>
    new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      hour: 'numeric',
    }).format(new Date(iso));

  const formatShortTick = (iso: string) =>
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
    }).format(new Date(iso));

  const activePollutantDetail =
    pollutants.find((p) => p.code === selectedPollutantCode) ||
    pollutants.find(
      (p) => p.code.toLowerCase() === uaqi?.dominantPollutant?.toLowerCase()
    ) ||
    pollutants[0] ||
    null;

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Pollutant breakdown & hourly trends
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{location.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatCoordinates(location.lat, location.lng)}
            </span>
            {uaqi?.dominantPollutant && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Dominant pollutant:{' '}
                  <strong className="font-mono font-semibold text-slate-800">
                    {uaqi.dominantPollutant.toUpperCase()}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Pollutant Measurements Table & Source/Effect Inspector */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Ambient pollutant concentrations
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select any measured pollutant to inspect its urban emission sources and health effects.
            </p>
          </div>

          {pollutants.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              No individual pollutant measurements are currently available for this coordinate.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">Pollutant</th>
                    <th className="px-3 py-3 text-right">Measured</th>
                    <th className="px-3 py-3">Guideline status</th>
                    <th className="py-3 pl-3 pr-5 text-right">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pollutants.map((pollutant) => {
                    const assessment = getPollutantAssessment(pollutant);
                    const isSelected = activePollutantDetail?.code === pollutant.code;
                    const isDominant =
                      pollutant.code.toLowerCase() ===
                      uaqi?.dominantPollutant?.toLowerCase();

                    return (
                      <tr
                        key={pollutant.code}
                        onClick={() => setSelectedPollutantCode(pollutant.code)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {pollutant.displayName}
                            </span>
                            {isDominant && (
                              <span className="text-xs font-medium text-teal-700">
                                · Dominant
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {pollutant.fullName}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right whitespace-nowrap">
                          <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                            {pollutant.concentration?.value !== undefined
                              ? pollutant.concentration.value.toFixed(2)
                              : '—'}
                          </span>
                          <span className="ml-1.5 font-mono text-xs text-slate-400">
                            {formatPollutantUnits(pollutant.concentration?.units)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <div className={`text-xs font-medium ${assessment.textClass}`}>
                            {assessment.statusLabel}
                          </div>
                          <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${assessment.barClass}`}
                              style={{
                                width: `${Math.min(100, Math.max(8, assessment.ratio * 65))}%`,
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right text-xs text-slate-500">
                          {assessment.reference}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pollutant Source & Effect Inspector */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          {activePollutantDetail ? (
            <>
              <div className="flex items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {activePollutantDetail.displayName} — {activePollutantDetail.fullName}
                  </h2>
                  <div className="mt-1 text-xs text-slate-500">
                    {getPollutantAssessment(activePollutantDetail).reference}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {activePollutantDetail.concentration?.value !== undefined
                      ? activePollutantDetail.concentration.value.toFixed(2)
                      : '—'}
                  </div>
                  <div className="font-mono text-xs text-slate-400">
                    {formatPollutantUnits(activePollutantDetail.concentration?.units)}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Typical urban emission sources
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {activePollutantDetail.additionalInfo?.sources ||
                      'Urban combustion, regional atmospheric transport, and local surface activity.'}
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Physiological & health effects
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {activePollutantDetail.additionalInfo?.effects ||
                      'Monitor ambient concentrations when planning prolonged outdoor activity.'}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Run a local air quality test to inspect detailed pollutant sources and health effects.
            </p>
          )}
        </aside>
      </section>

      {/* Hourly History & Forecast SVG Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Hourly Universal AQI timeline
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Compare past 24-hour urban air fluctuations or inspect the upcoming 48-hour forecast.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="tablist"
              aria-label="Timeline window"
            >
              <button
                type="button"
                role="tab"
                aria-selected={timelineMode === 'history'}
                onClick={() => handleSwitchTimeline('history')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  timelineMode === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Past 24 Hours
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={timelineMode === 'forecast'}
                onClick={() => handleSwitchTimeline('forecast')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  timelineMode === 'forecast'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Next 48 Hours
              </button>
            </div>

            <button
              type="button"
              onClick={
                timelineMode === 'history' ? onRequestHistory : onRequestForecast
              }
              disabled={isLoadingTimeline}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
              aria-label="Reload timeline data"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingTimeline ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>

        {/* Active Crosshair Readout Strip */}
        {activePoint && !isLoadingTimeline && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatHourLabel(activePoint.dateTime)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                UAQI{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {activePoint.uaqi ?? '—'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className={getUaqiTone(activePoint.uaqi ?? undefined).textClass}>
                {activePoint.category}
              </span>
              {activePoint.dominantPollutant && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Driver:{' '}
                    <span className="font-mono font-medium text-slate-800">
                      {activePoint.dominantPollutant.toUpperCase()}
                    </span>
                  </span>
                </>
              )}
            </div>
            <span className="text-slate-400">
              Hover over the chart to inspect any hour
            </span>
          </div>
        )}

        {/* Chart Area */}
        <div className="mt-4">
          {isLoadingTimeline ? (
            <div className="h-[220px] w-full animate-pulse rounded-lg bg-slate-100" />
          ) : timelineError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-800">
              {timelineError}
            </div>
          ) : validPoints.length === 0 ? (
            <div className="flex h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
              <p className="text-sm font-medium text-slate-800">
                {timelineMode === 'history'
                  ? 'Load 24-hour historical AQI readings'
                  : 'Load 48-hour upcoming AQI forecast'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Hourly trends are fetched on demand for the currently tested coordinate.
              </p>
              <button
                type="button"
                onClick={
                  timelineMode === 'history' ? onRequestHistory : onRequestForecast
                }
                className="mt-3 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
              >
                {timelineMode === 'history'
                  ? 'Load 24h History'
                  : 'Load 48h Forecast'}
              </button>
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="h-[220px] w-full min-w-[540px] cursor-crosshair select-none"
                role="img"
                aria-label={`Hourly Universal AQI ${timelineMode} chart`}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <defs>
                  <linearGradient id="uaqiAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0F766E" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#0F766E" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Y-Axis Gridlines */}
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = getY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        x2={chartWidth - padRight}
                        y1={y}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 font-mono text-[10px]"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Area & Line */}
                {areaPath && <path d={areaPath} fill="url(#uaqiAreaGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#0F766E"
                    strokeWidth="2.25"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {/* X-Axis Labels */}
                {activeSeries.map((pt, i) => {
                  const step = Math.max(1, Math.floor(activeSeries.length / 6));
                  if (i % step !== 0 && i !== activeSeries.length - 1) return null;
                  const x = getX(i);
                  return (
                    <text
                      key={pt.dateTime}
                      x={x}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {formatShortTick(pt.dateTime)}
                    </text>
                  );
                })}

                {/* Interactive Crosshair & Hover Zones */}
                {hoveredIndex !== null &&
                  activeSeries[hoveredIndex]?.uaqi !== null && (
                    <g>
                      <line
                        x1={getX(hoveredIndex)}
                        x2={getX(hoveredIndex)}
                        y1={padTop}
                        y2={padTop + innerH}
                        stroke="#0F172A"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                        opacity="0.45"
                      />
                      <circle
                        cx={getX(hoveredIndex)}
                        cy={getY(activeSeries[hoveredIndex].uaqi as number)}
                        r="5"
                        fill="#0F766E"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    </g>
                  )}

                {activeSeries.map((pt, i) => {
                  const sliceWidth =
                    activeSeries.length > 1
                      ? innerW / (activeSeries.length - 1)
                      : innerW;
                  const x = getX(i) - sliceWidth / 2;
                  return (
                    <rect
                      key={`hit-${pt.dateTime}`}
                      x={Math.max(padLeft, x)}
                      y={padTop}
                      width={sliceWidth}
                      height={innerH}
                      fill="transparent"
                      onMouseEnter={() => setHoveredIndex(i)}
                    />
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
