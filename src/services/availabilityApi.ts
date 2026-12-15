import {
  AvailabilityStatus,
  ChargingStation,
  PdcDynamicStatus,
  StationAvailability,
} from '../types/charging';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';

const LIVE_DYNAMIC_CSV_URL =
  'https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-dynamique';

const DYNAMIC_IRVE_TABULAR_URL =
  'https://tabular-api.data.gouv.fr/api/resources/89185b1f-f958-4c5b-9282-399a66ecee97/data/';

const LIVE_SNAPSHOT_TTL_MS = 60 * 1000;
const CACHE_TTL_MS = 90 * 1000;
export const MAX_LIVE_STATUS_AGE_MS = 72 * 60 * 60 * 1000;
const CHUNK_SIZE = 50;
const MAX_PDCS_PER_SWEEP = 350;
const MAX_CONCURRENCY = 4;

interface CachedPdcEntry {
  ts: number;
  status: PdcDynamicStatus;
}

const dynamicCache = new Map<string, CachedPdcEntry>();
let liveSnapshotCache: { ts: number; map: Map<string, PdcDynamicStatus> } | null = null;
let inflightLivePromise: Promise<Map<string, PdcDynamicStatus>> | null = null;

interface RawTabularDynamicRow {
  id_pdc_itinerance?: string | null;
  etat_pdc?: string | null;
  occupation_pdc?: string | null;
  horodatage?: string | null;
}

export function classifyPdcStatus(
  etatPdc: string | null | undefined,
  occupationPdc: string | null | undefined
): AvailabilityStatus {
  const etat = (etatPdc || '').trim().toLowerCase();
  const occ = (occupationPdc || '').trim().toLowerCase();

  // MUST evaluate out-of-service first because some feeds report hors_service + libre
  if (etat === 'hors_service') return 'out_of_service';
  if (occ === 'libre') return 'available';
  if (occ === 'occupe' || occ === 'reserve') return 'occupied';
  return 'unknown';
}

export function normalizeIsoTimestamp(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Convert "YYYY-MM-DD HH:MM:SS+00:00" to ISO-8601 "YYYY-MM-DDTHH:MM:SS+00:00" for Safari
  const iso = trimmed.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/, '$1T$2');
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? iso : null;
}

export function shouldReplaceDynamicStatus(
  prev: PdcDynamicStatus | undefined,
  next: PdcDynamicStatus
): boolean {
  if (!prev) return true;

  const prevMs = prev.horodatage ? Date.parse(prev.horodatage) : NaN;
  const nextMs = next.horodatage ? Date.parse(next.horodatage) : NaN;
  const hasPrevMs = Number.isFinite(prevMs);
  const hasNextMs = Number.isFinite(nextMs);

  if (hasPrevMs && hasNextMs) {
    if (nextMs !== prevMs) return nextMs > prevMs;
    return next.classified !== 'unknown' && prev.classified === 'unknown';
  }
  if (hasNextMs) return true;
  if (hasPrevMs) return false;
  return next.classified !== 'unknown' && prev.classified === 'unknown';
}

function stripCsvField(raw: string | undefined): string {
  if (!raw) return '';
  let s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function parseDynamicCsv(csvText: string): Map<string, PdcDynamicStatus> {
  const map = new Map<string, PdcDynamicStatus>();
  if (!csvText) return map;

  const lines = csvText.split(/\r?\n/);
  if (lines.length === 0) return map;

  const headerParts = lines[0]
    .replace(/^\uFEFF/, '')
    .split(',')
    .map((h) => stripCsvField(h).toLowerCase());
  const idIdx = headerParts.indexOf('id_pdc_itinerance');
  const etatIdx = headerParts.indexOf('etat_pdc');
  const occIdx = headerParts.indexOf('occupation_pdc');
  const tsIdx = headerParts.indexOf('horodatage');

  const resolvedIdIdx = idIdx >= 0 ? idIdx : 0;
  const resolvedEtatIdx = etatIdx >= 0 ? etatIdx : 1;
  const resolvedOccIdx = occIdx >= 0 ? occIdx : 2;
  const resolvedTsIdx = tsIdx >= 0 ? tsIdx : 3;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const cols = line.split(',');
    const idPdc = stripCsvField(cols[resolvedIdIdx]);
    if (!idPdc) continue;

    const etatPdc = stripCsvField(cols[resolvedEtatIdx]) || 'inconnu';
    const occupationPdc = stripCsvField(cols[resolvedOccIdx]) || 'inconnu';
    const rawTs = stripCsvField(cols[resolvedTsIdx]);

    const entry: PdcDynamicStatus = {
      idPdc,
      etatPdc,
      occupationPdc,
      horodatage: normalizeIsoTimestamp(rawTs),
      classified: classifyPdcStatus(etatPdc, occupationPdc),
    };

    if (shouldReplaceDynamicStatus(map.get(idPdc), entry)) {
      map.set(idPdc, entry);
    }
  }

  return map;
}

