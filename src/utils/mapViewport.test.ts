import { describe, expect, it } from 'vitest';
import {
  shouldApplyBackgroundGpsToLocation,
  shouldRecenterMap,
} from './mapViewport';

describe('shouldRecenterMap', () => {
  it('never recenters automatically while an itinerary route is active', () => {
    expect(
      shouldRecenterMap({
        centerLat: 48.1173,
        centerLon: -1.6778,
        mapCenterLat: 48.8566,
        mapCenterLon: 2.3522,
        hasRoute: true,
        isExplicitRecenter: true,
      })
    ).toBe(false);
  });

  it('always recenters on explicit user recenter requests', () => {
    expect(
      shouldRecenterMap({
        centerLat: 48.1173,
        centerLon: -1.6778,
        mapCenterLat: 48.1173,
        mapCenterLon: -1.6778,
        hasRoute: false,
        isExplicitRecenter: true,
      })
    ).toBe(true);
  });

  it('recenters when center shifted more than 50 meters from current map center', () => {
    expect(
      shouldRecenterMap({
        centerLat: 48.1173,
        centerLon: -1.6778,
        mapCenterLat: 48.12,
        mapCenterLon: -1.68,
        hasRoute: false,
        isExplicitRecenter: false,
      })
    ).toBe(true);

    expect(
      shouldRecenterMap({
        centerLat: 48.1173,
        centerLon: -1.6778,
        mapCenterLat: 48.11731,
        mapCenterLon: -1.67781,
        hasRoute: false,
        isExplicitRecenter: false,
      })
    ).toBe(false);
  });
});

describe('shouldApplyBackgroundGpsToLocation', () => {
  it('blocks background GPS updates while exploring map or after manual selection', () => {
    expect(
      shouldApplyBackgroundGpsToLocation({
        isExploringMap: true,
        hasManualSelection: false,
        currentLocationSource: 'gps',
        currentLat: 48.1173,
        currentLon: -1.6778,
        nextLat: 48.13,
        nextLon: -1.68,
        minMoveKm: 0.5,
      })
    ).toBe(false);

    expect(
      shouldApplyBackgroundGpsToLocation({
        isExploringMap: false,
        hasManualSelection: true,
        currentLocationSource: 'search',
        currentLat: 48.1173,
        currentLon: -1.6778,
        nextLat: 48.13,
        nextLon: -1.68,
        minMoveKm: 0,
      })
    ).toBe(false);
  });

  it('requires gps source and minimum move distance when minMoveKm > 0', () => {
    expect(
      shouldApplyBackgroundGpsToLocation({
        isExploringMap: false,
        hasManualSelection: false,
        currentLocationSource: 'search',
        currentLat: 48.1173,
        currentLon: -1.6778,
        nextLat: 48.13,
        nextLon: -1.68,
        minMoveKm: 0.5,
      })
    ).toBe(false);

    expect(
      shouldApplyBackgroundGpsToLocation({
        isExploringMap: false,
        hasManualSelection: false,
        currentLocationSource: 'gps',
        currentLat: 48.1173,
        currentLon: -1.6778,
        nextLat: 48.118,
        nextLon: -1.678,
        minMoveKm: 0.5,
      })
    ).toBe(false);

    expect(
      shouldApplyBackgroundGpsToLocation({
        isExploringMap: false,
        hasManualSelection: false,
        currentLocationSource: 'gps',
        currentLat: 48.1173,
        currentLon: -1.6778,
        nextLat: 48.126,
        nextLon: -1.6778,
        minMoveKm: 0.5,
      })
    ).toBe(true);
  });

  it('applies background startup GPS fix when minMoveKm is 0 and not exploring/manual', () => {
    expect(
      shouldApplyBackgroundGpsToLocation({
        isExploringMap: false,
        hasManualSelection: false,
        currentLocationSource: 'default',
        currentLat: 48.8566,
        currentLon: 2.3522,
        nextLat: 48.1173,
        nextLon: -1.6778,
        minMoveKm: 0,
      })
    ).toBe(true);
  });
});
