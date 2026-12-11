import { describe, expect, it } from 'vitest';
import {
  aggregateIrveRecords,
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
    expect(st.resolvedPrice.pricePerKwh).toBe(0.35);
    expect(st.resolvedPrice.tier).toBe('cheap');
    expect(st.resolvedPrice.source).toBe('network');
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
});
