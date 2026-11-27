import React, { useState } from 'react';
import {
  deriveProtectiveActions,
  extractIndexes,
  formatCoordinates,
  getUaqiTone,
} from '../services/airQualityApi';
import type {
  CurrentConditionsResponse,
  HealthRecommendations,
  MonitoringLocation,
} from '../types/airQuality';

type ProfileKey = keyof HealthRecommendations;

const DEMOGRAPHIC_PROFILES: {
  key: ProfileKey;
  label: string;
  audienceNote: string;
}[] = [
  {
    key: 'generalPopulation',
    label: 'General Public',
    audienceNote: 'Everyday commuters, residents, and office workers',
  },
  {
    key: 'children',
    label: 'Children',
    audienceNote: 'Schools, playgrounds, and developing respiratory systems',
  },
  {
    key: 'elderly',
    label: 'Older Adults',
    audienceNote: 'Seniors and age-sensitive cardiovascular health',
  },
  {
    key: 'athletes',
    label: 'Outdoor Athletes',
    audienceNote: 'Runners, cyclists, and high-ventilation outdoor training',
  },
  {
    key: 'lungDiseasePopulation',
    label: 'Respiratory & Asthma',
    audienceNote: 'People managing asthma, COPD, or airway sensitivity',
  },
  {
    key: 'heartDiseasePopulation',
    label: 'Heart Conditions',
    audienceNote: 'Individuals managing cardiovascular vulnerability',
  },
  {
    key: 'pregnantWomen',
    label: 'Pregnancy',
    audienceNote: 'Expectant mothers reducing particulate exposure',
  },
];

interface HealthGuideViewProps {
  location: MonitoringLocation;
  currentData: CurrentConditionsResponse | null;
}

export const HealthGuideView: React.FC<HealthGuideViewProps> = ({
  location,
  currentData,
}) => {
  const [selectedProfile, setSelectedProfile] =
    useState<ProfileKey>('generalPopulation');

  const { uaqi, local } = extractIndexes(currentData?.indexes);
  const uaqiTone = getUaqiTone(uaqi?.aqi);
  const recommendations = currentData?.healthRecommendations;
  const actions = deriveProtectiveActions(uaqi?.aqi, uaqi?.dominantPollutant);

  const selectedMeta =
    DEMOGRAPHIC_PROFILES.find((p) => p.key === selectedProfile) ||
    DEMOGRAPHIC_PROFILES[0];

  const selectedAdvice =
    recommendations?.[selectedProfile] ||
    'Run a live local air quality test to receive group-specific public health guidance for your area.';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Personal & community health guidance
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{location.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatCoordinates(location.lat, location.lng)}
            </span>
            {uaqi && (
              <>
                <span aria-hidden="true">·</span>
                <span className={`font-medium ${uaqiTone.textClass}`}>
                  UAQI {uaqi.aqiDisplay} ({uaqi.category})
                </span>
              </>
            )}
            {local && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {local.displayName}: {local.aqiDisplay}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Profile Selector & Focused Recommendation */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Select population profile
          </h2>
          <div
            className="mt-3 flex flex-wrap gap-1.5"
            role="tablist"
            aria-label="Population health profiles"
          >
            {DEMOGRAPHIC_PROFILES.map((profile) => {
              const isActive = selectedProfile === profile.key;
              return (
                <button
                  key={profile.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedProfile(profile.key)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isActive
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {profile.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="p-6 lg:col-span-7">
            <div className="text-xs text-slate-500">
              {selectedMeta.label} · {selectedMeta.audienceNote}
            </div>
            <p className="mt-3 text-base leading-relaxed text-slate-900 max-w-2xl">
              {selectedAdvice}
            </p>
            {uaqi?.dominantPollutant && (
              <p className="mt-4 text-xs text-slate-500">
                Current primary pollutant driver at this coordinate:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {uaqi.dominantPollutant.toUpperCase()}
                </span>
              </p>
            )}
          </div>

          {/* Practical Action Matrix */}
          <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:col-span-5 lg:grid-cols-1 lg:divide-x-0 lg:divide-y">
            <div className="p-4">
              <div className="text-xs text-slate-500">Indoor ventilation</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {actions.ventilation.status}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {actions.ventilation.detail}
              </p>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Outdoor activity</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {actions.outdoorActivity.status}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {actions.outdoorActivity.detail}
              </p>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Respiratory protection</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {actions.respiratoryProtection.status}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {actions.respiratoryProtection.detail}
              </p>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Urban commute</div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {actions.urbanCommute.status}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {actions.urbanCommute.detail}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Community Advisory Directory */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            All demographic advisories at a glance
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Live air quality guidance across all seven population categories for {location.label}.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {DEMOGRAPHIC_PROFILES.map((profile) => {
            const text = recommendations?.[profile.key];
            return (
              <div
                key={profile.key}
                className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-12 sm:gap-6"
              >
                <div className="sm:col-span-3">
                  <div className="text-sm font-semibold text-slate-900">
                    {profile.label}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {profile.audienceNote}
                  </div>
                </div>
                <div className="text-sm leading-relaxed text-slate-700 sm:col-span-9">
                  {text || 'No specific advisory returned for this group at the current location.'}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
