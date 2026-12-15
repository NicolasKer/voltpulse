import { GeoLocation } from '../types/charging';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';

export interface GeocodedPlace {
  label: string;
  city: string;
  postcode: string;
  context: string;
  lat: number;
  lon: number;
}

export const QUICK_CITIES: GeoLocation[] = [
  { lat: 45.764043, lon: 4.835659, label: 'Lyon', source: 'city' },
  { lat: 48.856614, lon: 2.352222, label: 'Paris', source: 'city' },
  { lat: 43.296482, lon: 5.36978, label: 'Marseille', source: 'city' },
  { lat: 44.837789, lon: -0.57918, label: 'Bordeaux', source: 'city' },
  { lat: 43.604652, lon: 1.444209, label: 'Toulouse', source: 'city' },
  { lat: 47.218371, lon: -1.553621, label: 'Nantes', source: 'city' },
  { lat: 50.62925, lon: 3.057256, label: 'Lille', source: 'city' },
  { lat: 48.117266, lon: -1.677793, label: 'Rennes', source: 'city' },
  { lat: 48.573405, lon: 7.752111, label: 'Strasbourg', source: 'city' },
];

interface GeoPfFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    label?: string;
    city?: string;
    postcode?: string;
    context?: string;
  };
}

export async function searchFrenchPlaces(
  query: string,
  signal?: AbortSignal
): Promise<GeocodedPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(trimmed)}&limit=5`;
  let res: Response;
  try {
    res = await fetchWithTimeout(url, { signal, timeoutMs: 6000 });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    throw new Error('Service de recherche de lieu indisponible pour le moment. Réessayez.');
  }
  if (!res.ok) {
    throw new Error('Service de recherche de lieu indisponible pour le moment. Réessayez.');
  }
  const data = (await res.json()) as { features?: GeoPfFeature[] };
  if (!Array.isArray(data.features)) return [];

  const raw = data.features
    .filter(
      (f) =>
        Array.isArray(f.geometry?.coordinates) &&
        f.geometry!.coordinates!.length >= 2 &&
        typeof f.properties?.label === 'string'
    )
    .map((f) => {
      const [lon, lat] = f.geometry!.coordinates!;
      const props = f.properties!;
      return {
        label: props.label || 'Lieu',
        city: props.city || props.label || '',
        postcode: props.postcode || '',
        context: props.context || '',
        lat,
        lon,
      };
    });

  const seen = new Set<string>();
  return raw.filter((item) => {
    const key = `${item.label.toLowerCase()}|${item.postcode}|${item.context.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function reverseGeocodeFrenchPlace(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const url = `https://data.geopf.fr/geocodage/reverse?lon=${lon.toFixed(6)}&lat=${lat.toFixed(6)}&limit=1`;
    const res = await fetchWithTimeout(url, { signal, timeoutMs: 6000 });
    if (!res.ok) return null;
    const data = (await res.json()) as { features?: GeoPfFeature[] };
    const first = Array.isArray(data.features) ? data.features[0] : undefined;
    const props = first?.properties;
    return props?.city || props?.label || null;
  } catch {
    return null;
  }
}
