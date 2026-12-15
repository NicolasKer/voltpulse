import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifyPdcStatus,
  computeStationAvailability,
  fetchDynamicStatusesForPdcIds,
  formatRelativeTimestamp,
  isDynamicStatusStale,
  parseDynamicCsv,
  shouldReplaceDynamicStatus,
} from './availabilityApi';
import { PdcDynamicStatus } from '../types/charging';

describe('classifyPdcStatus', () => {
  it('prioritizes hors_service even when occupation_pdc is libre', () => {
    expect(classifyPdcStatus('hors_service', 'libre')).toBe('out_of_service');
    expect(classifyPdcStatus('HORS_SERVICE', 'inconnu')).toBe('out_of_service');
  });

  it('classifies libre as available and occupe/reserve as occupied', () => {
    expect(classifyPdcStatus('en_service', 'libre')).toBe('available');
    expect(classifyPdcStatus('en_service', 'occupe')).toBe('occupied');
    expect(classifyPdcStatus('en_service', 'reserve')).toBe('occupied');
    expect(classifyPdcStatus('inconnu', 'inconnu')).toBe('unknown');
    expect(classifyPdcStatus(null, null)).toBe('unknown');
  });
});

describe('isDynamicStatusStale & computeStationAvailability', () => {
  const mk = (
    idPdc: string,
    etatPdc: string,
    occupationPdc: string,
    horodatage: string | null
  ): PdcDynamicStatus => ({
    idPdc,
    etatPdc,
    occupationPdc,
    horodatage,
    classified: classifyPdcStatus(etatPdc, occupationPdc),
  });

  it('aggregates mixed available, occupied, and out-of-service points when fresh', () => {
    const nowMs = Date.parse('2026-11-23T12:00:00+00:00');
    const map: Record<string, PdcDynamicStatus> = {
      P1: mk('P1', 'en_service', 'libre', '2026-11-23T10:00:00+00:00'),
      P2: mk('P2', 'en_service', 'occupe', '2026-11-23T11:30:00+00:00'),
      P3: mk('P3', 'hors_service', 'libre', '2026-11-23T09:00:00+00:00'),
    };
    const res = computeStationAvailability(
      { pdcIds: ['P1', 'P2', 'P3', 'P4'], pointCount: 4 },
      map,
      nowMs
    );
    expect(res.status).toBe('available');
    expect(res.availableCount).toBe(1);
    expect(res.occupiedCount).toBe(1);
    expect(res.outOfServiceCount).toBe(1);
    expect(res.knownCount).toBe(3);
    expect(res.staleCount).toBe(0);
    expect(res.totalCount).toBe(4);
    expect(res.latestTimestamp).toBe('2026-11-23T11:30:00+00:00');
  });

  it('reports occupied when all known points are busy and out_of_service when all are broken', () => {
    const nowMs = Date.parse('2026-11-23T12:00:00+00:00');
    const busyMap: Record<string, PdcDynamicStatus> = {
      P1: mk('P1', 'en_service', 'occupe', '2026-11-23T11:00:00+00:00'),
      P2: mk('P2', 'hors_service', 'inconnu', '2026-11-23T11:00:00+00:00'),
    };
    expect(
      computeStationAvailability({ pdcIds: ['P1', 'P2'], pointCount: 2 }, busyMap, nowMs).status
    ).toBe('occupied');

    const downMap: Record<string, PdcDynamicStatus> = {
      P1: mk('P1', 'hors_service', 'libre', '2026-11-23T11:00:00+00:00'),
    };
    expect(
      computeStationAvailability({ pdcIds: ['P1'], pointCount: 1 }, downMap, nowMs).status
    ).toBe('out_of_service');

    expect(
      computeStationAvailability({ pdcIds: ['P1'], pointCount: 1 }, {}, nowMs).status
    ).toBe('unknown');
  });

  it('marks months-old frozen NW IECharge libre rows (Vezin-le-Coquet) as stale/unknown', () => {
    const nowMs = Date.parse('2026-12-11T02:00:00+00:00');
    const map: Record<string, PdcDynamicStatus> = {
      FRIENE35353A1: mk('FRIENE35353A1', 'en_service', 'libre', '2026-09-22T11:55:15.993000+00:00'),
      FRIENE35353A2: mk('FRIENE35353A2', 'en_service', 'libre', '2026-10-01T11:00:14.603000+00:00'),
      FRIENE35353A3: mk('FRIENE35353A3', 'en_service', 'libre', '2026-10-01T11:00:14.290000+00:00'),
      FRIENE35353A4: mk('FRIENE35353A4', 'en_service', 'libre', '2026-10-01T11:00:15.125000+00:00'),
    };
    const res = computeStationAvailability(
      {
        pdcIds: ['FRIENE35353A1', 'FRIENE35353A2', 'FRIENE35353A3', 'FRIENE35353A4'],
        pointCount: 4,
      },
      map,
      nowMs
    );
    expect(res.status).toBe('unknown');
    expect(res.availableCount).toBe(0);
    expect(res.knownCount).toBe(0);
    expect(res.staleCount).toBe(4);
    expect(res.latestTimestamp).toBe('2026-10-01T11:00:15.125000+00:00');
  });

  it('never marks explicit hors_service rows stale even when older than 72h', () => {
    const nowMs = Date.parse('2026-12-11T02:00:00+00:00');
    const map: Record<string, PdcDynamicStatus> = {
      FRELCE43UP: mk('FRELCE43UP', 'hors_service', 'inconnu', '2026-12-04T15:24:50+00:00'),
    };
    expect(isDynamicStatusStale(map.FRELCE43UP, nowMs)).toBe(false);
    const res = computeStationAvailability({ pdcIds: ['FRELCE43UP'], pointCount: 1 }, map, nowMs);
    expect(res.status).toBe('out_of_service');
    expect(res.outOfServiceCount).toBe(1);
    expect(res.staleCount).toBe(0);
  });

  it('excludes stale PDCs while preserving fresh ones and uses fresh latestTimestamp', () => {
    const nowMs = Date.parse('2026-12-11T02:00:00+00:00');
    const map: Record<string, PdcDynamicStatus> = {
      P_FRESH_1: mk('P_FRESH_1', 'en_service', 'libre', '2026-12-10T20:00:00+00:00'),
      P_FRESH_2: mk('P_FRESH_2', 'en_service', 'libre', '2026-12-10T19:30:00+00:00'),
      P_STALE: mk('P_STALE', 'en_service', 'libre', '2026-10-29T09:48:13+00:00'),
    };
    const res = computeStationAvailability(
      { pdcIds: ['P_FRESH_1', 'P_FRESH_2', 'P_STALE'], pointCount: 3 },
      map,
      nowMs
    );
    expect(res.status).toBe('available');
    expect(res.availableCount).toBe(2);
    expect(res.knownCount).toBe(2);
    expect(res.staleCount).toBe(1);
    expect(res.latestTimestamp).toBe('2026-12-10T20:00:00+00:00');
  });

  it('respects 72h boundary and treats missing timestamps as stale for libre', () => {
    const nowMs = Date.parse('2026-12-11T02:00:00+00:00');
    const thirtyEightHoursAgo = new Date(nowMs - 38 * 3600 * 1000).toISOString();
    const seventyThreeHoursAgo = new Date(nowMs - 73 * 3600 * 1000).toISOString();
    expect(isDynamicStatusStale(mk('P38', 'en_service', 'libre', thirtyEightHoursAgo), nowMs)).toBe(false);
    expect(isDynamicStatusStale(mk('P73', 'en_service', 'libre', seventyThreeHoursAgo), nowMs)).toBe(true);
    expect(isDynamicStatusStale(mk('PNULL', 'en_service', 'libre', null), nowMs)).toBe(true);
  });
});