async function fetchLiveDynamicSnapshot(
  signal?: AbortSignal,
  bypassCache = false
): Promise<Map<string, PdcDynamicStatus>> {
  const now = Date.now();
  if (
    !bypassCache &&
    liveSnapshotCache &&
    now - liveSnapshotCache.ts < LIVE_SNAPSHOT_TTL_MS
  ) {
    return liveSnapshotCache.map;
  }

  if (!bypassCache && inflightLivePromise) {
    return inflightLivePromise;
  }

  const reqPromise = (async () => {
    const res = await fetchWithTimeout(LIVE_DYNAMIC_CSV_URL, { signal, timeoutMs: 12000 });
    if (!res.ok) {
      throw new Error(`Erreur flux dynamique IRVE (${res.status})`);
    }
    const csvText = await res.text();
    const map = parseDynamicCsv(csvText);
    liveSnapshotCache = { ts: Date.now(), map };
    return map;
  })();

  if (!bypassCache) {
    inflightLivePromise = reqPromise;
  }

  try {
    return await reqPromise;
  } finally {
    if (inflightLivePromise === reqPromise) {
      inflightLivePromise = null;
    }
  }
}

async function fetchDynamicChunk(
  ids: string[],
  signal?: AbortSignal
): Promise<PdcDynamicStatus[]> {
  const params = new URLSearchParams({
    id_pdc_itinerance__in: ids.join(','),
    page_size: '100',
  });
  const res = await fetchWithTimeout(`${DYNAMIC_IRVE_TABULAR_URL}?${params.toString()}`, {
    signal,
    timeoutMs: 8000,
  });
  if (!res.ok) {
    throw new Error(`Erreur API disponibilité (${res.status})`);
  }
  const payload = (await res.json()) as { data?: RawTabularDynamicRow[] };
  const rows = Array.isArray(payload.data) ? payload.data : [];

  return rows
    .filter((r) => typeof r.id_pdc_itinerance === 'string' && r.id_pdc_itinerance.trim() !== '')
    .map((r) => {
      const idPdc = r.id_pdc_itinerance!.trim();
      const etatPdc = (r.etat_pdc || 'inconnu').trim();
      const occupationPdc = (r.occupation_pdc || 'inconnu').trim();
      const horodatage = normalizeIsoTimestamp(r.horodatage);
      return {
        idPdc,
        etatPdc,
        occupationPdc,
        horodatage,
        classified: classifyPdcStatus(etatPdc, occupationPdc),
      };
    });
}

export async function fetchDynamicStatusesForPdcIds(
  pdcIds: string[],
  signal?: AbortSignal,
  bypassCache = false
): Promise<Record<string, PdcDynamicStatus>> {
  const uniqueIds = Array.from(
    new Set(pdcIds.map((id) => id.trim()).filter((id) => id.length > 0))
  );
  if (uniqueIds.length === 0) return {};

  // Primary source: live national dynamic IRVE feed updated continuously (transport.data.gouv.fr)
  let primaryFailed = false;
  try {
    const snapshot = await fetchLiveDynamicSnapshot(signal, bypassCache);
    const result: Record<string, PdcDynamicStatus> = {};
    for (const id of uniqueIds) {
      const entry = snapshot.get(id);
      if (entry) result[id] = entry;
    }
    return result;
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    primaryFailed = true;
  }

  // Fallback: chunked data.gouv.fr tabular API
  const now = Date.now();
  const result: Record<string, PdcDynamicStatus> = {};
  const toFetch: string[] = [];

  for (const id of uniqueIds) {
    if (!bypassCache) {
      const cached = dynamicCache.get(id);
      if (cached && now - cached.ts < CACHE_TTL_MS) {
        result[id] = cached.status;
        continue;
      }
    }
    toFetch.push(id);
  }

  const capped = toFetch.slice(0, MAX_PDCS_PER_SWEEP);
  if (capped.length === 0) return result;

  const chunks: string[][] = [];
  for (let i = 0; i < capped.length; i += CHUNK_SIZE) {
    chunks.push(capped.slice(i, i + CHUNK_SIZE));
  }

  let fulfilledChunks = 0;
  let failedChunks = 0;

  for (let i = 0; i < chunks.length; i += MAX_CONCURRENCY) {
    if (signal?.aborted) break;
    const batch = chunks.slice(i, i + MAX_CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map((chunk) => fetchDynamicChunk(chunk, signal))
    );
    const fetchedAt = Date.now();
    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') {
        failedChunks += 1;
        continue;
      }
      fulfilledChunks += 1;
      for (const st of outcome.value) {
        if (shouldReplaceDynamicStatus(result[st.idPdc], st)) {
          dynamicCache.set(st.idPdc, { ts: fetchedAt, status: st });
          result[st.idPdc] = st;
        }
      }
    }
  }

  if (
    primaryFailed &&
    !signal?.aborted &&
    chunks.length > 0 &&
    fulfilledChunks === 0 &&
    failedChunks > 0 &&
    Object.keys(result).length === 0
  ) {
    throw new Error(
      'Disponibilité temps réel indisponible (service IRVE dynamique injoignable).'
    );
  }

  return result;
}

