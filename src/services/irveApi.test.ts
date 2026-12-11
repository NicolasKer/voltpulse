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
