import type {
  AqiColor,
  AirQualityIndex,
  CurrentConditionsResponse,
  ForecastResponse,
  HistoryResponse,
  Pollutant,
} from '../types/airQuality';

const SOLUTION_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CacheRecord<T> {
  data: T;
  timestamp: number;
}

const currentCache: Record<string, CacheRecord<CurrentConditionsResponse>> = {};
const forecastCache: Record<string, CacheRecord<ForecastResponse>> = {};
const historyCache: Record<string, CacheRecord<HistoryResponse>> = {};

export function getGoogleMapsApiKey(): string {
  return (
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    (typeof __GOOGLE_MAPS_API_KEY__ !== 'undefined' ? __GOOGLE_MAPS_API_KEY__ : '') ||
    ''
  );
}

function getCoordKey(lat: number, lng: number, suffix = ''): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}${suffix ? `:${suffix}` : ''}`;
}

function emitQuotaExceeded(): void {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

async function postAirQualityEndpoint<T>(
  endpoint: 'currentConditions:lookup' | 'forecast:lookup' | 'history:lookup',
  body: Record<string, unknown>
): Promise<T> {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    throw new Error('Google Maps API key is not configured.');
  }

  const url = `https://airquality.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID,
    },
    body: JSON.stringify(body),
  });

  if (response.status === 429) {
    emitQuotaExceeded();
    throw new Error('Air Quality API quota limit reached.');
  }

  const payload = await response.json().catch(() => null);

  if (payload?.error?.status === 'RESOURCE_EXHAUSTED') {
    emitQuotaExceeded();
    throw new Error('Air Quality API quota limit reached.');
  }

  if (!response.ok) {
    const message =
      payload?.error?.message ||
      `Air Quality request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return payload as T;
}

export async function fetchCurrentAirQuality(
  lat: number,
  lng: number,
  forceRefresh = false
): Promise<CurrentConditionsResponse> {
  const key = getCoordKey(lat, lng);
  const cached = currentCache[key];
  if (!forceRefresh && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const data = await postAirQualityEndpoint<CurrentConditionsResponse>(
    'currentConditions:lookup',
    {
      universalAqi: true,
      location: { latitude: lat, longitude: lng },
      extraComputations: [
        'HEALTH_RECOMMENDATIONS',
        'DOMINANT_POLLUTANT_CONCENTRATION',
        'POLLUTANT_CONCENTRATION',
        'LOCAL_AQI',
        'POLLUTANT_ADDITIONAL_INFO',
      ],
      languageCode: 'en',
    }
  );

  currentCache[key] = { data, timestamp: Date.now() };
  return data;
}

export async function fetchAirQualityForecast(
  lat: number,
  lng: number,
  hours = 48
): Promise<ForecastResponse> {
  const key = getCoordKey(lat, lng, `forecast:${hours}`);
  const cached = forecastCache[key];
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const now = new Date();
  const start = new Date(now.getTime() + 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + hours * 60 * 60 * 1000);

  const data = await postAirQualityEndpoint<ForecastResponse>('forecast:lookup', {
    universalAqi: true,
    pageSize: Math.min(hours, 48),
    location: { latitude: lat, longitude: lng },
    period: {
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    },
    extraComputations: ['LOCAL_AQI', 'DOMINANT_POLLUTANT_CONCENTRATION'],
    languageCode: 'en',
  });

  forecastCache[key] = { data, timestamp: Date.now() };
  return data;
}

export async function fetchAirQualityHistory(
  lat: number,
  lng: number,
  hours = 24
): Promise<HistoryResponse> {
  const key = getCoordKey(lat, lng, `history:${hours}`);
  const cached = historyCache[key];
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const data = await postAirQualityEndpoint<HistoryResponse>('history:lookup', {
    hours,
    pageSize: Math.min(hours, 24),
    location: { latitude: lat, longitude: lng },
    extraComputations: ['LOCAL_AQI', 'DOMINANT_POLLUTANT_CONCENTRATION'],
    languageCode: 'en',
  });

  historyCache[key] = { data, timestamp: Date.now() };
  return data;
}

/**
 * Safely converts Air Quality API color channels (which omit 0 values and
 * may use either 0..1 float range or 0..255 integer range) into an rgb string.
 */
export function formatAqiColor(color?: AqiColor): string {
  if (!color) return '#0F766E';
  const rRaw = color.red ?? 0;
  const gRaw = color.green ?? 0;
  const bRaw = color.blue ?? 0;
  const isNormalized = rRaw <= 1 && gRaw <= 1 && bRaw <= 1;
  const r = Math.round(isNormalized ? rRaw * 255 : rRaw);
  const g = Math.round(isNormalized ? gRaw * 255 : gRaw);
  const b = Math.round(isNormalized ? bRaw * 255 : bRaw);
  return `rgb(${r}, ${g}, ${b})`;
}

export interface AqiTone {
  label: string;
  accentHex: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  barClass: string;
}

/**
 * Maps Universal AQI (0–100, where 100 is cleanest) to accessible,
 * high-contrast semantic UI styles paired with explicit text labels.
 */
export function getUaqiTone(aqi?: number): AqiTone {
  if (aqi === undefined || Number.isNaN(aqi)) {
    return {
      label: 'Unavailable',
      accentHex: '#475569',
      textClass: 'text-slate-700',
      surfaceClass: 'bg-slate-50',
      borderClass: 'border-slate-200',
      barClass: 'bg-slate-400',
    };
  }
  if (aqi >= 80) {
    return {
      label: 'Excellent',
      accentHex: '#15803D',
      textClass: 'text-emerald-800',
      surfaceClass: 'bg-emerald-50/70',
      borderClass: 'border-emerald-200',
      barClass: 'bg-emerald-600',
    };
  }
  if (aqi >= 60) {
    return {
      label: 'Good',
      accentHex: '#0F766E',
      textClass: 'text-teal-800',
      surfaceClass: 'bg-teal-50/70',
      borderClass: 'border-teal-200',
      barClass: 'bg-teal-600',
    };
  }
  if (aqi >= 40) {
    return {
      label: 'Moderate',
      accentHex: '#B45309',
      textClass: 'text-amber-800',
      surfaceClass: 'bg-amber-50/70',
      borderClass: 'border-amber-200',
      barClass: 'bg-amber-600',
    };
  }
  if (aqi >= 20) {
    return {
      label: 'Low',
      accentHex: '#C2410C',
      textClass: 'text-orange-800',
      surfaceClass: 'bg-orange-50/70',
      borderClass: 'border-orange-200',
      barClass: 'bg-orange-600',
    };
  }
  return {
    label: 'Poor',
    accentHex: '#B91C1C',
    textClass: 'text-rose-800',
    surfaceClass: 'bg-rose-50/70',
    borderClass: 'border-rose-200',
    barClass: 'bg-rose-600',
  };
}

export function formatPollutantUnits(units?: string): string {
  switch (units) {
    case 'MICROGRAMS_PER_CUBIC_METER':
      return 'µg/m³';
    case 'PARTS_PER_BILLION':
      return 'ppb';
    default:
      return units || '';
  }
}

export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export interface PollutantGuideline {
  limit: number;
  unitLabel: string;
  reference: string;
}

/**
 * WHO Global Air Quality Guidelines (2021) short-term reference levels
 * used to contextualize measured urban concentrations.
 */
export const POLLUTANT_GUIDELINES: Record<string, PollutantGuideline> = {
  pm25: { limit: 15, unitLabel: 'µg/m³', reference: 'WHO 24h guideline (15 µg/m³)' },
  pm10: { limit: 45, unitLabel: 'µg/m³', reference: 'WHO 24h guideline (45 µg/m³)' },
  o3: { limit: 51, unitLabel: 'ppb', reference: 'WHO 8h guideline (~51 ppb)' },
  no2: { limit: 13.3, unitLabel: 'ppb', reference: 'WHO 24h guideline (~13.3 ppb)' },
  so2: { limit: 15.3, unitLabel: 'ppb', reference: 'WHO 24h guideline (~15.3 ppb)' },
  co: { limit: 3500, unitLabel: 'ppb', reference: 'WHO 24h guideline (~3500 ppb)' },
};

export function getPollutantAssessment(pollutant: Pollutant): {
  ratio: number;
  statusLabel: 'Within guideline' | 'Elevated' | 'Above guideline';
  barClass: string;
  textClass: string;
  reference: string;
} {
  const guideline = POLLUTANT_GUIDELINES[pollutant.code.toLowerCase()];
  const value = pollutant.concentration?.value ?? 0;
  if (!guideline) {
    return {
      ratio: 0.25,
      statusLabel: 'Within guideline',
      barClass: 'bg-teal-600',
      textClass: 'text-slate-600',
      reference: 'Measured ambient concentration',
    };
  }
  const ratio = value / guideline.limit;
  if (ratio <= 0.75) {
    return {
      ratio,
      statusLabel: 'Within guideline',
      barClass: 'bg-emerald-600',
      textClass: 'text-emerald-800',
      reference: guideline.reference,
    };
  }
  if (ratio <= 1.25) {
    return {
      ratio,
      statusLabel: 'Elevated',
      barClass: 'bg-amber-600',
      textClass: 'text-amber-800',
      reference: guideline.reference,
    };
  }
  return {
    ratio,
    statusLabel: 'Above guideline',
    barClass: 'bg-rose-600',
    textClass: 'text-rose-800',
    reference: guideline.reference,
  };
}

export function extractIndexes(indexes?: AirQualityIndex[]): {
  uaqi?: AirQualityIndex;
  local?: AirQualityIndex;
} {
  if (!indexes || indexes.length === 0) return {};
  const uaqi = indexes.find((idx) => idx.code === 'uaqi') || indexes[0];
  const local = indexes.find((idx) => idx.code !== 'uaqi');
  return { uaqi, local };
}

export interface ProtectiveActions {
  ventilation: { status: string; detail: string };
  outdoorActivity: { status: string; detail: string };
  respiratoryProtection: { status: string; detail: string };
  urbanCommute: { status: string; detail: string };
}

export function deriveProtectiveActions(
  uaqiScore?: number,
  dominantPollutant?: string
): ProtectiveActions {
  const pollutant = (dominantPollutant || '').toLowerCase();
  const isParticulate = pollutant === 'pm25' || pollutant === 'pm10';

  if (uaqiScore === undefined || uaqiScore >= 80) {
    return {
      ventilation: {
        status: 'Open windows freely',
        detail: 'Natural cross-ventilation brings fresh ambient air indoors.',
      },
      outdoorActivity: {
        status: 'Unrestricted',
        detail: 'Suitable for running, cycling, and extended outdoor play.',
      },
      respiratoryProtection: {
        status: 'Not required',
        detail: 'Ambient pollutant concentrations are low across the area.',
      },
      urbanCommute: {
        status: 'Low exposure',
        detail: 'Walking and cycling routes carry minimal airborne burden.',
      },
    };
  }

  if (uaqiScore >= 60) {
    return {
      ventilation: {
        status: 'Normal ventilation',
        detail: 'Keep windows open outside peak rush-hour traffic intervals.',
      },
      outdoorActivity: {
        status: 'Generally safe',
        detail: 'Unusually sensitive individuals should monitor for mild symptoms.',
      },
      respiratoryProtection: {
        status: 'Optional for sensitive groups',
        detail: 'Helpful only near dense traffic corridors or construction dust.',
      },
      urbanCommute: {
        status: 'Favor side streets',
        detail: 'Stepping one block off arterial roads reduces tailpipe NO₂ and PM.',
      },
    };
  }

  if (uaqiScore >= 40) {
    return {
      ventilation: {
        status: 'Limit direct intake',
        detail: 'Close street-facing windows and run HEPA indoor air filtration if available.',
      },
      outdoorActivity: {
        status: 'Moderate intensity',
        detail: 'Shorten prolonged outdoor exertion; take breaks indoors if coughing.',
      },
      respiratoryProtection: {
        status: isParticulate ? 'Consider N95/KN95 for sensitive groups' : 'Limit prolonged exposure',
        detail: isParticulate
          ? 'Well-fitted particulate respirators filter fine PM2.5 particles effectively.'
          : 'Gaseous pollutants like ozone and NO₂ peak near roadways and warm afternoons.',
      },
      urbanCommute: {
        status: 'Use cabin recirculation',
        detail: 'Switch vehicle climate control to recirculate mode in slow urban traffic.',
      },
    };
  }

  return {
    ventilation: {
      status: 'Keep windows closed',
      detail: 'Seal drafts and run indoor HEPA filtration on medium-to-high speed.',
    },
    outdoorActivity: {
      status: 'Move activities indoors',
      detail: 'Avoid strenuous outdoor exercise for both general and sensitive populations.',
    },
    respiratoryProtection: {
      status: isParticulate ? 'N95/KN95 recommended outdoors' : 'Minimize outdoor time',
      detail: isParticulate
        ? 'High fine-particle levels warrant a snug particulate respirator outdoors.'
        : 'Elevated urban gas concentrations require reducing outdoor exposure time.',
    },
    urbanCommute: {
      status: 'Minimize exposure time',
      detail: 'Avoid walking or cycling along busy corridors until conditions improve.',
    },
  };
}
