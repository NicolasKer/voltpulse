import { haversineKm } from '../services/irveApi';

export interface ShouldRecenterMapParams {
  centerLat: number;
  centerLon: number;
  mapCenterLat: number;
  mapCenterLon: number;
  hasRoute: boolean;
  isExplicitRecenter: boolean;
}

/**
 * Decides whether a location change or explicit recenter action should pan the Leaflet camera.
 */
export function shouldRecenterMap(params: ShouldRecenterMapParams): boolean {
  if (params.hasRoute) {
    return false;
  }
  if (params.isExplicitRecenter) {
    return true;
  }
  return (
    haversineKm(
      params.mapCenterLat,
      params.mapCenterLon,
      params.centerLat,
      params.centerLon
    ) > 0.05
  );
}

export interface ShouldApplyBackgroundGpsParams {
  isExploringMap: boolean;
  hasManualSelection: boolean;
  currentLocationSource: string;
  currentLat: number;
  currentLon: number;
  nextLat: number;
  nextLon: number;
  minMoveKm: number;
}

/**
 * Decides whether a background GPS fix should update the active query location,
 * avoiding hijacking the viewport when the user is panning or chose another city.
 */
export function shouldApplyBackgroundGpsToLocation(
  params: ShouldApplyBackgroundGpsParams
): boolean {
  if (params.isExploringMap || params.hasManualSelection) {
    return false;
  }
  if (params.minMoveKm > 0) {
    return (
      params.currentLocationSource === 'gps' &&
      haversineKm(
        params.currentLat,
        params.currentLon,
        params.nextLat,
        params.nextLon
      ) >= params.minMoveKm
    );
  }
  return true;
}
