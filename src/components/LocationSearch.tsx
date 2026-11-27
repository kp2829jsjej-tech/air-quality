import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { MonitoringLocation } from '../types/airQuality';

interface LocationSearchProps {
  onSelectLocation: (loc: MonitoringLocation) => void;
}

export const LocationSearch: React.FC<LocationSearchProps> = ({
  onSelectLocation,
}) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { suggestions, isLoading, error, resetSession } =
    useAutocompleteSuggestions(query);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;

      setIsResolving(true);
      setResolveError(null);

      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });

        const location = place.location;
        if (!location) {
          setResolveError('Selected place does not have geographic coordinates.');
          return;
        }

        const lat = location.lat();
        const lng = location.lng();
        const primaryName =
          place.displayName ||
          suggestion.placePrediction.mainText?.text ||
          suggestion.placePrediction.text.text;
        const subtitle =
          place.formattedAddress ||
          suggestion.placePrediction.secondaryText?.text ||
          undefined;

        onSelectLocation({
          lat,
          lng,
          label: primaryName,
          subtitle: subtitle !== primaryName ? subtitle : undefined,
          source: 'search',
        });

        setQuery('');
        setIsOpen(false);
        resetSession();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setResolveError('Could not load coordinates for that place.');
      } finally {
        setIsResolving(false);
      }
    },
    [placesLib, onSelectLocation, resetSession]
  );

  return (
    <div ref={containerRef} className="relative w-full">
      <label htmlFor="urban-location-search" className="sr-only">
        Search neighborhood, street, or city
      </label>
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          id="urban-location-search"
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setResolveError(null);
          }}
          onFocus={() => {
            if (query.trim().length >= 2) setIsOpen(true);
          }}
          placeholder="Search street, neighborhood, or city..."
          className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/20"
          autoComplete="off"
        />
        {(isLoading || isResolving) && (
          <Loader2
            className="absolute right-3.5 h-4 w-4 animate-spin text-teal-700"
            aria-label="Searching locations"
          />
        )}
        {!isLoading && !isResolving && query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setIsOpen(false);
              setResolveError(null);
              resetSession();
            }}
            className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {resolveError && (
        <p className="mt-1.5 text-xs text-rose-700" role="alert">
          {resolveError}
        </p>
      )}

      {isOpen && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {error ? (
            <div className="px-4 py-3 text-xs text-rose-700">{error}</div>
          ) : suggestions.length === 0 && !isLoading ? (
            <div className="px-4 py-3 text-xs text-slate-500">
              No matching locations found. Try a street name, postal code, or city.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto" role="listbox">
              {suggestions.map((suggestion, index) => {
                const prediction = suggestion.placePrediction;
                if (!prediction) return null;
                const mainText = prediction.mainText?.text || prediction.text.text;
                const secondaryText = prediction.secondaryText?.text;
                return (
                  <li key={prediction.placeId || index} role="option">
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                    >
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {mainText}
                        </div>
                        {secondaryText && (
                          <div className="truncate text-xs text-slate-500">
                            {secondaryText}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
