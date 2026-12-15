import { OcpiTariffEvaluation, OcpiTimeSlot } from '../types/charging';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';

const QC_OCPI_TARIFFS_URL =
  'https://tabular-api.data.gouv.fr/api/resources/95b787a1-3c50-4bad-a51c-fa90ccc6661c/data/';

const OCPI_CACHE_TTL_MS = 30 * 60 * 1000;
const PAGE_SIZE = 200;
const MAX_OCPI_PAGES = 60;
const BATCH_SIZE = 8;

interface OcpiPriceComponent {
  type?: string;
  price?: number;
  vat?: number;
}

interface OcpiRestrictions {
  start_time?: string;
  end_time?: string;
  day_of_week?: string[];
  min_duration?: number;
  max_duration?: number;
}

interface OcpiElement {
  restrictions?: OcpiRestrictions;
  price_components?: OcpiPriceComponent[];
}

export interface OcpiRawTariff {
  id?: string;
  party_id?: string;
  currency?: string;
  tax_included?: string;
  last_updated?: string;
  tariff_alt_url?: string;
  elements?: OcpiElement[];
}

interface RawTabularOcpiRow {
  raw?: OcpiRawTariff | null;
  start?: string | null;
  end?: string | null;
  id_pdc_itinerance?: string[] | null;
}

const WEEKDAYS = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

let cachedIndex: { ts: number; data: Record<string, OcpiTariffEvaluation> } | null = null;
let inflightPromise: Promise<Record<string, OcpiTariffEvaluation>> | null = null;

