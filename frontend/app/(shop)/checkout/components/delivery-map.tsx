"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import L, { type LatLngExpression } from "leaflet";
import "leaflet/dist/leaflet.css";

// Leaflet's default marker icon paths break under Next.js bundling (relative
// asset URLs baked in at import time don't resolve) — standard fix, using
// `new URL(..., import.meta.url)` so webpack/turbopack emit the assets.
type IconDefaultPrototype = typeof L.Icon.Default.prototype & {
  _getIconUrl?: unknown;
};
delete (L.Icon.Default.prototype as IconDefaultPrototype)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: new URL(
    "leaflet/dist/images/marker-icon-2x.png",
    import.meta.url,
  ).toString(),
  iconUrl: new URL(
    "leaflet/dist/images/marker-icon.png",
    import.meta.url,
  ).toString(),
  shadowUrl: new URL(
    "leaflet/dist/images/marker-shadow.png",
    import.meta.url,
  ).toString(),
});

const DEFAULT_CENTER: LatLngExpression = [-12.0464, -77.0428]; // Lima, Perú

// Nominatim fair-use: identificar la app y limitar la tasa de requests
// (research.md §11) — debounce en la búsqueda, reverse geocode solo en dragend.
const NOMINATIM_HEADERS = { "Accept-Language": "es" };
const SEARCH_DEBOUNCE_MS = 600;

interface ResolvedAddress {
  formattedAddress: string;
  latitude: number;
  longitude: number;
}

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
}

interface DeliveryMapProps {
  onAddressChange: (address: ResolvedAddress) => void;
  defaultCenter?: LatLngExpression;
}

function RecenterMap({ position }: { position: LatLngExpression }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position);
  }, [position, map]);
  return null;
}

function DraggableMarker({
  position,
  onDragEnd,
}: {
  position: LatLngExpression;
  onDragEnd: (lat: number, lon: number) => void;
}) {
  const markerRef = useRef<L.Marker>(null);
  return (
    <Marker
      draggable
      position={position}
      ref={markerRef}
      eventHandlers={{
        dragend: () => {
          const marker = markerRef.current;
          if (!marker) return;
          const latlng = marker.getLatLng();
          onDragEnd(latlng.lat, latlng.lng);
        },
      }}
    />
  );
}

export default function DeliveryMap({
  onAddressChange,
  defaultCenter = DEFAULT_CENTER,
}: DeliveryMapProps) {
  const [position, setPosition] = useState<LatLngExpression>(defaultCenter);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSearch = useCallback(async (text: string) => {
    if (!text.trim()) {
      setResults([]);
      return;
    }
    setIsSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(text)}`,
        { headers: NOMINATIM_HEADERS },
      );
      if (!res.ok) throw new Error("Búsqueda no disponible.");
      const data = (await res.json()) as NominatimResult[];
      setResults(data);
    } catch {
      setSearchError("No se pudo buscar la dirección.");
    } finally {
      setIsSearching(false);
    }
  }, []);

  function handleQueryChange(value: string) {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(value), SEARCH_DEBOUNCE_MS);
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function selectResult(result: NominatimResult) {
    const lat = Number(result.lat);
    const lon = Number(result.lon);
    setPosition([lat, lon]);
    setResults([]);
    setQuery(result.display_name);
    onAddressChange({
      formattedAddress: result.display_name,
      latitude: lat,
      longitude: lon,
    });
  }

  const reverseGeocode = useCallback(
    async (lat: number, lon: number) => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`,
          { headers: NOMINATIM_HEADERS },
        );
        if (!res.ok) throw new Error("No se pudo geocodificar.");
        const data = (await res.json()) as { display_name?: string };
        const formattedAddress =
          data.display_name ?? `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
        setQuery(formattedAddress);
        onAddressChange({ formattedAddress, latitude: lat, longitude: lon });
      } catch {
        const fallback = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
        setQuery(fallback);
        onAddressChange({ formattedAddress: fallback, latitude: lat, longitude: lon });
      }
    },
    [onAddressChange],
  );

  function handleDragEnd(lat: number, lon: number) {
    setPosition([lat, lon]);
    void reverseGeocode(lat, lon);
  }

  return (
    <div className="mt-6">
      <label
        htmlFor="delivery-address-search"
        className="block text-sm font-medium text-zinc-900 dark:text-zinc-50"
      >
        Dirección de entrega
      </label>
      <div className="relative mt-2">
        <input
          id="delivery-address-search"
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Busca tu dirección..."
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        {results.length > 0 && (
          <ul className="absolute z-[1000] mt-1 w-full rounded-md border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
            {results.map((result, idx) => (
              <li key={`${result.lat}-${result.lon}-${idx}`}>
                <button
                  type="button"
                  onClick={() => selectResult(result)}
                  className="block w-full px-3 py-2 text-left text-sm text-zinc-900 hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800"
                >
                  {result.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {isSearching && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Buscando...</p>
      )}
      {searchError && (
        <p className="mt-1 text-xs text-red-600 dark:text-red-500">{searchError}</p>
      )}

      <div className="mt-4 h-80 w-full overflow-hidden rounded-md border border-zinc-300 dark:border-zinc-700">
        <MapContainer center={position} zoom={14} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <RecenterMap position={position} />
          <DraggableMarker position={position} onDragEnd={handleDragEnd} />
        </MapContainer>
      </div>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        Arrastra el marcador para ajustar la ubicación exacta.
      </p>
    </div>
  );
}
