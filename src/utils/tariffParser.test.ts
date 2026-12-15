import { describe, expect, it } from 'vitest';
import {
  computeSubscriptionBreakeven,
  estimateChargeSession,
  estimateTotalCostWithDetour,
  formatPriceKwh,
  formatVerifiedDateFr,
  getPriceTier,
  isTruthyIrve,
  lookupNetworkTariff,
  normalizePowerKw,
  parseIrveTariff,
} from './tariffParser';
import {
  DEFAULT_VEHICLE_PROFILE,
  NETWORK_TARIFFS,
  PRIORITY_NETWORK_IDS,
  SUBSCRIPTION_PLANS,
} from '../data/networkTariffs';

describe('isTruthyIrve', () => {
  it('normalizes mixed-case ODRÉ boolean strings and booleans', () => {
    expect(isTruthyIrve('true')).toBe(true);
    expect(isTruthyIrve('True')).toBe(true);
    expect(isTruthyIrve('TRUE')).toBe(true);
    expect(isTruthyIrve('1')).toBe(true);
    expect(isTruthyIrve(true)).toBe(true);
    expect(isTruthyIrve('false')).toBe(false);
    expect(isTruthyIrve('False')).toBe(false);
    expect(isTruthyIrve('0')).toBe(false);
    expect(isTruthyIrve(null)).toBe(false);
  });
});

describe('normalizePowerKw', () => {
  it('converts rare Watt values to kW and preserves normal kW values', () => {
    expect(normalizePowerKw(150)).toBe(150);
    expect(normalizePowerKw(22)).toBe(22);
    expect(normalizePowerKw(22000)).toBe(22);
    expect(normalizePowerKw(160000)).toBe(160);
    expect(normalizePowerKw(null)).toBe(0);
  });
});

