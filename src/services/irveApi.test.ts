import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aggregateIrveRecords,
  applyPricingLayers,
  fetchStationsAlongRoute,
  isRestrictedPrivateAccess,
  normalizeStationBrand,
} from './irveApi';
import { RawIrveRecord } from '../types/charging';

describe('normalizeStationBrand & IZIVIA Fast aggregation', () => {
  it('normalizes IZIVIA Fast stations with numeric McDonald store IDs and resolves 0.35 €/kWh', () => {
    const records: RawIrveRecord[] = [
      {
        id_station_itinerance: 'FRIZFE360',
        id_pdc_itinerance: 'FRIZFEFAST24711',
        nom_station: "IZIVIA FAST - McDonald's - Rennes Cesson",
        nom_enseigne: '360',
        nom_operateur: 'IZIVIA',
        adresse_station: 'Rue de Bray, 35510 Cesson-Sévigné',
        consolidated_latitude: 48.11358,
        consolidated_longitude: -1.6202,
        puissance_nominale: 150,
        prise_type_combo_ccs: true,
        tarification:
          "Il est recommandé de consulter directement les informations tarifaires auprès du gestionnaire de la borne.",
      },
      {
        id_station_itinerance: 'FRIZFE360',
        id_pdc_itinerance: 'FRIZFEFAST24712',
        nom_station: "IZIVIA FAST - McDonald's - Rennes Cesson",
        nom_enseigne: '360',
        nom_operateur: 'IZIVIA',
        adresse_station: 'Rue de Bray, 35510 Cesson-Sévigné',
        consolidated_latitude: 48.11358,
        consolidated_longitude: -1.6202,
        puissance_nominale: 150,
        prise_type_combo_ccs: true,
      },
    ];

    const stations = aggregateIrveRecords(records, 48.1173, -1.6778, 15);
    expect(stations).toHaveLength(1);
    const st = stations[0];
    expect(st.brand).toBe('IZIVIA Fast');
    expect(st.city).toBe('Cesson-Sévigné');
    expect([0.3, 0.35]).toContain(st.resolvedPrice.pricePerKwh);
    expect(st.resolvedPrice.tier).toBe('cheap');
    expect(st.resolvedPrice.source).toBe('network');

    const hhMorning = applyPricingLayers([st], {}, [], {}, new Date(2026, 11, 13, 10, 30))[0];
    const afterMorning = applyPricingLayers([st], {}, [], {}, new Date(2026, 11, 13, 11, 15))[0];
    const hhAfternoon = applyPricingLayers([st], {}, [], {}, new Date(2026, 11, 13, 16, 30))[0];
    const evening = applyPricingLayers([st], {}, [], {}, new Date(2026, 11, 13, 17, 30))[0];
    expect(hhMorning.resolvedPrice.pricePerKwh).toBe(0.3);
    expect(afterMorning.resolvedPrice.pricePerKwh).toBe(0.35);
    expect(hhAfternoon.resolvedPrice.pricePerKwh).toBe(0.3);
    expect(evening.resolvedPrice.pricePerKwh).toBe(0.35);
  });

  it('falls back to operator when nom_enseigne is purely numeric on non-IZIVIA records', () => {
    expect(
      normalizeStationBrand('1075', 'DRIVECO', "McDonald's - Test", ['FRDRVE123'])
    ).toBe('DRIVECO');
    expect(
      normalizeStationBrand('Vezin-le-Coquet', 'NW IECharge', 'Vezin-le-Coquet', ['FRIENE35353A1'])
    ).toBe('IECharge');
    expect(
      normalizeStationBrand('Electra Rennes - CC Grand Quartier', 'Electra', 'Electra Rennes - CC Grand Quartier', ['FRELCEWXMC'])
    ).toBe('ELECTRA');
    expect(
      normalizeStationBrand('FR*ETI', 'FR*ETI', 'FR*ETI', ['FRETI123'])
    ).toBe('Réseau indépendant');
    expect(
      normalizeStationBrand('Qwello GmbH', 'Qwello France SAS', 'Qwello GmbH', ['FRQWE123'])
    ).toBe('Qwello');
    expect(
      normalizeStationBrand('DEC04 - 110 Rue Emile Zola', 'IZIVIA', 'DEC04 - 110 Rue Emile Zola', ['FRIZV1'])
    ).toBe('IZIVIA');
    expect(
      normalizeStationBrand('VIL10 - Charpennes', 'LY*', 'VIL10 - Charpennes', ['FRLY1'])
    ).toBe('Réseau indépendant');
    expect(
      normalizeStationBrand('SFS01 - Centre-Gare', '', 'SFS01 - Centre-Gare', ['FR1'])
    ).toBe('Réseau indépendant');
    expect(
      normalizeStationBrand('E-TOTEM TIERS INVESTISSEMENT FR*ETI', 'E-TOTEM', 'Caluire', ['FRETI01'])
    ).toBe('E-Totem');
    expect(
      normalizeStationBrand('50FIVE-S FR Saint-Jacques', '50five', '50FIVE-S FR', ['FR50F01'])
    ).toBe('50five');
  });
});