describe('formatRelativeTimestamp', () => {
  it('formats tabular space-separated timestamps reliably', () => {
    const now = Date.parse('2026-11-23T12:45:00+00:00');
    expect(formatRelativeTimestamp('2026-11-23 12:33:00+00:00', now)).toBe('il y a 12 min');
    expect(formatRelativeTimestamp('2026-11-23 10:45:00+00:00', now)).toBe('il y a 2 h');
    expect(formatRelativeTimestamp(null, now)).toBe('Horodatage inconnu');
  });
});

describe('parseDynamicCsv & shouldReplaceDynamicStatus', () => {
  it('parses CRLF rows, quoted empty trailing columns, and keeps newest duplicate row', () => {
    const csv = [
      'id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage,etat_prise_type_2,etat_prise_type_combo_ccs,etat_prise_type_chademo,etat_prise_type_ef',
      'FRTSLE0COU5G,en_service,libre,2026-12-11 01:06:46.734876+00:00,inconnu,inconnu,inconnu,inconnu',
      'FRTSLE0COU3M,en_service,occupe,2026-12-11 01:14:23.307627+00:00,inconnu,inconnu,inconnu,inconnu',
      'FRTSLE0COU5G,en_service,occupe,2025-11-25 22:10:32,"","","",""',
      'FRTSLE0COU53,en_service,inconnu,2026-12-11 00:59:34+00:00,,,,',
      'FRTSLE0COU53,en_service,libre,2026-12-11 01:18:00+00:00,,,,',
    ].join('\r\n');

    const map = parseDynamicCsv(csv);
    expect(map.size).toBe(3);
    // Older 2025 duplicate later in file must NOT overwrite fresh 2026 libre status
    expect(map.get('FRTSLE0COU5G')?.classified).toBe('available');
    expect(map.get('FRTSLE0COU5G')?.horodatage).toBe('2026-12-11T01:06:46.734876+00:00');
    expect(map.get('FRTSLE0COU3M')?.classified).toBe('occupied');
    // Newer row later in file MUST update earlier inconnu status
    expect(map.get('FRTSLE0COU53')?.classified).toBe('available');
  });

  it('breaks timestamp ties in favor of known status over unknown', () => {
    const unknownEntry: PdcDynamicStatus = {
      idPdc: 'P1',
      etatPdc: 'en_service',
      occupationPdc: 'inconnu',
      horodatage: '2026-12-11T01:00:00+00:00',
      classified: 'unknown',
    };
    const knownEntry: PdcDynamicStatus = {
      idPdc: 'P1',
      etatPdc: 'en_service',
      occupationPdc: 'libre',
      horodatage: '2026-12-11T01:00:00+00:00',
      classified: 'available',
    };
    expect(shouldReplaceDynamicStatus(unknownEntry, knownEntry)).toBe(true);
    expect(shouldReplaceDynamicStatus(knownEntry, unknownEntry)).toBe(false);
  });
});

describe('fetchDynamicStatusesForPdcIds failure handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws an explicit error when live CSV and tabular fallback both fail', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
    await expect(
      fetchDynamicStatusesForPdcIds(['FRTST0001'], undefined, true)
    ).rejects.toThrow(/Disponibilité temps réel indisponible/i);
  });
});