describe('parseIrveTariff', () => {
  it('parses gratuit flag as 0 € free tier', () => {
    const res = parseIrveTariff(null, 'True', 50, 'Mairie', 'Mairie');
    expect(res.pricePerKwh).toBe(0);
    expect(res.source).toBe('irve');
    expect(res.tier).toBe('free');
  });

  it('parses ODRÉ JSON tarification object', () => {
    const json =
      '{"fixedPrice":0,"energyPrice":0.51,"minimumBilling":0,"matrix":[],"matrixOSF":[{"duration":0,"interval":1,"price":0.2,"gracePeriodBeforeOSF":900}]}';
    const res = parseIrveTariff(json, 'false', 150, 'Power Dot France', 'Power Dot France');
    expect(res.pricePerKwh).toBe(0.51);
    expect(res.source).toBe('irve');
    expect(res.tier).toBe('medium');
    expect(res.detailNote).toContain('occupation');
  });

  it('parses ODRÉ French euro/kWh strings and mojibake strings without confusing hourly occupancy fee', () => {
    const r1 = parseIrveTariff('0,38 €/kWh', 'false', 22, 'SOLVEO', 'SOLVEO');
    expect(r1.pricePerKwh).toBe(0.38);
    expect(r1.source).toBe('irve');

    const mojibake =
      "entre 07:00 et 22:00 : 0.3333Ć par kwh de charge, entre 07:00 et 22:00 : 5.0Ć par heure d'occupation hors charge, par dķfaut : 0.3333Ć par kwh de charge";
    const r2 = parseIrveTariff(mojibake, 'false', 22, 'Freshmile', 'Freshmile');
    expect(r2.pricePerKwh).toBe(0.333);
    expect(r2.source).toBe('irve');
    expect(r2.tier).toBe('cheap');
  });

  it('parses centimes/kWh strings and selects AC vs HPC tier by station power', () => {
    const r1 = parseIrveTariff('59 cts/kWh', 'false', 150, 'Autre', 'Autre');
    expect(r1.pricePerKwh).toBe(0.59);
    expect(r1.tier).toBe('expensive');

    const multi = 'AC 36cts/KWh - HPC 49cts/Kwh';
    expect(parseIrveTariff(multi, 'false', 22, 'Autre', 'Autre').pricePerKwh).toBe(0.36);
    expect(parseIrveTariff(multi, 'false', 150, 'Autre', 'Autre').pricePerKwh).toBe(0.49);
  });

  it('estimates €/kWh from per-minute pricing', () => {
    const res = parseIrveTariff('Charge normale : 0,025€ / min', 'false', 22, 'Autre', 'Autre');
    expect(res.source).toBe('irve');
    expect(res.pricePerMin).toBe(0.025);
    expect(res.pricePerKwh).toBeCloseTo((0.025 * 60) / 11, 2);
  });

  it('ignores generic ODRÉ disclaimers and matches brand BEFORE operator', () => {
    const disclaimer =
      'Les tarifs de recharge peuvent varier en fonction de plusieurs facteurs, y compris le fournisseur de services...';
    const carrefour = parseIrveTariff(
      disclaimer,
      'false',
      150,
      'Allego',
      'Carrefour Energies'
    );
    expect(carrefour.source).toBe('network');
    expect(carrefour.sourceLabel).toBe('Réf. Carrefour Énergies');
    expect(carrefour.pricePerKwh).toBe(0.54);

    const engie = parseIrveTariff(null, 'false', 150, 'Greenflux', 'ENGIE Vianeo');
    expect(engie.source).toBe('network');
    expect(engie.sourceLabel).toBe('Réf. ENGIE Vianeo');
    expect(engie.pricePerKwh).toBe(0.6);
  });

  it('resolves major French DC operators when tarification is null', () => {
    expect(parseIrveTariff(null, 'false', 160, 'NW', 'IECharge').pricePerKwh).toBe(0.25);
    expect(parseIrveTariff(null, 'false', 120, 'LIDL France', 'LIDL').pricePerKwh).toBe(0.39);
    expect(
      parseIrveTariff(null, 'false', 250, 'TESLA France SARL', 'TESLA SUPERCHARGER').pricePerKwh
    ).toBe(0.45);
    expect(parseIrveTariff(null, 'false', 300, 'ELECTRA', 'ELECTRA').pricePerKwh).toBe(0.54);
    expect(parseIrveTariff(null, 'false', 350, 'IONITY', 'IONITY GMBH').pricePerKwh).toBe(0.59);
  });

  it('returns unknown with extracted URL when operator is unrecognized and only a URL is given', () => {
    const res = parseIrveTariff('https://exemple-local.fr/tarifs', 'false', 50, 'Syndicat X', 'Borne X');
    expect(res.source).toBe('unknown');
    expect(res.pricePerKwh).toBeNull();
    expect(res.tariffUrl).toBe('https://exemple-local.fr/tarifs');
    expect(getPriceTier(res.pricePerKwh)).toBe('unknown');
  });

  it('never treats zero, negative, or "non gratuit" tariffs as free without explicit gratuit flag', () => {
    expect(parseIrveTariff('0 €/kWh', 'false', 150, 'GEEVE', 'Denis Matériaux').tier).toBe('unknown');
    expect(parseIrveTariff('0 €/kWh', 'false', 150, 'GEEVE', 'Denis Matériaux').pricePerKwh).toBeNull();
    expect(parseIrveTariff('0 cts/kWh', 'false', 150, 'Autre', 'Autre').pricePerKwh).toBeNull();
    expect(parseIrveTariff('{"energyPrice":0}', 'false', 150, 'Autre', 'Autre').pricePerKwh).toBeNull();
    expect(parseIrveTariff('Service non gratuit', 'false', 150, 'Autre', 'Autre').tier).toBe('unknown');

    expect(getPriceTier(0, false)).toBe('unknown');
    expect(getPriceTier(0, true)).toBe('free');
    expect(formatPriceKwh(0, true, false)).toBe('Prix inconnu');
    expect(formatPriceKwh(null, true, false)).toBe('Prix inconnu');
    expect(formatPriceKwh(0, true, true)).toBe('Gratuit');
  });

  it('applies updated IZIVIA Fast Happy Hours (9h-11h & 15h-17h) dynamically without 11h30/18h', () => {
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 8, 59))?.pricePerKwh).toBe(0.35);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 9, 0))?.pricePerKwh).toBe(0.3);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 10, 59))?.pricePerKwh).toBe(0.3);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 11, 0))?.pricePerKwh).toBe(0.35);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 11, 15))?.pricePerKwh).toBe(0.35);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 15, 0))?.pricePerKwh).toBe(0.3);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 16, 59))?.pricePerKwh).toBe(0.3);
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 17, 0))?.pricePerKwh).toBe(0.35);
    const res = lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150, new Date(2026, 11, 13, 17, 30))!;
    expect(res.pricePerKwh).toBe(0.35);
    expect(res.detailNote).toContain('9h–11h & 15h–17h');
    expect(res.detailNote).not.toContain('11h30');
    expect(res.detailNote).not.toContain('18h');
  });
});

