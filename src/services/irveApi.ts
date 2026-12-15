import {
  ChargingStation,
  ConnectorType,
  DrivingRoute,
  OcpiTariffEvaluation,
  PowerMode,
  PowerPriceTier,
  RawIrveRecord,
  ResolvedPrice,
  UserPriceOverride,
} from '../types/charging';
import {
  computeEffectiveSubscriptionPrice,
  matchActiveSubscription,
} from '../data/networkTariffs';
import {
  formatPriceKwh,
  getPriceTier,
  isTruthyIrve,
  normalizePowerKw,
  parseIrveTariff,
} from '../utils/tariffParser';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';
import { projectStationOntoRoute, sampleRouteQueryCenters } from './routeApi';
import { findActiveAndNextSlot, resolveActiveOcpiPrice } from './ocpiTariffApi';
import {
  cleanStationAddress,
  extractStreetKey,
  fixMojibake,
  formatHoraires,
  formatReadableStationName,
  isPostalGeoPlausible,
  isRawTechnicalName,
  isTestStationRecord,
  normalizeAddressKey,
  normalizeFrenchPostalCode,
  normalizeNameKey,
  stripRoamingOperatorSuffix,
  toFrenchTitleCase,
} from '../utils/textFormat';

const DATAGOUV_STATIC_IRVE_URL =
  'https://tabular-api.data.gouv.fr/api/resources/4ca78c71-4ea4-475d-bd3a-d4aef88f7bf8/data/';

const ODRE_EXPORTS_URL =
  'https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/bornes-irve/exports/json';

const SELECT_FIELDS = [
  'id_station_itinerance',
  'id_station_local',
  'id_pdc_itinerance',
  'nom_station',
  'nom_operateur',
  'nom_enseigne',
  'adresse_station',
  'consolidated_commune',
  'consolidated_code_postal',
  'consolidated_latitude',
  'consolidated_longitude',
  'puissance_nominale',
  'tarification',
  'gratuit',
  'paiement_cb',
  'paiement_acte',
  'prise_type_combo_ccs',
  'prise_type_2',
  'prise_type_chademo',
  'prise_type_ef',
  'horaires',
  'condition_acces',
  'date_maj',
].join(',');

const CACHE_TTL_MS = 5 * 60 * 1000;
const SESSION_CACHE_PREFIX = 'voltpulse_irve_cache_v12_';

interface CacheEntry {
  timestamp: number;
  stations: ChargingStation[];
}

