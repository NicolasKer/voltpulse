import { describe, expect, it } from 'vitest';
import {
  cleanStationAddress,
  fixMojibake,
  formatCount,
  formatDuration,
  formatEur,
  formatHoraires,
  formatReadableStationName,
  isRawTechnicalName,
  isTestStationRecord,
  round2,
  toFrenchTitleCase,
} from './textFormat';

describe('fixMojibake & toFrenchTitleCase', () => {
  it('fixes MacRoman/Latin1 mojibake and restores French accents/case', () => {
    expect(fixMojibake("All√©e de l'Enclos")).toBe("Allée de l'Enclos");
    expect(fixMojibake('Ch‚àö¬¢teaugiron')).toBe('Châteaugiron');
    expect(toFrenchTitleCase('rue alexander fleming')).toBe('Rue Alexander Fleming');
    expect(toFrenchTitleCase('VENISSIEUX')).toBe('Vénissieux');
    expect(toFrenchTitleCase('PACE')).toBe('Pacé');
    expect(toFrenchTitleCase('Espa. Perfomance III')).toBe('Espace Performance III');
  });
});

describe('cleanStationAddress', () => {
  it('cleans malformed numbers, placeholders, and plus codes', () => {
    expect(cleanStationAddress('10 9 Rue de la Viabert')).toBe('9 Rue de la Viabert');
    expect(cleanStationAddress('0 Avenue du Bosphore')).toBe('Avenue du Bosphore');
    expect(cleanStationAddress('Place de la Mairie 0')).toBe('Place de la Mairie');
    expect(cleanStationAddress('23535 Av. du Chater')).toBe('Av. du Chater');
    expect(cleanStationAddress('46PJ+XR Pacé')).toBe('');
    expect(cleanStationAddress('-')).toBe('');
    expect(cleanStationAddress(null)).toBe('');
  });
});

describe('isTestStationRecord & formatReadableStationName', () => {
  it('detects test/spare records', () => {
    expect(isTestStationRecord({ nom_station: '[TEST] - Apricom - Bron' })).toBe(true);
    expect(isTestStationRecord({ nom_station: 'Spare2' })).toBe(true);
    expect(isTestStationRecord({ nom_station: 'Tesla Supercharger Cleunay' })).toBe(false);
  });

  it('flags raw UUID/EVSE names and builds readable fallback names', () => {
    expect(isRawTechnicalName('LFR1953EVCP02')).toBe(true);
    expect(isRawTechnicalName('Freshmile France/MCNYGZ')).toBe(true);
    expect(isRawTechnicalName('Zunder/304328')).toBe(true);
    expect(isRawTechnicalName('Qwello France SAS/9369552f-1234-5678')).toBe(true);
    expect(isRawTechnicalName('E-Flux - 3a7b4b06')).toBe(true);
    expect(isRawTechnicalName('69200 Vénissieux')).toBe(true);

    expect(
      formatReadableStationName('LFR1953EVCP02', 'Lidl', '8 Rue de Rennes', 'Pacé')
    ).toBe('Lidl — 8 Rue de Rennes, Pacé');
    expect(
      formatReadableStationName('350112_RENNES MELESSE DSEM', 'Ouest Charge', '', 'Melesse')
    ).toBe('Rennes Melesse');
    expect(
      formatReadableStationName('LY616 - 8 Avenue marechal foch Lyon', 'Lyon', '', 'Lyon')
    ).toBe('8 Avenue Maréchal Foch Lyon');
  });
});

describe('formatHoraires & typography formatters', () => {
  it('normalizes 24/7 variants and enforces consistent French formats', () => {
    expect(formatHoraires('7: 00:00-00:01')).toBe('24/7');
    expect(formatHoraires('24h/24')).toBe('24/7');
    expect(formatDuration(45)).toBe('45\u00A0min');
    expect(formatDuration(92)).toBe('1\u00A0h\u00A032');
    expect(formatEur(0.20000000298)).toBe('0,20\u00A0€');
    expect(formatCount(0, 'recharge', 'recharges')).toBe('0\u00A0recharge');
    expect(formatCount(1, 'borne', 'bornes')).toBe('1\u00A0borne');
    expect(formatCount(4, 'borne', 'bornes')).toBe('4\u00A0bornes');
    expect(round2(0.6000000238)).toBe(0.6);
  });
});