describe('estimateChargeSession', () => {
  it('computes kWh, cost, minutes, range, and delta vs home tariff', () => {
    const est = estimateChargeSession(0.35, 150, DEFAULT_VEHICLE_PROFILE);
    // 60 kWh * (80 - 20)% = 36 kWh
    expect(est.energyKwh).toBe(36);
    expect(est.estimatedCostEur).toBe(12.6);
    expect(est.homeCostEur).toBe(7.2);
    expect(est.deltaVsHomeEur).toBe(5.4);
    expect(est.estimatedMinutes).toBeGreaterThan(15);
    expect(est.estimatedRangeKm).toBeGreaterThan(200);

    // Consistency with displayed 2-decimal rounded €/kWh: 0.336 displays as 0,34 € -> 36 * 0.34 = 12.24 €
    const roundedEst = estimateChargeSession(0.336, 150, DEFAULT_VEHICLE_PROFILE);
    expect(roundedEst.estimatedCostEur).toBe(12.24);
  });
});

describe('estimateTotalCostWithDetour', () => {
  it('shows closer 0.39 €/kWh station beating far 0.35 €/kWh station on total effective cost', () => {
    const farCheap = estimateTotalCostWithDetour(
      {
        distanceKm: 15,
        maxPowerKw: 150,
        resolvedPrice: {
          pricePerKwh: 0.35,
          pricePerMin: null,
          fixedFeeEur: null,
          source: 'network',
          sourceLabel: 'Izivia Fast',
          tier: 'cheap',
        },
      },
      DEFAULT_VEHICLE_PROFILE
    );
    const nearGood = estimateTotalCostWithDetour(
      {
        distanceKm: 1,
        maxPowerKw: 150,
        resolvedPrice: {
          pricePerKwh: 0.39,
          pricePerMin: null,
          fixedFeeEur: null,
          source: 'network',
          sourceLabel: 'Lidl',
          tier: 'good',
        },
      },
      DEFAULT_VEHICLE_PROFILE
    );
    expect(farCheap.detourRoundTripKm).toBe(30);
    expect(nearGood.detourRoundTripKm).toBe(2);
    expect(nearGood.totalEffectiveEur!).toBeLessThan(farCheap.totalEffectiveEur!);
  });

  it('prefers real roadDistanceKm and roadDurationMin when available', () => {
    const withRoad = estimateTotalCostWithDetour(
      {
        distanceKm: 6.7,
        roadDistanceKm: 9.3,
        roadDurationMin: 12,
        maxPowerKw: 250,
        resolvedPrice: {
          pricePerKwh: 0.23,
          pricePerMin: null,
          fixedFeeEur: null,
          source: 'ocpi',
          sourceLabel: 'OCPI horaire',
          tier: 'cheap',
        },
      },
      DEFAULT_VEHICLE_PROFILE
    );
    expect(withRoad.detourOneWayKm).toBe(9.3);
    expect(withRoad.detourRoundTripKm).toBe(18.6);
    expect(withRoad.detourMinutes).toBe(24);
  });
});