describe('isRestrictedPrivateAccess', () => {
  it('keeps public CB/pay-as-you-go hubs tagged "Accès réservé" in QualiCharge', () => {
    expect(
      isRestrictedPrivateAccess({
        conditionAcces: 'Accès réservé',
        paymentCb: true,
        paymentActe: true,
      })
    ).toBe(false);
    expect(
      isRestrictedPrivateAccess({
        conditionAcces: 'Accès libre',
        paymentCb: false,
        paymentActe: false,
      })
    ).toBe(false);
  });

  it('recognizes Ouest Charge 47.2 kW DC station around Rennes with 0.55 €/kWh network tariff', () => {
    const records: RawIrveRecord[] = [
      {
        id_station_itinerance: 'FRS35P35032001',
        id_pdc_itinerance: 'FRS35E350320011',
        nom_station: 'BOURGBARRE - Rue des sports',
        nom_enseigne: 'Ouest Charge',
        nom_operateur: 'Bouygues Energies & Services',
        adresse_station: '1 Rue des sports, 35032 BOURGBARRE',
        consolidated_latitude: 47.99483,
        consolidated_longitude: -1.61395,
        puissance_nominale: 47.2,
        prise_type_combo_ccs: true,
        condition_acces: 'Accès libre',
      },
    ];

    const stations = aggregateIrveRecords(records, 48.1173, -1.6778, 15);
    expect(stations).toHaveLength(1);
    expect(stations[0].brand).toBe('Ouest Charge');
    expect(stations[0].maxPowerKw).toBe(47.2);
    expect(stations[0].resolvedPrice.pricePerKwh).toBe(0.55);
  });

  it('filters genuinely private restricted stations without public payment', () => {
    expect(
      isRestrictedPrivateAccess({
        conditionAcces: 'Accès réservé',
        paymentCb: false,
        paymentActe: false,
      })
    ).toBe(true);
  });
});

