import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchDrivingRoute,
  parseOsrmTableResponse,
  projectStationOntoRoute,
  resolveDistanceOrigin,
  sampleRouteQueryCenters,
} from './routeApi';

describe('projectStationOntoRoute', () => {
  const polyline: [number, number][] = [
    [48.1173, -1.6778], // Rennes
    [47.65, -1.62],     // Midpoint
    [47.2184, -1.5536], // Nantes
  ];

  it('computes small detourKm when a station sits close to the corridor', () => {
    // Near midpoint ~47.65, -1.61 (~0.75 km off route)
    const proj = projectStationOntoRoute(47.65, -1.61, polyline);
    expect(proj.detourKm).toBeLessThan(1.5);
    expect(proj.alongRouteKm).toBeGreaterThan(45);
    expect(proj.alongRouteKm).toBeLessThan(60);
  });

  it('computes larger detourKm when a station is far from the route', () => {
    // 25+ km east of midpoint
    const proj = projectStationOntoRoute(47.65, -1.25, polyline);
    expect(proj.detourKm).toBeGreaterThan(20);
  });
});

describe('sampleRouteQueryCenters', () => {
  it('samples route endpoints and intermediate points without exceeding maxCenters', () => {
    const line: [number, number][] = [
      [48.1173, -1.6778],
      [48.3, 0.2],
      [48.8566, 2.3522],
    ];
    const centers = sampleRouteQueryCenters(line, 36, 10);
    expect(centers.length).toBeGreaterThanOrEqual(2);
    expect(centers.length).toBeLessThanOrEqual(10);
    expect(centers[0].lat).toBeCloseTo(48.1173, 3);
    expect(centers[centers.length - 1].lat).toBeCloseTo(48.8566, 3);
  });
});

describe('resolveDistanceOrigin', () => {
  const paceGps = { lat: 48.146, lon: -1.773 };

  it('uses GPS origin only when location.source is gps', () => {
    const gpsRes = resolveDistanceOrigin(
      { lat: 48.146, lon: -1.773, label: 'Pacé (GPS)', source: 'gps' },
      paceGps
    );
    expect(gpsRes).toEqual({ lat: 48.146, lon: -1.773, isGps: true });
  });

  it('uses searched or map center whenever user explicitly searches or pans elsewhere', () => {
    const rennesSearch = resolveDistanceOrigin(
      { lat: 48.1173, lon: -1.6778, label: 'Rennes', source: 'search' },
      paceGps
    );
    expect(rennesSearch).toEqual({ lat: 48.1173, lon: -1.6778, isGps: false });

    const pannedRes = resolveDistanceOrigin(
      { lat: 48.1173, lon: -1.6778, label: 'Zone carte', source: 'map' },
      paceGps
    );
    expect(pannedRes).toEqual({ lat: 48.1173, lon: -1.6778, isGps: false });

    const noGps = resolveDistanceOrigin(
      { lat: 48.1173, lon: -1.6778, label: 'Rennes', source: 'city' },
      null
    );
    expect(noGps).toEqual({ lat: 48.1173, lon: -1.6778, isGps: false });
  });
});

describe('parseOsrmTableResponse', () => {
  it('converts meters and seconds into rounded 0.1 km and minutes while ignoring nulls', () => {
    const parsed = parseOsrmTableResponse(
      ['vezin', 'cleunay', 'unreachable'],
      [0, 4574.7, 9273.9, null],
      [0, 412.4, 724.1, null]
    );
    expect(parsed.vezin).toEqual({ distanceKm: 4.6, durationMin: 7 });
    expect(parsed.cleunay).toEqual({ distanceKm: 9.3, durationMin: 12 });
    expect(parsed.unreachable).toBeUndefined();
  });
});

describe('fetchDrivingRoute fallback & failure handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const start = { lat: 48.1173, lon: -1.6778, label: 'Rennes' };
  const end = { lat: 47.2184, lon: -1.5536, label: 'Nantes' };

  it('falls back to OSRM when IGN routing fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('IGN error', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            routes: [
              {
                distance: 108400,
                duration: 4620,
                geometry: {
                  coordinates: [
                    [-1.6778, 48.1173],
                    [-1.5536, 47.2184],
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const route = await fetchDrivingRoute(start, end);
    expect(route.distanceKm).toBe(108.4);
    expect(route.durationMin).toBe(77);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws an explicit French error when both IGN and OSRM fail', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')));
    await expect(fetchDrivingRoute(start, end)).rejects.toThrow(/Itinéraire indisponible/i);
  });
});
