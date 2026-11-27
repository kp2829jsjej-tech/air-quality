export interface AqiColor {
  red?: number;
  green?: number;
  blue?: number;
  alpha?: number;
}

export interface AirQualityIndex {
  code: string;
  displayName: string;
  aqi?: number;
  aqiDisplay: string;
  color?: AqiColor;
  category: string;
  dominantPollutant?: string;
}

export interface PollutantConcentration {
  value: number;
  units: 'PARTS_PER_BILLION' | 'MICROGRAMS_PER_CUBIC_METER' | string;
}

export interface PollutantAdditionalInfo {
  sources?: string;
  effects?: string;
}

export interface Pollutant {
  code: string;
  displayName: string;
  fullName: string;
  concentration?: PollutantConcentration;
  additionalInfo?: PollutantAdditionalInfo;
}

export interface HealthRecommendations {
  generalPopulation?: string;
  elderly?: string;
  lungDiseasePopulation?: string;
  heartDiseasePopulation?: string;
  athletes?: string;
  pregnantWomen?: string;
  children?: string;
}

export interface CurrentConditionsResponse {
  dateTime: string;
  regionCode?: string;
  indexes?: AirQualityIndex[];
  pollutants?: Pollutant[];
  healthRecommendations?: HealthRecommendations;
}

export interface HourlyAirQualityPoint {
  dateTime: string;
  indexes?: AirQualityIndex[];
  pollutants?: Pollutant[];
  healthRecommendations?: HealthRecommendations;
}

export interface ForecastResponse {
  hourlyForecasts?: HourlyAirQualityPoint[];
  regionCode?: string;
  nextPageToken?: string;
}

export interface HistoryResponse {
  hoursInfo?: HourlyAirQualityPoint[];
  regionCode?: string;
  nextPageToken?: string;
}

export type HeatmapLayerType =
  | 'OFF'
  | 'UAQI_RED_GREEN'
  | 'US_AQI'
  | 'PM25_INDIGO_PERSIAN';

export type NavTab = 'monitor' | 'pollutants' | 'health' | 'log';

export interface MonitoringLocation {
  lat: number;
  lng: number;
  label: string;
  subtitle?: string;
  source: 'initial' | 'geolocation' | 'search' | 'map-click' | 'saved';
}

export interface SavedTestEntry {
  id: string;
  label: string;
  lat: number;
  lng: number;
  testedAt: string;
  regionCode?: string;
  uaqi?: number;
  uaqiCategory?: string;
  localAqi?: number;
  localAqiName?: string;
  localAqiCategory?: string;
  dominantPollutant?: string;
  pm25?: number;
  pm10?: number;
  o3?: number;
  no2?: number;
}