describe('deduplication, test filtering, and strict radius', () => {
  it('deduplicates same-site bollards/operators, hides [TEST] stations, and enforces strict radius', () => {
    const records: RawIrveRecord[] = [
      {
        id_station_itinerance: 'FRTEST01',
        id_pdc_itinerance: 'FRTEST011',
        nom_station: '[TEST] - Apricom - Bron',
        nom_enseigne: 'Test',
        nom_operateur: 'Apricom',
        consolidated_latitude: 48.1173,
        consolidated_longitude: -1.6778,
        puissance_nominale: 50,
        gratuit: true,
      },
      // Same site, two slightly different station IDs / operators (e.g. Carrefour Allego + IRVE Carrefour)
      {
        id_station_itinerance: 'FRALL001',
        id_pdc_itinerance: 'FRALL0011',
        nom_station: 'Carrefour Energies - Cesson',
        nom_enseigne: 'Allego',
        nom_operateur: 'Allego',
        adresse_station: 'Rue de la Rigourdiere, 35510 Cesson-Sévigné',
        consolidated_latitude: 48.118,
        consolidated_longitude: -1.615,
        puissance_nominale: 150,
        prise_type_combo_ccs: true,
      },
      {
        id_station_itinerance: 'FRCAR001',
        id_pdc_itinerance: 'FRCAR0011',
        nom_station: 'Carrefour Cesson',
        nom_enseigne: 'Carrefour Energies',
        nom_operateur: 'Carrefour',
        adresse_station: 'Rue de la Rigourdière, 35510 Cesson-Sévigné',
        consolidated_latitude: 48.1182,
        consolidated_longitude: -1.6152,
        puissance_nominale: 50,
        prise_type_combo_ccs: true,
      },
      // Beyond 5 km strict radius (~7.5 km away from center)
      {
        id_station_itinerance: 'FRFAR001',
        id_pdc_itinerance: 'FRFAR0011',
        nom_station: 'Far Station',
        nom_enseigne: 'Electra',
        nom_operateur: 'Electra',
        consolidated_latitude: 48.185,
        consolidated_longitude: -1.6778,
        puissance_nominale: 300,
      },
    ];

    const stations = aggregateIrveRecords(records, 48.1173, -1.6778, 5);
    expect(stations).toHaveLength(1);
    expect(stations[0].brand).toBe('Carrefour Énergies');
    expect(stations[0].pointCount).toBe(2);
    expect(stations[0].pdcIds).toEqual(['FRALL0011', 'FRCAR0011']);
    expect(stations[0].maxPowerKw).toBe(150);
    expect(stations[0].tiers).toHaveLength(2);
  });

  it('merges Rennes Alma 154m duplicates, filters Montbartier 82370 at Mionnay, and flags employee parkings', () => {
    const records: RawIrveRecord[] = [
      // Mionnay IONITY Chatanay + mis-geolocated IONITY Montbartier (82370)
      {
        id_station_itinerance: 'FRIONE404000',
        id_pdc_itinerance: 'FRIONE404001',
        nom_station: 'IONITY Mionnay Chatanay',
        nom_enseigne: 'IONITY GMBH',
        nom_operateur: 'IONITY',
        adresse_station: 'Aire de Mionnay, A46, 01390 Mionnay',
        consolidated_latitude: 45.8899,
        consolidated_longitude: 4.89404,
        puissance_nominale: 350,
      },
      {
        id_station_itinerance: 'FRIOYP13530963',
        id_pdc_itinerance: 'FRIOYP135309631',
        nom_station: 'IONITY GmbH IONITY Mionnay Chatanay',
        nom_enseigne: 'IONITY GmbH IONITY Mionnay Chatanay',
        nom_operateur: 'IONITY',
        adresse_station: 'Aire De Mionnay, A46, 01390 Mionnay',
        consolidated_latitude: 45.8899,
        consolidated_longitude: 4.89404,
        puissance_nominale: 350,
      },
      {
        id_station_itinerance: 'FRIONE421500',
        id_pdc_itinerance: 'FRIONE421501',
        nom_station: 'IONITY Montbartier',
        nom_enseigne: 'IONITY GMBH',
        nom_operateur: 'IONITY',
        adresse_station: 'Montbartier Station Avia - 260 Route Nationale 20 - 82370 Labastide-Saint-Pierre',
        consolidated_latitude: 45.88437,
        consolidated_longitude: 4.89452,
        puissance_nominale: 350,
      },
    ];

    const mionnayStations = aggregateIrveRecords(records, 45.895, 4.929, 5);
    expect(mionnayStations).toHaveLength(1);
    expect(mionnayStations[0].brand).toBe('IONITY');
    expect(mionnayStations[0].pointCount).toBe(2);

    // Employee-only IKEA parking even if paymentCb is true
    expect(
      isRestrictedPrivateAccess({
        conditionAcces: 'Accès libre',
        paymentCb: true,
        paymentActe: false,
        name: 'IKEA Rennes Parking Collaborateurs',
      })
    ).toBe(true);
  });

  it('extracts city from Tesla "Rennes, France - Cleunay" names and keeps fast-DC OCPI headline price on mixed AC/DC hubs', () => {
    const records: RawIrveRecord[] = [
      {
        id_station_itinerance: 'FRTSLREN01',
        id_pdc_itinerance: 'FRTSLREN011',
        nom_station: 'Rennes, France - Cleunay',
        nom_enseigne: 'Tesla Supercharger',
        nom_operateur: 'Tesla France',
        adresse_station: '85, Rue Jules Vallès',
        consolidated_latitude: 48.1008,
        consolidated_longitude: -1.7061,
        puissance_nominale: 250,
        prise_type_combo_ccs: true,
      },
      {
        id_station_itinerance: 'FRCARALMA',
        id_pdc_itinerance: 'FRCARALMA_AC22',
        nom_station: 'Carrefour Rennes Alma',
        nom_enseigne: 'Carrefour Energies',
        nom_operateur: 'Carrefour',
        adresse_station: '1 Avenue du Canada, 35200 Rennes',
        consolidated_latitude: 48.0819,
        consolidated_longitude: -1.6815,
        puissance_nominale: 22,
        prise_type_2: true,
      },
      {
        id_station_itinerance: 'FRCARALMA',
        id_pdc_itinerance: 'FRCARALMA_DC150',
        nom_station: 'Carrefour Rennes Alma',
        nom_enseigne: 'Carrefour Energies',
        nom_operateur: 'Carrefour',
        adresse_station: '1 Avenue du Canada, 35200 Rennes',
        consolidated_latitude: 48.0819,
        consolidated_longitude: -1.6815,
        puissance_nominale: 150,
        prise_type_combo_ccs: true,
      },
    ];

    const raw = aggregateIrveRecords(records, 48.1, -1.69, 10);
    expect(raw).toHaveLength(2);

    const tesla = raw.find((s) => s.id === 'FRTSLREN01')!;
    expect(tesla.city).toBe('Rennes');
    expect(tesla.address).toBe('85 Rue Jules Vallès, Rennes');

    const ocpiIndex = {
      FRCARALMA_AC22: {
        currentPricePerKwh: 0.36,
        minPricePerKwh: 0.36,
        maxPricePerKwh: 0.36,
        flatFeeEur: null,
        hasTimeOfDay: false,
        partyId: 'CAR',
        updatedAt: '2026-12-11T10:00:00Z',
        tariffUrl: null,
      },
      FRCARALMA_DC150: {
        currentPricePerKwh: 0.49,
        minPricePerKwh: 0.49,
        maxPricePerKwh: 0.49,
        flatFeeEur: null,
        hasTimeOfDay: false,
        partyId: 'CAR',
        updatedAt: '2026-12-11T10:00:00Z',
        tariffUrl: null,
      },
    };

    const enriched = applyPricingLayers(raw, {}, [], ocpiIndex);
    const alma = enriched.find((s) => s.id === 'FRCARALMA')!;
    expect(alma.resolvedPrice.pricePerKwh).toBe(0.49);
  });

  it('merges v4 duplicates (34 Rue Pasteur Caluire + EvBox, Hôtel Val de Soane x2, Denis Matériaux Mordelles x2) without merging Tesla Canada + Carrefour Alma', () => {
    const caluireAndRennes: RawIrveRecord[] = [
      // 34 Rue Pasteur 69300 Caluire et Cuire + EvBox 34 Rue Pasteur
      {
        id_station_itinerance: 'FRCAL001',
        id_pdc_itinerance: 'FRCAL0011',
        nom_station: 'Caluire - 34 Rue Pasteur',
        nom_enseigne: 'Freshmile',
        nom_operateur: 'Freshmile',
        adresse_station: '34 Rue Pasteur 69300 Caluire et Cuire',
        consolidated_latitude: 45.7985,
        consolidated_longitude: 4.8465,
        puissance_nominale: 22,
      },
      {
        id_station_itinerance: 'FREVB001',
        id_pdc_itinerance: 'FREVB0011',
        nom_station: 'EvBox DC Pasteur',
        nom_enseigne: 'EvBox',
        nom_operateur: 'EvBox',
        adresse_station: '34 Rue Pasteur',
        consolidated_latitude: 45.7986,
        consolidated_longitude: 4.8466,
        puissance_nominale: 50,
      },
      // Hôtel Val de Soane x2
      {
        id_station_itinerance: 'FRHVS001',
        id_pdc_itinerance: 'FRHVS0011',
        nom_station: 'Hôtel Val de Soane',
        nom_enseigne: 'Hôtel Val de Soane',
        nom_operateur: 'Virta',
        adresse_station: '18 Quai Clemenceau, 69300 Caluire-et-Cuire',
        consolidated_latitude: 45.805,
        consolidated_longitude: 4.832,
        puissance_nominale: 22,
      },
      {
        id_station_itinerance: 'FRHVS002',
        id_pdc_itinerance: 'FRHVS0021',
        nom_station: 'Hôtel Val de Saône',
        nom_enseigne: 'Freshmile',
        nom_operateur: 'Freshmile',
        adresse_station: '18 Quai Clémenceau',
        consolidated_latitude: 45.8052,
        consolidated_longitude: 4.8322,
        puissance_nominale: 22,
      },
    ];

    const lyonMerged = aggregateIrveRecords(caluireAndRennes, 45.8, 4.84, 5);
    expect(lyonMerged).toHaveLength(2);
    const pasteur = lyonMerged.find((s) => s.address.includes('34 Rue Pasteur'))!;
    expect(pasteur.pointCount).toBe(2);
    expect(pasteur.address).toContain('Caluire et Cuire');

    const denisAndCanada: RawIrveRecord[] = [
      // Denis Matériaux Mordelles x2
      {
        id_station_itinerance: 'FRDEN001',
        id_pdc_itinerance: 'FRDEN0011',
        nom_station: 'Denis Matériaux - Mordelles',
        nom_enseigne: '50five',
        nom_operateur: '50five',
        adresse_station: 'ZA Les Haies, 35310 Mordelles',
        consolidated_latitude: 48.075,
        consolidated_longitude: -1.845,
        puissance_nominale: 22,
      },
      {
        id_station_itinerance: 'FRDEN002',
        id_pdc_itinerance: 'FRDEN0021',
        nom_station: 'Denis-Matériaux-Mordelles',
        nom_enseigne: 'Virta',
        nom_operateur: 'Virta',
        adresse_station: 'Rue de la Haie, Mordelles',
        consolidated_latitude: 48.0752,
        consolidated_longitude: -1.8452,
        puissance_nominale: 50,
      },
      // Tesla Rennes Canada + Carrefour Rennes Alma at 1 Avenue du Canada (MUST NOT merge)
      {
        id_station_itinerance: 'FRTSLCAN',
        id_pdc_itinerance: 'FRTSLCAN1',
        nom_station: 'Rennes, France - Canada',
        nom_enseigne: 'Tesla Supercharger',
        nom_operateur: 'Tesla France',
        adresse_station: '1 Avenue du Canada',
        consolidated_latitude: 48.0818,
        consolidated_longitude: -1.6812,
        puissance_nominale: 250,
      },
      {
        id_station_itinerance: 'FRCARALMA2',
        id_pdc_itinerance: 'FRCARALMA21',
        nom_station: 'Carrefour Rennes Alma',
        nom_enseigne: 'Carrefour Energies',
        nom_operateur: 'Carrefour',
        adresse_station: '1 Avenue du Canada, 35200 Rennes',
        consolidated_latitude: 48.0819,
        consolidated_longitude: -1.6815,
        puissance_nominale: 300,
      },
    ];

    const rennesMerged = aggregateIrveRecords(denisAndCanada, 48.08, -1.75, 15);
    expect(rennesMerged).toHaveLength(3);
    expect(rennesMerged.some((s) => s.brand === 'Tesla')).toBe(true);
    expect(rennesMerged.some((s) => s.brand === 'Carrefour Énergies')).toBe(true);
  });

  it('treats Denis Matériaux Ploërmel (Geeve) with zero/empty tariff and gratuit=false as Prix inconnu, never Gratuit', () => {
    const records: RawIrveRecord[] = [
      {
        id_station_itinerance: 'FRGEEPLO01',
        id_pdc_itinerance: 'FRGEEPLO011',
        nom_station: 'Denis Matériaux Ploërmel',
        nom_enseigne: 'GEEVE',
        nom_operateur: 'GreenYellow',
        adresse_station: 'Rue Fernand Forest, 56800 Ploërmel',
        consolidated_latitude: 47.9318,
        consolidated_longitude: -2.3975,
        puissance_nominale: 150,
        gratuit: false,
        tarification: '0 €/kWh',
      },
    ];
    const stations = aggregateIrveRecords(records, 47.93, -2.4, 5);
    expect(stations).toHaveLength(1);
    expect(stations[0].resolvedPrice.pricePerKwh).toBeNull();
    expect(stations[0].resolvedPrice.tier).toBe('unknown');

    // Simulate broken OCPI entry returning 0 EUR/kWh at runtime
    const enriched = applyPricingLayers(stations, {}, [], {
      FRGEEPLO011: {
        currentPricePerKwh: 0,
        minPricePerKwh: 0,
        maxPricePerKwh: 0,
        flatFeeEur: null,
        hasTimeOfDay: false,
        partyId: 'GEE',
      },
    });
    expect(enriched[0].resolvedPrice.pricePerKwh).toBeNull();
    expect(enriched[0].resolvedPrice.tier).toBe('unknown');
  });

  describe('fetchStationsAlongRoute failure handling', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('throws an explicit error instead of returning [] when all corridor queries fail', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Down', { status: 503 })));
      await expect(
        fetchStationsAlongRoute(
          {
            start: { lat: 48.11, lon: -1.67, label: 'Rennes' },
            end: { lat: 47.21, lon: -1.55, label: 'Nantes' },
            distanceKm: 108,
            durationMin: 75,
            polyline: [
              [48.11, -1.67],
              [47.21, -1.55],
            ],
          },
          5,
          'ccs50'
        )
      ).rejects.toThrow(/Impossible de charger les bornes sur le trajet/i);
    });
  });
});