describe('computeSubscriptionBreakeven', () => {
  it('computes exact break-even kWh, charges and km for Ionity, Mobilize and Electra+ Smart', () => {
    const ionity = SUBSCRIPTION_PLANS.find((p) => p.id === 'ionity')!;
    const ionityRes = computeSubscriptionBreakeven(ionity, null, DEFAULT_VEHICLE_PROFILE);
    // 11.99 / (0.59 - 0.33 = 0.26) = 46.115 -> 47 kWh ; 47 / 36 = 1.3 charges
    expect(ionityRes.isProfitable).toBe(true);
    expect(ionityRes.breakEvenKwh).toBe(47);
    expect(ionityRes.breakEvenCharges).toBe(1.3);
    expect(ionityRes.breakEvenKm).toBe(Math.round((47 / 16.5) * 100));

    const mobilize = SUBSCRIPTION_PLANS.find((p) => p.id === 'mobilize')!;
    const mobRes = computeSubscriptionBreakeven(mobilize, 0.59, DEFAULT_VEHICLE_PROFILE);
    // 5.99 / (0.59 - 0.39 = 0.20) = 29.95 -> 30 kWh
    expect(mobRes.breakEvenKwh).toBe(30);

    const electra = SUBSCRIPTION_PLANS.find((p) => p.id === 'electra')!;
    const elecRes = computeSubscriptionBreakeven(electra, 0.54, DEFAULT_VEHICLE_PROFILE);
    // Electra+ Smart: -0.20 EUR/kWh => 0.34 EUR/kWh, 4.99 / 0.20 = 24.95 -> 25 kWh
    expect(elecRes.effectiveSubPricePerKwh).toBe(0.34);
    expect(elecRes.breakEvenKwh).toBe(25);
  });

  it('returns not profitable when a fixed-rate subscription exceeds a cheaper public rate', () => {
    const ionity = SUBSCRIPTION_PLANS.find((p) => p.id === 'ionity')!;
    const res = computeSubscriptionBreakeven(ionity, 0.25, DEFAULT_VEHICLE_PROFILE);
    expect(res.isProfitable).toBe(false);
    expect(res.breakEvenKwh).toBeNull();
  });

  it('scales percentage-discount plans (Tesla -25%, Fastned -30%) dynamically with live public rate', () => {
    const tesla = SUBSCRIPTION_PLANS.find((p) => p.id === 'tesla')!;
    const offPeak = computeSubscriptionBreakeven(tesla, 0.23, DEFAULT_VEHICLE_PROFILE);
    expect(offPeak.effectiveSubPricePerKwh).toBe(0.17);
    expect(offPeak.isProfitable).toBe(true);
    expect(offPeak.breakEvenKwh).toBe(167);

    const peak = computeSubscriptionBreakeven(tesla, 0.61, DEFAULT_VEHICLE_PROFILE);
    expect(peak.effectiveSubPricePerKwh).toBe(0.46);
    expect(peak.isProfitable).toBe(true);
    expect(peak.breakEvenKwh).toBe(67);

    const fastned = SUBSCRIPTION_PLANS.find((p) => p.id === 'fastned')!;
    const fastnedRes = computeSubscriptionBreakeven(fastned, 0.61, DEFAULT_VEHICLE_PROFILE);
    expect(fastnedRes.effectiveSubPricePerKwh).toBe(0.43);
    expect(fastnedRes.isProfitable).toBe(true);
  });
});

describe('network & subscription tariff verification dates (Option A)', () => {
  const isValidIsoDate = (value: string | null): boolean => {
    if (value === null) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  };

  it('ensures every network rule and subscription has verifiedAt === null or valid YYYY-MM-DD', () => {
    for (const rule of NETWORK_TARIFFS) {
      expect(isValidIsoDate(rule.verifiedAt)).toBe(true);
    }
    for (const plan of SUBSCRIPTION_PLANS) {
      expect(isValidIsoDate(plan.verifiedAt)).toBe(true);
      expect(plan.verifiedAt).not.toBeNull();
    }
  });

  it('requires real non-null verifiedAt dates on all priority networks and explicit null on local/unverified rules', () => {
    const prioritySet = new Set<string>(PRIORITY_NETWORK_IDS);
    for (const id of PRIORITY_NETWORK_IDS) {
      const rule = NETWORK_TARIFFS.find((r) => r.id === id);
      expect(rule).toBeDefined();
      expect(rule!.verifiedAt).not.toBeNull();
    }
    for (const rule of NETWORK_TARIFFS) {
      if (!prioritySet.has(rule.id)) {
        expect(rule.verifiedAt).toBeNull();
      }
    }
  });

  it('propagates verifiedAt into ResolvedPrice and formats FR dates cleanly', () => {
    expect(lookupNetworkTariff('IECharge', 'NW', 160)?.verifiedAt).toBe('2026-12-15');
    expect(lookupNetworkTariff('IZIVIA Fast', 'IZIVIA', 150)?.verifiedAt).toBe('2026-12-13');
    expect(lookupNetworkTariff('eborn', 'eborn', 50)?.verifiedAt).toBeNull();
    expect(formatVerifiedDateFr('2026-12-15')).toBe('15/12/2026');
    expect(formatVerifiedDateFr(null)).toBe('');
  });
});
