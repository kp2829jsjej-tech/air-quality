import React, { useMemo, useState } from 'react';
import { Download, MapPin, RefreshCw, Search, Trash2 } from 'lucide-react';
import { formatCoordinates, getUaqiTone } from '../services/airQualityApi';
import type { SavedTestEntry } from '../types/airQuality';

type SortMode = 'newest' | 'best-aqi' | 'worst-aqi' | 'highest-pm25';

interface TestLogViewProps {
  entries: SavedTestEntry[];
  onInspectEntry: (entry: SavedTestEntry) => void;
  onRetestEntry: (entry: SavedTestEntry) => void;
  onDeleteEntry: (id: string) => void;
  onGoToMonitor: () => void;
}

export const TestLogView: React.FC<TestLogViewProps> = ({
  entries,
  onInspectEntry,
  onRetestEntry,
  onDeleteEntry,
  onGoToMonitor,
}) => {
  const [searchFilter, setSearchFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('newest');

  const filteredEntries = useMemo(() => {
    const query = searchFilter.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (!query) return true;
      return (
        entry.label.toLowerCase().includes(query) ||
        (entry.uaqiCategory || '').toLowerCase().includes(query) ||
        (entry.dominantPollutant || '').toLowerCase().includes(query)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'best-aqi') {
        return (b.uaqi ?? -1) - (a.uaqi ?? -1);
      }
      if (sortBy === 'worst-aqi') {
        return (a.uaqi ?? 999) - (b.uaqi ?? 999);
      }
      if (sortBy === 'highest-pm25') {
        return (b.pm25 ?? -1) - (a.pm25 ?? -1);
      }
      return new Date(b.testedAt).getTime() - new Date(a.testedAt).getTime();
    });
  }, [entries, searchFilter, sortBy]);

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const headers = [
      'Site Label',
      'Latitude',
      'Longitude',
      'Tested At (ISO)',
      'Universal AQI',
      'UAQI Category',
      'Local AQI',
      'Local Index Name',
      'Dominant Pollutant',
      'PM2.5 (ug/m3)',
      'PM10 (ug/m3)',
      'O3 (ppb)',
      'NO2 (ppb)',
    ];
    const escapeCell = (val: unknown) => {
      const str = val === undefined || val === null ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = entries.map((e) =>
      [
        e.label,
        e.lat.toFixed(6),
        e.lng.toFixed(6),
        e.testedAt,
        e.uaqi ?? '',
        e.uaqiCategory ?? '',
        e.localAqi ?? '',
        e.localAqiName ?? '',
        e.dominantPollutant ?? '',
        e.pm25 ?? '',
        e.pm10 ?? '',
        e.o3 ?? '',
        e.no2 ?? '',
      ]
        .map(escapeCell)
        .join(',')
    );
    const csvContent = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aerocheck-air-quality-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatTimestamp = (iso: string) =>
    new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));

  if (entries.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">
          No local test sites logged yet
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
          Test any neighborhood, street block, or park from the live Monitor and click Log Site to compare urban air quality readings side by side and export CSV reports.
        </p>
        <button
          type="button"
          onClick={onGoToMonitor}
          className="mt-6 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          Run First Local Test
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Local & urban comparison log
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {entries.length} {entries.length === 1 ? 'site' : 'sites'} saved in this browser for neighborhood-level comparison.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <Download className="h-4 w-4 text-slate-500" />
          <span>Download CSV</span>
        </button>
      </div>

      {/* Visual Comparison Bars */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Universal AQI comparison across logged spots (0–100, higher is cleaner)
        </h2>
        <div className="mt-4 space-y-3">
          {filteredEntries.map((entry) => {
            const tone = getUaqiTone(entry.uaqi);
            const widthPct = Math.max(4, Math.min(100, entry.uaqi ?? 0));
            return (
              <div
                key={`bar-${entry.id}`}
                className="grid grid-cols-1 items-center gap-2 sm:grid-cols-12 sm:gap-4"
              >
                <div className="truncate text-xs font-medium text-slate-800 sm:col-span-3">
                  {entry.label}
                </div>
                <div className="sm:col-span-7">
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${tone.barClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs sm:col-span-2 sm:justify-end sm:gap-2">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {entry.uaqi ?? '—'}
                  </span>
                  <span className={`text-[11px] ${tone.textClass}`}>
                    {tone.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Filter Toolbar + High-Density Data Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter logged sites..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5"
            role="group"
            aria-label="Sort logged sites"
          >
            {(
              [
                { id: 'newest', label: 'Newest' },
                { id: 'best-aqi', label: 'Cleanest' },
                { id: 'worst-aqi', label: 'Most Polluted' },
                { id: 'highest-pm25', label: 'Highest PM2.5' },
              ] as { id: SortMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  sortBy === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">Site</th>
                <th className="px-3 py-3 text-right">UAQI</th>
                <th className="px-3 py-3 text-right">Local AQI</th>
                <th className="px-3 py-3">Condition</th>
                <th className="px-3 py-3 text-right">PM2.5</th>
                <th className="px-3 py-3 text-right">NO₂</th>
                <th className="px-3 py-3 text-right">O₃</th>
                <th className="px-3 py-3">Tested</th>
                <th className="py-3 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredEntries.map((entry) => {
                const tone = getUaqiTone(entry.uaqi);
                return (
                  <tr
                    key={entry.id}
                    className="transition-colors hover:bg-slate-50"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="font-medium text-slate-900">
                        {entry.label}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatCoordinates(entry.lat, entry.lng)}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {entry.uaqi ?? '—'}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {entry.localAqi ?? '—'}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className={`font-medium ${tone.textClass}`}>
                        {entry.uaqiCategory || tone.label}
                      </div>
                      {entry.dominantPollutant && (
                        <div className="text-[11px] text-slate-400">
                          Driver: {entry.dominantPollutant.toUpperCase()}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {entry.pm25 !== undefined ? `${entry.pm25.toFixed(1)} µg/m³` : '—'}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {entry.no2 !== undefined ? `${entry.no2.toFixed(1)} ppb` : '—'}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {entry.o3 !== undefined ? `${entry.o3.toFixed(1)} ppb` : '—'}
                    </td>
                    <td className="px-3 py-3.5 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(entry.testedAt)}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectEntry(entry)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Inspect on map"
                          aria-label={`Inspect ${entry.label} on map`}
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRetestEntry(entry)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-teal-800"
                          title="Re-test live air quality"
                          aria-label={`Re-test ${entry.label}`}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          title="Remove from log"
                          aria-label={`Remove ${entry.label} from log`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