function parseHhMmToMinutes(hhmmss: string, isEnd: boolean): number | null {
  const match = hhmmss.trim().match(/^(\d{2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  const total = h * 60 + m;
  if (isEnd && total === 0) return 1440;
  return total;
}

export function formatMinutesFr(totalMin: number): string {
  const normalized = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  const hh = String(h).padStart(2, '0');
  return m === 0 ? `${hh}h` : `${hh}h${String(m).padStart(2, '0')}`;
}

function slotMatchesDay(days: string[] | undefined, todayName: string): boolean {
  return !days || days.length === 0 || days.includes(todayName);
}

function slotMatchesMinutes(startMin: number, endMin: number, nowMin: number): boolean {
  if (startMin <= endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  return nowMin >= startMin || nowMin < endMin;
}

function sameDaysList(a: string[] | undefined, b: string[] | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((val, idx) => val === b[idx]);
}

function toTtcPrice(price: number, vat: number | undefined, taxIncluded: string | undefined): number {
  const alreadyTtc = (taxIncluded || '').toUpperCase() === 'YES';
  const ttc =
    !alreadyTtc && typeof vat === 'number' && Number.isFinite(vat) && vat > 0
      ? price * (1 + vat / 100)
      : price;
  return Math.round(ttc * 1000) / 1000;
}

export function findActiveAndNextSlot(
  timeSlots: OcpiTimeSlot[] | undefined,
  fallbackPricePerKwh: number | null,
  nowDate = new Date()
): {
  pricePerKwh: number | null;
  activeSlot: OcpiTimeSlot | null;
  nextCheaperSlot: OcpiTimeSlot | null;
} {
  const slots = timeSlots ?? [];
  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  const todayName = WEEKDAYS[nowDate.getDay()];

  const activeSlot =
    slots.find(
      (slot) =>
        slotMatchesDay(slot.days, todayName) &&
        slotMatchesMinutes(slot.startMin, slot.endMin, nowMin)
    ) ?? null;

  const pricePerKwh = activeSlot?.pricePerKwh ?? fallbackPricePerKwh;
  if (pricePerKwh === null || slots.length <= 1) {
    return { pricePerKwh, activeSlot, nextCheaperSlot: null };
  }

  let nextCheaperSlot: OcpiTimeSlot | null = null;
  let bestWaitMin = Infinity;

  for (const slot of slots) {
    if (!slotMatchesDay(slot.days, todayName)) continue;
    if (slot === activeSlot) continue;
    if (slot.pricePerKwh >= pricePerKwh - 0.0005) continue;

    let waitMin = (slot.startMin - nowMin + 1440) % 1440;
    if (waitMin === 0) waitMin = 1440;
    if (waitMin < bestWaitMin) {
      bestWaitMin = waitMin;
      nextCheaperSlot = slot;
    }
  }

  return { pricePerKwh, activeSlot, nextCheaperSlot };
}

export function resolveActiveOcpiPrice(
  ev: OcpiTariffEvaluation,
  nowDate = new Date()
): {
  pricePerKwh: number;
  activeSlot: OcpiTimeSlot | null;
  nextCheaperSlot: OcpiTimeSlot | null;
} {
  const resolved = findActiveAndNextSlot(
    ev.timeSlots,
    ev.fallbackPricePerKwh ?? ev.currentPricePerKwh,
    nowDate
  );
  return {
    pricePerKwh: resolved.pricePerKwh ?? ev.currentPricePerKwh,
    activeSlot: resolved.activeSlot,
    nextCheaperSlot: resolved.nextCheaperSlot,
  };
}

export function evaluateOcpiRawTariff(
  raw: OcpiRawTariff | null | undefined,
  nowDate = new Date()
): OcpiTariffEvaluation | null {
  if (!raw || !Array.isArray(raw.elements) || raw.elements.length === 0) return null;
  if (raw.currency && raw.currency.toUpperCase() !== 'EUR') return null;

  const todayName = WEEKDAYS[nowDate.getDay()];
  const rawSlots: OcpiTimeSlot[] = [];
  let fallbackPricePerKwh: number | null = null;
  let flatFeeEur: number | null = null;
  let hasTimeOfDay = false;
  const allEnergyPrices: number[] = [];

  for (const el of raw.elements) {
    if (!Array.isArray(el.price_components)) continue;
    const hasWindow = Boolean(el.restrictions?.start_time && el.restrictions?.end_time);
    if (hasWindow) hasTimeOfDay = true;

    const energyComp = el.price_components.find(
      (c) => c.type === 'ENERGY' && typeof c.price === 'number' && Number.isFinite(c.price)
    );
    if (energyComp && typeof energyComp.price === 'number') {
      const ttc = toTtcPrice(energyComp.price, energyComp.vat, raw.tax_included);
      // Treat 0 or negative OCPI ENERGY prices as absent/unknown (never free)
      if (ttc > 0 && ttc <= 3) {
        allEnergyPrices.push(ttc);

        if (hasWindow && el.restrictions?.start_time && el.restrictions?.end_time) {
          const startMin = parseHhMmToMinutes(el.restrictions.start_time, false);
          const endMin = parseHhMmToMinutes(el.restrictions.end_time, true);
          const rawDays = Array.isArray(el.restrictions.day_of_week)
            ? el.restrictions.day_of_week.map((d) => d.toUpperCase()).sort()
            : undefined;
          const days = rawDays && rawDays.length > 0 && rawDays.length < 7 ? rawDays : undefined;

          if (startMin !== null && endMin !== null && slotMatchesDay(days, todayName)) {
            rawSlots.push({
              startMin,
              endMin,
              startLabel: formatMinutesFr(startMin),
              endLabel: formatMinutesFr(endMin),
              pricePerKwh: ttc,
              ...(days ? { days } : {}),
            });
          }
        } else if (fallbackPricePerKwh === null) {
          fallbackPricePerKwh = ttc;
        }
      }
    }

    const flatComp = el.price_components.find(
      (c) => c.type === 'FLAT' && typeof c.price === 'number' && Number.isFinite(c.price)
    );
    if (flatComp && typeof flatComp.price === 'number' && flatFeeEur === null) {
      const flatTtc = toTtcPrice(flatComp.price, flatComp.vat, raw.tax_included);
      if (flatTtc > 0) flatFeeEur = Math.round(flatTtc * 100) / 100;
    }
  }

  rawSlots.sort((a, b) => a.startMin - b.startMin);
  const mergedSlots: OcpiTimeSlot[] = [];
  for (const slot of rawSlots) {
    const prev = mergedSlots[mergedSlots.length - 1];
    if (
      prev &&
      prev.endMin === slot.startMin &&
      Math.abs(prev.pricePerKwh - slot.pricePerKwh) < 0.0005 &&
      sameDaysList(prev.days, slot.days)
    ) {
      prev.endMin = slot.endMin;
      prev.endLabel = slot.endLabel;
    } else {
      mergedSlots.push({ ...slot });
    }
  }

  const slotResolution = findActiveAndNextSlot(
    mergedSlots,
    fallbackPricePerKwh,
    nowDate
  );
  const chosen =
    slotResolution.pricePerKwh ?? fallbackPricePerKwh ?? allEnergyPrices[0] ?? null;
  if (chosen === null || chosen <= 0) return null;

  const rangeSource =
    mergedSlots.length > 0
      ? mergedSlots.map((s) => s.pricePerKwh)
      : allEnergyPrices;

  return {
    currentPricePerKwh: chosen,
    minPricePerKwh: rangeSource.length > 0 ? Math.min(...rangeSource) : chosen,
    maxPricePerKwh: rangeSource.length > 0 ? Math.max(...rangeSource) : chosen,
    fallbackPricePerKwh,
    flatFeeEur,
    hasTimeOfDay,
    ...(mergedSlots.length > 0 ? { timeSlots: mergedSlots } : {}),
    partyId: raw.party_id || '',
    tariffUrl: raw.tariff_alt_url || null,
    updatedAt: raw.last_updated || null,
  };
}

function isRowExpired(endStr: string | null | undefined, nowMs: number): boolean {
  if (!endStr) return false;
  const iso = endStr.trim().replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/, '$1T$2');
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms < nowMs;
}

async function fetchOcpiPage(
  page: number,
  signal?: AbortSignal
): Promise<{ rows: RawTabularOcpiRow[]; total: number }> {
  const url = `${QC_OCPI_TARIFFS_URL}?page_size=${PAGE_SIZE}&page=${page}`;
  try {
    const res = await fetchWithTimeout(url, { signal, timeoutMs: 10000 });
    if (!res.ok) {
      throw new Error(`Tarifs horaires OCPI indisponibles (${res.status}).`);
    }
    const json = (await res.json()) as {
      data?: RawTabularOcpiRow[];
      meta?: { total?: number };
    };
    return {
      rows: Array.isArray(json.data) ? json.data : [],
      total: typeof json.meta?.total === 'number' ? json.meta.total : 0,
    };
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    throw new Error('Tarifs horaires OCPI indisponibles pour le moment.');
  }
}

export async function fetchOcpiTariffIndex(
  signal?: AbortSignal,
  bypassCache = false
): Promise<Record<string, OcpiTariffEvaluation>> {
  const nowMs = Date.now();
  if (!bypassCache && cachedIndex && nowMs - cachedIndex.ts < OCPI_CACHE_TTL_MS) {
    return cachedIndex.data;
  }

  if (!bypassCache && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const first = await fetchOcpiPage(1, signal);
      const totalPages = Math.min(
        MAX_OCPI_PAGES,
        Math.max(1, Math.ceil((first.total || first.rows.length) / PAGE_SIZE))
      );

      const allRows: RawTabularOcpiRow[] = [...first.rows];
      for (let startPage = 2; startPage <= totalPages; startPage += BATCH_SIZE) {
        if (signal?.aborted) break;
        const batchPages: number[] = [];
        const endPage = Math.min(totalPages, startPage + BATCH_SIZE - 1);
        for (let p = startPage; p <= endPage; p++) {
          batchPages.push(p);
        }
        const settled = await Promise.allSettled(
          batchPages.map((p) => fetchOcpiPage(p, signal))
        );
        for (const outcome of settled) {
          if (outcome.status === 'fulfilled') {
            allRows.push(...outcome.value.rows);
          }
        }
      }

      const nowDate = new Date();
      const nowEpoch = nowDate.getTime();
      const index: Record<string, OcpiTariffEvaluation> = {};

      for (const row of allRows) {
        if (isRowExpired(row.end, nowEpoch)) continue;
        if (!Array.isArray(row.id_pdc_itinerance) || row.id_pdc_itinerance.length === 0) {
          continue;
        }
        const evaluated = evaluateOcpiRawTariff(row.raw, nowDate);
        if (!evaluated) continue;

        for (const rawId of row.id_pdc_itinerance) {
          const id = typeof rawId === 'string' ? rawId.trim() : '';
          if (!id) continue;
          const prev = index[id];
          if (
            !prev ||
            (evaluated.updatedAt && (!prev.updatedAt || evaluated.updatedAt > prev.updatedAt))
          ) {
            index[id] = evaluated;
          }
        }
      }

      cachedIndex = { ts: Date.now(), data: index };
      return index;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}
