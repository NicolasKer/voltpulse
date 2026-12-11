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
    expect(toFrenchTitleCase('Saint Grégoire')).toBe('Saint-Grégoire');
    expect(toFrenchTitleCase('Geveze')).toBe('Gévezé');
    expect(toFrenchTitleCase('Vaulx en Vexin')).toBe('Vaulx-en-Velin');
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
    expect(cleanStationAddress('1390 Bressolles')).toBe('01390 Bressolles');
    expect(cleanStationAddress('1330 Ambérieux-en-Dombes')).toBe('01330 Ambérieux-en-Dombes');
    expect(cleanStationAddress('1330 Amberieux en Dombes (01)')).toBe('01330 Ambérieux-en-Dombes (01)');
    expect(cleanStationAddress('89 Rue du Marquis de Sallmard 1390 Tramoyes (01)')).toBe(
      '89 Rue du Marquis de Sallmard 01390 Tramoyes (01)'
    );
    expect(cleanStationAddress('30 Avenue de la Chaussairie 35131 35131 Chartres-de-Bretagne')).toBe(
      '30 Avenue de la Chaussairie 35131 Chartres-de-Bretagne'
    );
    expect(cleanStationAddress('3 Avenur Saint Exupery')).toBe('3 Avenue Saint-Exupéry');
    expect(cleanStationAddress('4001 Rue de la Belle-Epine, 35132 Vezin-le-Coquet')).toBe(
      '4001 Rue de la Belle-Épine, 35132 Vezin-le-Coquet'
    );
    expect(cleanStationAddress('5588 Centre de Contrôle Technique, 35760 Saint Grégoire')).toBe(
      'Centre de Contrôle Technique, 35760 Saint-Grégoire'
    );
    expect(cleanStationAddress('Route du Meuble_D637, 35520 Melesse')).toBe(
      'Route du Meuble D637, 35520 Melesse'
    );
    expect(cleanStationAddress('Rue Pasteur 34, 69300 Caluire')).toBe(
      '34 Rue Pasteur, 69300 Caluire'
    );
    expect(cleanStationAddress('34 Rue Pasteur 69bordeaux')).toBe('34 Rue Pasteur');
    expect(cleanStationAddress('Av Franklin Roosevelt 243')).toBe('243 Av Franklin Roosevelt');
    expect(cleanStationAddress('Avenue M Cachin 32')).toBe('32 Avenue M Cachin');
    expect(cleanStationAddress('Rue Newton(ZA Ecoparc) 8')).toBe('8 Rue Newton (ZA Ecoparc)');
    expect(cleanStationAddress('85, Rue Jules Vallès')).toBe('85 Rue Jules Vallès');
    expect(cleanStationAddress('Rue du Manoir de Servigné, 35132, Vezin-le-Coquet')).toBe(
      'Rue du Manoir de Servigné, 35132 Vezin-le-Coquet'
    );
    expect(cleanStationAddress('Rue du 8 Mai 1945')).toBe('Rue du 8 Mai 1945');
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
    expect(isRawTechnicalName('Qwello GmbH')).toBe(true);
    expect(isRawTechnicalName('Brn03')).toBe(true);
    expect(isRawTechnicalName('Sigerly-Chp02')).toBe(true);
    expect(isRawTechnicalName('LY*')).toBe(true);

    expect(
      formatReadableStationName('FRC03 -CHEMIN DES AUBÉPINES', 'SIGERLy', '', 'Francheville')
    ).toBe('Chemin des Aubépines');

    expect(
      formatReadableStationName('FR*Y55', 'Freshmile | FR*Y55', '12 Rue de Paris', 'Lyon')
    ).toBe('Freshmile — 12 Rue de Paris, Lyon');
    expect(
      formatReadableStationName('Vil10 - Centre', 'Villeurbanne', '4 Rue du Centre', 'Villeurbanne')
    ).toBe('Villeurbanne — Centre, Villeurbanne');
    expect(
      formatReadableStationName('Sigerly-Chp02', 'SIGERLy', '10 Avenue Jean Jaurès', 'Chaponost')
    ).toBe('SIGERLy — 10 Avenue Jean Jaurès, Chaponost');
    expect(
      formatReadableStationName('Fr-Denis-Materiaux-Saint-Jacques-de-la-Lande', 'EDF', '', 'Saint-Jacques-de-la-Lande')
    ).toBe('Denis Matériaux Saint-Jacques-de-la-Lande');
    expect(
      formatReadableStationName('50five-S Fr-35000 Rennes - Stade', '50five', '', 'Rennes')
    ).toBe('50five — Rennes - Stade');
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
    expect(
      formatReadableStationName('Denis-Matériaux-Mordelles', '50five', '', 'Mordelles')
    ).toBe('Denis Matériaux Mordelles');
    expect(
      formatReadableStationName('Sixense Lyon-C1', 'Sixense', '', 'Vaulx-en-Velin')
    ).toBe('Sixense Lyon');
    expect(
      formatReadableStationName('Rue Marius Grosso 23', '50five', '', 'Vaulx-en-Velin')
    ).toBe('23 Rue Marius Grosso');
    expect(
      formatReadableStationName('Vern-sur-Seich', 'Ouest Charge', '', 'Vern-sur-Seiche')
    ).toBe('Vern-sur-Seiche');
    expect(
      formatReadableStationName('Thorigne Fouillard', 'Ouest Charge', '', 'Thorigné-Fouillard')
    ).toBe('Thorigné-Fouillard');
    expect(
      formatReadableStationName('la Meziere', 'Ouest Charge', '', 'La Mézière')
    ).toBe('La Mézière');
    expect(
      formatReadableStationName('Hôtel Val de Soane', 'Freshmile', '', 'Caluire-et-Cuire')
    ).toBe('Hôtel Val de Saône');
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