const memoryCache = new Map<string, CacheEntry>();

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function extractCity(rec: RawIrveRecord): string {
  if (rec.consolidated_commune && rec.consolidated_commune.trim()) {
    return toFrenchTitleCase(fixMojibake(rec.consolidated_commune.trim()));
  }
  const addr = fixMojibake(rec.adresse_station || '');
  const match = addr.match(/\b\d{5}\s+([A-Za-zÀ-ÿ'’\- ]{2,})/);
  if (match) return toFrenchTitleCase(match[1].trim());
  const stationName = fixMojibake(rec.nom_station || '').trim();
  const nameCityMatch = stationName.match(
    /^([A-ZÀ-Ÿ][A-Za-zÀ-ÿ'’\- ]{1,35}),\s*France\b/i
  );
  if (nameCityMatch) return toFrenchTitleCase(nameCityMatch[1].trim());
  return '';
}

export function normalizeStationBrand(
  rawBrand: string,
  operator: string,
  name: string,
  pdcIds: string[]
): string {
  const cleanBrand = stripRoamingOperatorSuffix(fixMojibake(rawBrand));
  const cleanOp = stripRoamingOperatorSuffix(fixMojibake(operator));
  const cleanName = fixMojibake(name).trim();

  if (
    pdcIds.some((id) => id.toUpperCase().startsWith('FRIZF')) ||
    /izivia\s*fast/i.test(cleanBrand) ||
    /izivia\s*fast/i.test(cleanName)
  ) {
    return 'IZIVIA Fast';
  }
  if (
    pdcIds.some((id) => id.toUpperCase().startsWith('FRIEN')) ||
    /iecharge/i.test(cleanBrand) ||
    /iecharge/i.test(cleanOp) ||
    /iecharge/i.test(cleanName)
  ) {
    return 'IECharge';
  }
  if (/^electra$/i.test(cleanOp) || /^electra\b/i.test(cleanBrand)) {
    return 'ELECTRA';
  }
  if (/ionity/i.test(cleanBrand) || /ionity/i.test(cleanOp)) {
    return 'IONITY';
  }
  if (/carrefour/i.test(cleanBrand) || /carrefour/i.test(cleanName)) {
    return 'Carrefour Énergies';
  }
  if (/^tesla/i.test(cleanOp) || /tesla\s+supercharger/i.test(cleanBrand)) {
    return 'Tesla';
  }
  if (/power\s*dot/i.test(cleanBrand) || /power\s*dot/i.test(cleanOp)) {
    return 'Powerdot';
  }
  if (/qwello/i.test(cleanBrand) || /qwello/i.test(cleanOp) || /qwello/i.test(cleanName)) {
    return 'Qwello';
  }
  if (/e-?totem/i.test(cleanBrand) || /e-?totem/i.test(cleanOp)) {
    return 'E-Totem';
  }
  if (/^50five\b/i.test(cleanBrand) || /^50five\b/i.test(cleanOp)) {
    return '50five';
  }
  if (/total\s*energ/i.test(cleanBrand) || /total\s*energ/i.test(cleanOp)) {
    return 'TotalEnergies';
  }
  const isSiteCodeBrand = (val: string): boolean =>
    /^(?:[A-Za-z]+[-_])?[A-Za-z]{2,4}\d{2,4}(?:\s*[-–]|$)/i.test(val) ||
    /^[A-Z]{2}\*/i.test(val);
  if (
    cleanBrand &&
    !/^\d+$/.test(cleanBrand) &&
    !isRawTechnicalName(cleanBrand) &&
    !isSiteCodeBrand(cleanBrand)
  ) {
    return cleanBrand;
  }
  if (cleanOp && !isRawTechnicalName(cleanOp) && !isSiteCodeBrand(cleanOp)) {
    return cleanOp;
  }
  return 'Réseau indépendant';
}

export function isRestrictedPrivateAccess(
  station: Pick<ChargingStation, 'conditionAcces' | 'paymentCb' | 'paymentActe'> & {
    name?: string;
  }
): boolean {
  const combined = `${station.conditionAcces || ''} ${station.name || ''}`;
  if (
    /collaborateur|salari[ée]|employ[ée]|r[eé]serv[eé]\s+au\s+personnel|flotte\s+interne|usage\s+interne/i.test(
      combined
    )
  ) {
    return true;
  }
  const access = station.conditionAcces || '';
  if (!/r[eé]serv[eé]|priv[eé]/i.test(access)) return false;
  // QualiCharge national IRVE tags many open pay-as-you-go hubs (Electra, IONITY, Shell)
  // as "Accès réservé" even though they accept public CB / ad-hoc payment.
  if (station.paymentCb || station.paymentActe) return false;
  return true;
}

function collectConnectors(rec: RawIrveRecord): ConnectorType[] {
  const list: ConnectorType[] = [];
  if (isTruthyIrve(rec.prise_type_combo_ccs)) list.push('CCS');
  if (isTruthyIrve(rec.prise_type_2)) list.push('Type 2');
  if (isTruthyIrve(rec.prise_type_chademo)) list.push('CHAdeMO');
  if (isTruthyIrve(rec.prise_type_ef)) list.push('EF');
  return list;
}

function pickPrimaryResolvedPrice(tiers: PowerPriceTier[]): ResolvedPrice {
  const hasFastTier = tiers.some((t) => t.powerKw >= 50);
  const pool = hasFastTier ? tiers.filter((t) => t.powerKw >= 50) : tiers;
  const sortKnown = (list: PowerPriceTier[]) =>
    list
      .filter((t) => t.resolvedPrice.pricePerKwh !== null)
      .sort((a, b) => {
        const pa = a.resolvedPrice.pricePerKwh ?? 999;
        const pb = b.resolvedPrice.pricePerKwh ?? 999;
        if (pa !== pb) return pa - pb;
        return b.powerKw - a.powerKw;
      });
  const known = sortKnown(pool);
  if (known.length > 0) return known[0].resolvedPrice;
  if (hasFastTier) {
    const anyKnown = sortKnown(tiers);
    if (anyKnown.length > 0) return anyKnown[0].resolvedPrice;
  }
  const sortedByPower = [...tiers].sort((a, b) => b.powerKw - a.powerKw);
  return sortedByPower[0].resolvedPrice;
}

const GENERIC_OR_CPO_BRAND_KEYS = new Set([
  'reseau independant',
  'evbox',
  'allego',
  'greenflux',
  'freshmile',
  'virta',
  'e-flux',
  'chargepoint',
  'izivia',
  '50five',
  'spie',
  'bouygues',
  'sodetrel',
  'alize',
  'e-totem',
  'sigerly',
  'ouest charge',
  'westcharge',
]);

function isGenericOrCpoBrandKey(brandKey: string): boolean {
  if (!brandKey) return true;
  if (GENERIC_OR_CPO_BRAND_KEYS.has(brandKey)) return true;
  for (const k of GENERIC_OR_CPO_BRAND_KEYS) {
    if (brandKey.startsWith(`${k} `) || brandKey.includes(` ${k}`)) return true;
  }
  return false;
}

export function aggregateIrveRecords(
  records: RawIrveRecord[],
  centerLat: number,
  centerLon: number,
  radiusKm: number
): ChargingStation[] {
  interface SiteCluster {
    stationIds: Set<string>;
    primaryId: string;
    lat: number;
    lon: number;
    brandKey: string;
    addrKey: string;
    streetKey: string;
    nameKey: string;
    rows: RawIrveRecord[];
  }

  const clusters: SiteCluster[] = [];

  for (const rec of records) {
    if (isTestStationRecord(rec)) continue;

    const lat = rec.consolidated_latitude;
    const lon = rec.consolidated_longitude;
    if (
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon)
    ) {
      continue;
    }

    // Enforce strict orthodromic radius limit
    const recDistanceKm = haversineKm(centerLat, centerLon, lat, lon);
    if (recDistanceKm > radiusKm) continue;

    // Reject records whose postal code/address belongs to another department (> 180 km away, e.g. 82370 at Mionnay)
    if (
      !isPostalGeoPlausible(
        `${rec.consolidated_code_postal || ''} ${rec.adresse_station || ''}`,
        lat,
        lon
      )
    ) {
      continue;
    }

    const explicitId =
      rec.id_station_itinerance?.trim() || rec.id_station_local?.trim() || '';
    const city = extractCity(rec);
    const cleanedAddr = cleanStationAddress(rec.adresse_station, city);
    const addrKey = normalizeAddressKey(cleanedAddr, city);
    const streetKey = extractStreetKey(cleanedAddr);

    const pdcId = (rec.id_pdc_itinerance || '').trim();
    const recBrand = normalizeStationBrand(
      (rec.nom_enseigne || '').trim(),
      (rec.nom_operateur || '').trim(),
      (rec.nom_station || '').trim(),
      pdcId ? [pdcId] : []
    );
    const brandKey = recBrand
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const rawStationTitle = (rec.nom_station || '').trim();
    const nameKey =
      rawStationTitle && !isRawTechnicalName(rawStationTitle)
        ? normalizeNameKey(
            formatReadableStationName(rawStationTitle, recBrand, '', '')
          )
        : '';

    const isCompatibleBrand = (b1: string, b2: string): boolean =>
      b1 === b2 || isGenericOrCpoBrandKey(b1) || isGenericOrCpoBrandKey(b2);

    let matched: SiteCluster | undefined;
    for (const c of clusters) {
      if (explicitId && c.stationIds.has(explicitId)) {
        matched = c;
        break;
      }
      const distBetween = haversineKm(c.lat, c.lon, lat, lon);
      if (
        brandKey &&
        brandKey !== 'reseau independant' &&
        c.brandKey === brandKey &&
        distBetween <= 0.22
      ) {
        matched = c;
        break;
      }
      if (
        nameKey.length >= 8 &&
        c.nameKey === nameKey &&
        distBetween <= 0.25 &&
        (isCompatibleBrand(c.brandKey, brandKey) || (!c.brandKey && !brandKey))
      ) {
        matched = c;
        break;
      }
      if (
        isCompatibleBrand(c.brandKey, brandKey) &&
        ((addrKey.length >= 6 && c.addrKey === addrKey) ||
          (streetKey.length >= 8 && c.streetKey === streetKey)) &&
        distBetween <= 0.22
      ) {
        matched = c;
        break;
      }
      if (distBetween <= 0.035 && (c.brandKey === brandKey || c.addrKey === addrKey)) {
        matched = c;
        break;
      }
    }

    if (matched) {
      matched.rows.push(rec);
      if (explicitId) matched.stationIds.add(explicitId);
      if (!matched.addrKey && addrKey.length >= 6) matched.addrKey = addrKey;
      if (!matched.streetKey && streetKey.length >= 8) matched.streetKey = streetKey;
      if (!matched.nameKey && nameKey.length >= 8) matched.nameKey = nameKey;
    } else {
      const primaryId =
        explicitId ||
        `${(rec.nom_station || recBrand || 'station').trim()}_${lat.toFixed(4)}_${lon.toFixed(4)}`;
      clusters.push({
        stationIds: new Set(explicitId ? [explicitId] : []),
        primaryId,
        lat,
        lon,
        brandKey,
        addrKey,
        streetKey,
        nameKey,
        rows: [rec],
      });
    }
  }

  const stations: ChargingStation[] = [];

  for (const cluster of clusters) {
    const rows = cluster.rows;
    const first = rows[0];
    const stationId = cluster.primaryId;
    const lat = cluster.lat;
    const lon = cluster.lon;
    const distanceKm = haversineKm(centerLat, centerLon, lat, lon);

    const rowPdcIds = rows
      .map((r) => (r.id_pdc_itinerance || '').trim())
      .filter((id) => id.length > 0);

    // Pick best brand & operator across merged site rows (prefer public brand over CPO/generic brands)
    const candidateBrands = rows.map((r) =>
      normalizeStationBrand(
        (r.nom_enseigne || '').trim(),
        (r.nom_operateur || '').trim(),
        (r.nom_station || '').trim(),
        rowPdcIds
      )
    );
    const brand =
      candidateBrands.find((b) => {
        const key = b
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .trim();
        return b !== 'Réseau indépendant' && !isGenericOrCpoBrandKey(key);
      }) ||
      candidateBrands.find((b) => b !== 'Réseau indépendant') ||
      candidateBrands[0] ||
      'Réseau indépendant';

    const rawOps = rows
      .map((r) => stripRoamingOperatorSuffix(fixMojibake(r.nom_operateur || '')).trim())
      .filter(Boolean);
    const operator = rawOps.find((op) => !isRawTechnicalName(op)) || brand;

    const city = rows.map((r) => extractCity(r)).find((c) => c.length > 0) || '';
    const postalCode =
      rows.map((r) => normalizeFrenchPostalCode(r.consolidated_code_postal)).find((p) => p.length === 5) ||
      '';
    const cleanedAddresses = rows
      .map((r) => cleanStationAddress(r.adresse_station, city))
      .filter((a) => a.length > 0);
    let address = cleanedAddresses.sort((a, b) => b.length - a.length)[0] || '';
    if (!address && (postalCode || city)) {
      address = [postalCode, city].filter(Boolean).join(' ');
    } else if (address && city && !address.toLowerCase().includes(city.toLowerCase())) {
      const citySuffix = [postalCode, city].filter(Boolean).join(' ');
      address = `${address}, ${citySuffix}`;
    }

    const formattedNames = rows
      .map((r) => (r.nom_station || '').trim())
      .filter((n) => n.length > 0 && !isRawTechnicalName(n))
      .map((n) => formatReadableStationName(n, brand, address, city));
    const name =
      formattedNames[0] || formatReadableStationName('', brand, address, city);

    const allConnectors = new Set<ConnectorType>();
    const pdcIdSet = new Set<string>();
    let paymentCb = false;
    let paymentActe = false;
    let isFree = false;
    let latestDateMaj: string | null = null;
    let rawTariffSample: string | null = null;
    let tariffUrlSample: string | null = null;
    const rawHoraires = rows.map((r) => (r.horaires || '').trim()).find(Boolean) || '';
    const horaires = formatHoraires(rawHoraires);
    const conditionAcces = fixMojibake((first.condition_acces || '').trim());

    const tierBuckets = new Map<
      number,
      {
        powerKw: number;
        pointCount: number;
        connectors: Set<ConnectorType>;
        pdcIds: Set<string>;
        rawTariff: string | null;
        anyFree: boolean;
      }
    >();

    for (const r of rows) {
      const kw = normalizePowerKw(r.puissance_nominale);
      const roundedKw = kw > 0 ? Math.round(kw) : 0;
      const conns = collectConnectors(r);
      conns.forEach((c) => allConnectors.add(c));
      const pdcId = r.id_pdc_itinerance?.trim();
      if (pdcId) pdcIdSet.add(pdcId);

      if (isTruthyIrve(r.paiement_cb)) paymentCb = true;
      if (isTruthyIrve(r.paiement_acte)) paymentActe = true;
      const rowFree = isTruthyIrve(r.gratuit);
      if (rowFree) isFree = true;

      if (r.date_maj && (!latestDateMaj || r.date_maj > latestDateMaj)) {
        latestDateMaj = r.date_maj;
      }

      const tStr = r.tarification?.trim() || null;
      if (tStr && !rawTariffSample) rawTariffSample = tStr;

      const bucket = tierBuckets.get(roundedKw);
      if (bucket) {
        bucket.pointCount += 1;
        conns.forEach((c) => bucket.connectors.add(c));
        if (pdcId) bucket.pdcIds.add(pdcId);
        if (!bucket.rawTariff && tStr) bucket.rawTariff = tStr;
        if (rowFree) bucket.anyFree = true;
      } else {
        tierBuckets.set(roundedKw, {
          powerKw: kw,
          pointCount: 1,
          connectors: new Set(conns),
          pdcIds: new Set(pdcId ? [pdcId] : []),
          rawTariff: tStr,
          anyFree: rowFree,
        });
      }
    }

    const tiers: PowerPriceTier[] = Array.from(tierBuckets.values())
      .map((b) => {
        const resolved = parseIrveTariff(
          b.rawTariff ?? rawTariffSample,
          b.anyFree,
          b.powerKw,
          operator,
          brand
        );
        if (resolved.tariffUrl && !tariffUrlSample) {
          tariffUrlSample = resolved.tariffUrl;
        }
        return {
          powerKw: b.powerKw,
          pointCount: b.pointCount,
          connectors: Array.from(b.connectors),
          pdcIds: Array.from(b.pdcIds),
          resolvedPrice: resolved,
        };
      })
      .sort((a, b) => a.powerKw - b.powerKw);

    const resolvedPrice = pickPrimaryResolvedPrice(tiers);
    const powers = tiers.map((t) => t.powerKw).filter((p) => p > 0);
    const maxPowerKw = powers.length > 0 ? Math.max(...powers) : 0;
    const minPowerKw = powers.length > 0 ? Math.min(...powers) : 0;
    const connectors = Array.from(allConnectors);
    const is247 = /24\s*\/\s*7|24h\s*\/\s*24|00:00\s*-\s*24:00|tous les jours 24/i.test(horaires);

    stations.push({
      id: stationId,
      name,
      brand,
      operator: operator || brand || 'Opérateur inconnu',
      address,
      city,
      lat,
      lon,
      distanceKm,
      pointCount: rows.length,
      maxPowerKw,
      minPowerKw,
      connectors,
      hasCcs: connectors.includes('CCS'),
      hasType2: connectors.includes('Type 2'),
      hasChademo: connectors.includes('CHAdeMO'),
      paymentCb,
      paymentActe,
      isFree,
      is247,
      horaires,
      conditionAcces,
      dateMaj: latestDateMaj,
      rawTariff: rawTariffSample,
      tariffUrl: tariffUrlSample || resolvedPrice.tariffUrl || null,
      pdcIds: Array.from(pdcIdSet),
      tiers,
      resolvedPrice,
    });
  }

  return stations;
}

export function applyUserOverrides(
  stations: ChargingStation[],
  overrides: Record<string, UserPriceOverride>
): ChargingStation[] {
  return applyPricingLayers(stations, overrides, [], {});
}

function syncStationTiers(
  tiers: PowerPriceTier[],
  resolvedPrice: ResolvedPrice,
  overwriteAll = false
): PowerPriceTier[] {
  if (tiers.length === 1) {
    return [{ ...tiers[0], resolvedPrice }];
  }
  if (overwriteAll && tiers.length > 1) {
    return tiers.map((t) => ({ ...t, resolvedPrice }));
  }
  return tiers;
}

export function applyPricingLayers(
  stations: ChargingStation[],
  overrides: Record<string, UserPriceOverride>,
  activeSubscriptions: string[],
  ocpiIndex: Record<string, OcpiTariffEvaluation>,
  nowDate = new Date()
): ChargingStation[] {
  return stations.map((st) => {
    // 1. User verified override always wins
    const ov = overrides[st.id];
    if (ov) {
      const nextPrice: ResolvedPrice = {
        ...st.resolvedPrice,
        pricePerKwh: ov.pricePerKwh,
        source: 'user',
        sourceLabel: 'Vérifié par toi',
        tier: getPriceTier(ov.pricePerKwh, ov.pricePerKwh === 0),
        detailNote: ov.note
          ? `${ov.note} (noté le ${ov.updatedAt.slice(0, 10)})`
          : `Prix relevé localement le ${ov.updatedAt.slice(0, 10)}`,
      };
      return {
        ...st,
        resolvedPrice: nextPrice,
        tiers: syncStationTiers(st.tiers, nextPrice, true),
      };
    }

    // Check live OCPI tariff from QualiCharge.
    // For multi-power fast-DC hubs (>= 50 kW), match fast-tier PDCs first so an ancillary 22 kW AC price
    // never overrides the headline fast-DC tariff when switching from "Rapide" to "Toutes".
    const pickBestOcpiFromPool = (pool: string[]): OcpiTariffEvaluation | null => {
      let best: OcpiTariffEvaluation | null = null;
      let bestUpdatedMs = -1;
      let bestPrice = Infinity;
      for (const pdcId of pool) {
        const cand = ocpiIndex[pdcId];
        if (!cand) continue;
        const candUpdatedMs = cand.updatedAt ? Date.parse(cand.updatedAt) : 0;
        const validUpdatedMs = Number.isFinite(candUpdatedMs) ? candUpdatedMs : 0;
        const candPrice = resolveActiveOcpiPrice(cand, nowDate).pricePerKwh;
        if (!Number.isFinite(candPrice) || candPrice <= 0) continue;
        if (
          !best ||
          validUpdatedMs > bestUpdatedMs ||
          (validUpdatedMs === bestUpdatedMs && candPrice < bestPrice)
        ) {
          best = cand;
          bestUpdatedMs = validUpdatedMs;
          bestPrice = candPrice;
        }
      }
      return best;
    };

    let bestOcpi: OcpiTariffEvaluation | null = null;
    if (!st.isFree && st.pdcIds.length > 0) {
      const fastTierPdcIds =
        st.maxPowerKw >= 50
          ? st.tiers
              .filter((t) => t.powerKw >= 50)
              .flatMap((t) => t.pdcIds ?? [])
          : [];
      bestOcpi =
        (fastTierPdcIds.length > 0 ? pickBestOcpiFromPool(fastTierPdcIds) : null) ??
        pickBestOcpiFromPool(st.pdcIds);
    }

    let basePrice = st.resolvedPrice;
    let updatedByTimeRule = false;
    if (bestOcpi) {
      const live = resolveActiveOcpiPrice(bestOcpi, nowDate);
      if (Number.isFinite(live.pricePerKwh) && live.pricePerKwh > 0) {
        const slotPrefix = live.activeSlot
          ? `Tarif horaire OCPI (${live.activeSlot.startLabel}–${live.activeSlot.endLabel})`
          : bestOcpi.hasTimeOfDay
          ? 'Tarif horaire OCPI en direct'
          : 'Tarif OCPI QualiCharge en direct';
        const rangePart =
          bestOcpi.hasTimeOfDay &&
          bestOcpi.minPricePerKwh !== null &&
          bestOcpi.maxPricePerKwh !== null &&
          bestOcpi.minPricePerKwh !== bestOcpi.maxPricePerKwh
            ? ` · plage ${formatPriceKwh(bestOcpi.minPricePerKwh)}–${formatPriceKwh(
                bestOcpi.maxPricePerKwh
              )}/kWh`
            : '';
        const nextPart = live.nextCheaperSlot
          ? ` · ${formatPriceKwh(live.nextCheaperSlot.pricePerKwh)} dès ${live.nextCheaperSlot.startLabel}`
          : '';
        const flatNote = bestOcpi.flatFeeEur
          ? ` · + ${formatPriceKwh(bestOcpi.flatFeeEur)} frais session`
          : '';

        basePrice = {
          ...basePrice,
          pricePerKwh: live.pricePerKwh,
          fixedFeeEur: bestOcpi.flatFeeEur,
          source: 'ocpi',
          sourceLabel: bestOcpi.hasTimeOfDay ? 'OCPI horaire' : 'OCPI direct',
          tier: getPriceTier(live.pricePerKwh, false),
          detailNote: slotPrefix + rangePart + nextPart + flatNote,
          tariffUrl: bestOcpi.tariffUrl || basePrice.tariffUrl,
          ...(bestOcpi.timeSlots ? { timeSlots: bestOcpi.timeSlots } : {}),
        };
      }
    } else if (
      basePrice.source === 'network' &&
      basePrice.timeSlots &&
      basePrice.timeSlots.length > 1
    ) {
      const slotRes = findActiveAndNextSlot(
        basePrice.timeSlots,
        basePrice.pricePerKwh,
        nowDate
      );
      if (slotRes.pricePerKwh !== null && slotRes.pricePerKwh > 0) {
        basePrice = {
          ...basePrice,
          pricePerKwh: slotRes.pricePerKwh,
          tier: getPriceTier(slotRes.pricePerKwh, false),
        };
        updatedByTimeRule = true;
      }
    }

    // Defensive guard: never treat an unconfirmed <= 0 price as free
    if (
      !st.isFree &&
      basePrice.tier !== 'free' &&
      basePrice.pricePerKwh !== null &&
      (!Number.isFinite(basePrice.pricePerKwh) || basePrice.pricePerKwh <= 0)
    ) {
      basePrice = {
        ...basePrice,
        pricePerKwh: null,
        source: 'unknown',
        sourceLabel: 'Prix inconnu',
        tier: 'unknown',
      };
      updatedByTimeRule = true;
    }

    // 2. Active subscription beats OCPI / IRVE / network when cheaper (or when price unknown)
    const sub = matchActiveSubscription(st.brand, st.operator, activeSubscriptions);
    const effectiveSubPrice = sub
      ? computeEffectiveSubscriptionPrice(sub, basePrice.pricePerKwh)
      : null;
    if (
      sub &&
      effectiveSubPrice !== null &&
      (basePrice.pricePerKwh === null || effectiveSubPrice < basePrice.pricePerKwh)
    ) {
      const nextPrice: ResolvedPrice = {
        ...basePrice,
        pricePerKwh: effectiveSubPrice,
        source: 'subscription',
        sourceLabel: `Abo ${sub.name.split(' ')[0]}`,
        tier: getPriceTier(effectiveSubPrice),
        detailNote: `${sub.note} (abonnement actif)`,
        subscriptionPlanId: sub.id,
        subscriptionMonthlyEur: sub.monthlyPriceEur,
        subscriptionMonthlyLabel: sub.monthlyLabel,
        publicPricePerKwh: basePrice.pricePerKwh ?? sub.referencePublicPerKwh,
      };
      return {
        ...st,
        resolvedPrice: nextPrice,
        tiers: syncStationTiers(st.tiers, nextPrice),
      };
    }

    if (bestOcpi || updatedByTimeRule) {
      return {
        ...st,
        resolvedPrice: basePrice,
        tiers: syncStationTiers(st.tiers, basePrice),
      };
    }

    return st;
  });
}

function computeBbox(lat: number, lon: number, radiusKm: number) {
  const latDelta = radiusKm / 111;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lonDelta = radiusKm / (111 * cosLat);

  return {
    minLat: (lat - latDelta).toFixed(5),
    maxLat: (lat + latDelta).toFixed(5),
    minLon: (lon - lonDelta).toFixed(5),
    maxLon: (lon + lonDelta).toFixed(5),
  };
}

function buildWhereClause(
  lat: number,
  lon: number,
  radiusKm: number,
  powerMode: PowerMode
): string {
  const { minLat, maxLat, minLon, maxLon } = computeBbox(lat, lon, radiusKm);

  const clauses = [
    `consolidated_latitude >= ${minLat}`,
    `consolidated_latitude <= ${maxLat}`,
    `consolidated_longitude >= ${minLon}`,
    `consolidated_longitude <= ${maxLon}`,
  ];

  // CRITICAL: ODRÉ stores mixed-case booleans ('true', 'True', 'TRUE', '1')
  if (powerMode === 'ccs50') {
    clauses.push('puissance_nominale >= 24');
  } else if (powerMode === 'ccs150') {
    clauses.push('puissance_nominale >= 150');
  } else if (powerMode === 'ac') {
    clauses.push('puissance_nominale < 24');
    clauses.push("prise_type_2 in ('true','True','TRUE','1')");
  }

  return clauses.join(' AND ');
}

async function fetchDatagouvStaticPage(
  baseParams: URLSearchParams,
  page: number,
  signal?: AbortSignal
): Promise<{ rows: RawIrveRecord[]; total: number }> {
  const params = new URLSearchParams(baseParams);
  params.set('page', String(page));
  const res = await fetchWithTimeout(`${DATAGOUV_STATIC_IRVE_URL}?${params.toString()}`, {
    signal,
    timeoutMs: 10000,
  });
  if (!res.ok) {
    throw new Error(`Erreur API IRVE data.gouv (${res.status})`);
  }
  const payload = (await res.json()) as {
    data?: RawIrveRecord[];
    meta?: { total?: number };
  };
  return {
    rows: Array.isArray(payload.data) ? payload.data : [],
    total: typeof payload.meta?.total === 'number' ? payload.meta.total : 0,
  };
}

async function fetchDatagouvStaticRows(
  lat: number,
  lon: number,
  radiusKm: number,
  powerMode: PowerMode,
  signal?: AbortSignal
): Promise<{ rows: RawIrveRecord[]; truncated: boolean }> {
  const { minLat, maxLat, minLon, maxLon } = computeBbox(lat, lon, radiusKm);
  const params = new URLSearchParams({
    consolidated_latitude__greater: minLat,
    consolidated_latitude__less: maxLat,
    consolidated_longitude__greater: minLon,
    consolidated_longitude__less: maxLon,
    page_size: '200',
  });

  if (powerMode === 'ccs50') {
    params.set('puissance_nominale__greater', '23.9');
  } else if (powerMode === 'ccs150') {
    params.set('puissance_nominale__greater', '149.9');
  } else if (powerMode === 'ac') {
    params.set('puissance_nominale__less', '23.9');
    params.set('prise_type_2__exact', 'true');
  }

  const first = await fetchDatagouvStaticPage(params, 1, signal);
  const totalPages = Math.min(
    8,
    Math.max(1, Math.ceil((first.total || first.rows.length) / 200))
  );

  const rows: RawIrveRecord[] = [...first.rows];
  for (let start = 2; start <= totalPages; start += 4) {
    if (signal?.aborted) break;
    const batchPages: number[] = [];
    const end = Math.min(totalPages, start + 3);
    for (let p = start; p <= end; p++) batchPages.push(p);
    const settled = await Promise.allSettled(
      batchPages.map((p) => fetchDatagouvStaticPage(params, p, signal))
    );
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        rows.push(...outcome.value.rows);
      }
    }
  }

  return {
    rows,
    truncated: first.total > 1600,
  };
}

function getCacheKey(lat: number, lon: number, radiusKm: number, powerMode: PowerMode): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}_${radiusKm}_${powerMode}`;
}

function readCached(
  key: string,
  centerLat: number,
  centerLon: number
): ChargingStation[] | null {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && now - mem.timestamp < CACHE_TTL_MS) {
    return mem.stations.map((s) => ({
      ...s,
      distanceKm: haversineKm(centerLat, centerLon, s.lat, s.lon),
    }));
  }

  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (parsed && now - parsed.timestamp < CACHE_TTL_MS && Array.isArray(parsed.stations)) {
      memoryCache.set(key, parsed);
      return parsed.stations.map((s) => ({
        ...s,
        distanceKm: haversineKm(centerLat, centerLon, s.lat, s.lon),
      }));
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeCached(key: string, stations: ChargingStation[]): void {
  const entry: CacheEntry = { timestamp: Date.now(), stations };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore quota overflow
  }
}

export interface FetchStationsResult {
  stations: ChargingStation[];
  fromCache: boolean;
  truncated: boolean;
}

export async function fetchStationsAround(
  lat: number,
  lon: number,
  radiusKm: number,
  powerMode: PowerMode,
  signal?: AbortSignal,
  bypassCache = false
): Promise<FetchStationsResult> {
  const cacheKey = getCacheKey(lat, lon, radiusKm, powerMode);
  if (!bypassCache) {
    const cached = readCached(cacheKey, lat, lon);
    if (cached) {
      return {
        stations: cached,
        fromCache: true,
        truncated: false,
      };
    }
  }

  let rows: RawIrveRecord[] = [];
  let truncated = false;

  try {
    const primary = await fetchDatagouvStaticRows(
      lat,
      lon,
      radiusKm,
      powerMode,
      signal
    );
    rows = primary.rows;
    truncated = primary.truncated;
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    const where = buildWhereClause(lat, lon, radiusKm, powerMode);
    const params = new URLSearchParams({
      select: SELECT_FIELDS,
      where,
      limit: '800',
    });

    const url = `${ODRE_EXPORTS_URL}?${params.toString()}`;
    let res: Response;
    try {
      res = await fetchWithTimeout(url, { signal, timeoutMs: 10000 });
    } catch (fallbackErr) {
      if (
        signal?.aborted ||
        (fallbackErr instanceof DOMException && fallbackErr.name === 'AbortError')
      ) {
        throw fallbackErr;
      }
      throw new Error(
        'Impossible de charger les bornes IRVE (serveurs data.gouv.fr et ODRÉ indisponibles). Réessayez dans quelques instants.'
      );
    }
    if (!res.ok) {
      throw new Error(
        'Impossible de charger les bornes IRVE (serveurs data.gouv.fr et ODRÉ indisponibles). Réessayez dans quelques instants.'
      );
    }

    const data = (await res.json()) as RawIrveRecord[];
    rows = Array.isArray(data) ? data : [];
    truncated = rows.length >= 800;
  }

  const stations = aggregateIrveRecords(rows, lat, lon, radiusKm);
  writeCached(cacheKey, stations);

  return {
    stations,
    fromCache: false,
    truncated,
  };
}

export async function fetchStationsAlongRoute(
  route: DrivingRoute,
  corridorKm: number,
  powerMode: PowerMode,
  signal?: AbortSignal
): Promise<FetchStationsResult> {
  const centers = sampleRouteQueryCenters(route.polyline, 36, 10);
  if (centers.length === 0) {
    return { stations: [], fromCache: false, truncated: false };
  }

  const deduped = new Map<string, ChargingStation>();
  let anyTruncated = false;
  let allFromCache = true;
  let fulfilledCount = 0;
  let failedCount = 0;

  for (let i = 0; i < centers.length; i += 3) {
    if (signal?.aborted) break;
    const batch = centers.slice(i, i + 3);
    const settled = await Promise.allSettled(
      batch.map((c) =>
        fetchStationsAround(
          c.lat,
          c.lon,
          Math.max(c.radiusKm, corridorKm + 16),
          powerMode,
          signal
        )
      )
    );

    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') {
        failedCount += 1;
        continue;
      }
      fulfilledCount += 1;
      if (!outcome.value.fromCache) allFromCache = false;
      if (outcome.value.truncated) anyTruncated = true;

      for (const st of outcome.value.stations) {
        if (deduped.has(st.id)) continue;
        const proj = projectStationOntoRoute(st.lat, st.lon, route.polyline);
        if (proj.detourKm <= corridorKm) {
          deduped.set(st.id, {
            ...st,
            distanceKm: haversineKm(route.start.lat, route.start.lon, st.lat, st.lon),
            routeDetourKm: proj.detourKm,
            alongRouteKm: proj.alongRouteKm,
          });
        }
      }
    }
  }

  if (!signal?.aborted && fulfilledCount === 0 && failedCount > 0) {
    throw new Error(
      'Impossible de charger les bornes sur le trajet (API IRVE indisponible). Réessayez.'
    );
  }

  const result = Array.from(deduped.values()).sort(
    (a, b) => (a.alongRouteKm ?? 0) - (b.alongRouteKm ?? 0)
  );

  return {
    stations: result,
    fromCache: allFromCache,
    truncated: anyTruncated,
  };
}
