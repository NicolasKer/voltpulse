import { describe, expect, it } from 'vitest';
import {
  cleanStationAddress,
  fixMojibake,
  formatCount,
  formatDuration,
  formatEur,
  formatHoraires,
  formatReadableStationName,
  isPostalGeoPlausible,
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
    expect(toFrenchTitleCase('Vaulx en Velin')).toBe('Vaulx-en-Velin');
    expect(toFrenchTitleCase('St Gregoire')).toBe('Saint-Grégoire');
    expect(toFrenchTitleCase('le Mans')).toBe('Le Mans');
  });
});

describe('cleanStationAddress & isPostalGeoPlausible', () => {
  it('cleans malformed numbers, inverted numbers, orphan commas, 4-digit postals, and plus codes', () => {
    expect(cleanStationAddress('10 9 Rue de la Viabert')).toBe('9 Rue de la Viabert');
    expect(cleanStationAddress('0 Avenue du Bosphore')).toBe('Avenue du Bosphore');
    expect(cleanStationAddress('Place de la Mairie 0')).toBe('Place de la Mairie');
    expect(cleanStationAddress('23535 Av. du Chater')).toBe('Av. du Chater');
    expect(cleanStationAddress('Rue du Temple 140')).toBe('140 Rue du Temple');
    expect(cleanStationAddress('Esplanade Charles de Gaulle 2')).toBe('2 Esplanade Charles de Gaulle');
    expect(cleanStationAddress('Rue de Saint-Brieuc , 31, Saint-Gilles')).toBe(
      '31 Rue de Saint-Brieuc, Saint-Gilles'
    );
    expect(cleanStationAddress('Route de Saint Brieuc, , , Pacé')).toBe(
      'Route de Saint-Brieuc, Pacé'
    );
    expect(cleanStationAddress('1390 Tramoyes')).toBe('01390 Tramoyes');
    expect(cleanStationAddress('4001 Rue de la Belle-Epine, 35132 Vezin-le-Coquet')).toBe(
      '4001 Rue de la Belle-Epine, 35132 Vezin-le-Coquet'
    );
    expect(cleanStationAddress('46PJ+XR Pacé')).toBe('');
    expect(cleanStationAddress('-')).toBe('');
    expect(cleanStationAddress(null)).toBe('');
  });

  it('rejects records whose postal code contradicts GPS coordinates', () => {
    // 82370 (Tarn-et-Garonne) at Mionnay (01) coordinates MUST fail
    expect(isPostalGeoPlausible('82370 Labastide-Saint-Pierre', 45.88437, 4.89452)).toBe(false);
    // 01390 (Ain) at Mionnay MUST pass
    expect(isPostalGeoPlausible('Aire de Mionnay 01390 Mionnay', 45.88437, 4.89452)).toBe(true);
    // 35132 (Ille-et-Vilaine) at Vezin-le-Coquet MUST pass
    expect(isPostalGeoPlausible('4001 Rue de la Belle-Epine, 35132 Vezin-le-Coquet', 48.12, -1.76)).toBe(
      true
    );
  });
});

describe('isTestStationRecord & formatReadableStationName', () => {
  it('detects test/spare records', () => {
    expect(isTestStationRecord({ nom_station: '[TEST] - Apricom - Bron' })).toBe(true);
    expect(isTestStationRecord({ nom_station: 'Spare2' })).toBe(true);
    expect(isTestStationRecord({ nom_station: 'Tesla Supercharger Cleunay' })).toBe(false);
  });

  it('flags raw roaming/hash/generic names and builds readable fallback names', () => {
    expect(isRawTechnicalName('LFR1953EVCP02')).toBe(true);
    expect(isRawTechnicalName('Freshmile France/MCNYGZ')).toBe(true);
    expect(isRawTechnicalName('Zunder/304328')).toBe(true);
    expect(isRawTechnicalName('Qwello France SAS/9369552f-1234-5678')).toBe(true);
    expect(isRawTechnicalName('E-Flux - 3a7b4b06')).toBe(true);
    expect(isRawTechnicalName('69200 Vénissieux')).toBe(true);
    expect(isRawTechnicalName('FR*Y55')).toBe(true);
    expect(isRawTechnicalName('FR*FZD')).toBe(true);
    expect(isRawTechnicalName('JOzahcOX')).toBe(true);
    expect(isRawTechnicalName('Chm01')).toBe(true);
    expect(isRawTechnicalName('Voirie Publique')).toBe(true);
    expect(isRawTechnicalName('Qwello France SAS')).toBe(true);

    expect(
      formatReadableStationName('FR*Y55', 'Freshmile | FR*Y55', '12 Rue de Paris', 'Lyon')
    ).toBe('Freshmile — 12 Rue de Paris, Lyon');
    expect(
      formatReadableStationName('Speedy Public_rennes', 'Speedy', '', 'Rennes')
    ).toBe('Speedy Public Rennes');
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