export function isDynamicStatusStale(
  dyn: PdcDynamicStatus,
  nowMs = Date.now(),
  maxAgeMs = MAX_LIVE_STATUS_AGE_MS
): boolean {
  if (dyn.classified === 'out_of_service' || dyn.classified === 'unknown') {
    return false;
  }
  if (!dyn.horodatage) {
    return true;
  }
  const ms = Date.parse(dyn.horodatage);
  if (!Number.isFinite(ms)) {
    return true;
  }
  return nowMs - ms > maxAgeMs;
}

export function computeStationAvailability(
  station: Pick<ChargingStation, 'pdcIds' | 'pointCount'>,
  statusMap: Record<string, PdcDynamicStatus>,
  nowMs = Date.now()
): StationAvailability {
  let availableCount = 0;
  let occupiedCount = 0;
  let outOfServiceCount = 0;
  let knownCount = 0;
  let staleCount = 0;
  let latestFreshTimestamp: string | null = null;
  let latestFreshMs = -1;
  let latestAnyTimestamp: string | null = null;
  let latestAnyMs = -1;

  for (const id of station.pdcIds) {
    const dyn = statusMap[id];
    if (!dyn) continue;

    const ms = dyn.horodatage ? Date.parse(dyn.horodatage) : NaN;
    if (Number.isFinite(ms) && ms > latestAnyMs) {
      latestAnyMs = ms;
      latestAnyTimestamp = dyn.horodatage;
    }

    if (isDynamicStatusStale(dyn, nowMs)) {
      staleCount += 1;
      continue;
    }

    if (dyn.classified !== 'unknown' && Number.isFinite(ms) && ms > latestFreshMs) {
      latestFreshMs = ms;
      latestFreshTimestamp = dyn.horodatage;
    }

    if (dyn.classified === 'available') {
      availableCount += 1;
      knownCount += 1;
    } else if (dyn.classified === 'occupied') {
      occupiedCount += 1;
      knownCount += 1;
    } else if (dyn.classified === 'out_of_service') {
      outOfServiceCount += 1;
      knownCount += 1;
    }
  }

  let status: AvailabilityStatus = 'unknown';
  if (availableCount > 0) {
    status = 'available';
  } else if (occupiedCount > 0) {
    status = 'occupied';
  } else if (outOfServiceCount > 0) {
    status = 'out_of_service';
  }

  return {
    status,
    availableCount,
    occupiedCount,
    outOfServiceCount,
    knownCount,
    staleCount,
    totalCount: Math.max(station.pointCount, station.pdcIds.length),
    latestTimestamp: latestFreshTimestamp ?? latestAnyTimestamp,
  };
}

export function formatRelativeTimestamp(
  iso: string | null | undefined,
  nowMs = Date.now()
): string {
  const normalized = normalizeIsoTimestamp(iso);
  if (!normalized) return 'Horodatage inconnu';
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) return 'Horodatage inconnu';

  const diffMin = Math.round((nowMs - ms) / 60000);
  if (diffMin < 1) return "à l'instant";
  if (diffMin < 60) return `il y a ${diffMin} min`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `il y a ${diffHours} h`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays === 1) return 'hier';
  return `il y a ${diffDays} j`;
}
