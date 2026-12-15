import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  Calculator,
  Crosshair,
  List,
  Map as MapIcon,
  QrCode,
  RefreshCw,
  Route,
  Search,
  Settings,
  SlidersHorizontal,
  Ticket,
  X,
  Zap,
} from 'lucide-react';
import {
  ChargeLogEntry,
  ChargingStation,
  DrivingRoute,
  FavoriteStation,
  GeoLocation,
  OcpiTariffEvaluation,
  PdcDynamicStatus,
  PowerMode,
  SearchFilters,
  SortBy,
  UserPriceOverride,
  VehicleProfile,
} from './types/charging';
import {
  applyPricingLayers,
  fetchStationsAlongRoute,
  fetchStationsAround,
  haversineKm,
  isRestrictedPrivateAccess,
} from './services/irveApi';
import {
  computeStationAvailability,
  fetchDynamicStatusesForPdcIds,
} from './services/availabilityApi';
import { fetchOcpiTariffIndex } from './services/ocpiTariffApi';
import {
  fetchDrivingDistancesToStations,
  fetchDrivingRoute,
  resolveDistanceOrigin,
  RoadDistanceEstimate,
} from './services/routeApi';
import {
  GeocodedPlace,
  reverseGeocodeFrenchPlace,
  searchFrenchPlaces,
} from './services/geocoderApi';
import {
  exportAllDataJson,
  hasSavedLocation,
  importAllDataJson,
  loadActiveSubscriptions,
  loadChargeLogs,
  loadCustomVehicles,
  loadFavorites,
  loadLastLocation,
  loadPriceOverrides,
  loadSearchFilters,
  loadVehicleProfile,
  resetAllLocalData,
  saveActiveSubscriptions,
  saveChargeLogs,
  saveCustomVehicles,
  saveFavorites,
  saveLastLocation,
  savePriceOverrides,
  saveSearchFilters,
  saveVehicleProfile,
} from './services/storage';
import { DEFAULT_VEHICLE_PROFILE, EvPreset } from './data/networkTariffs';
import {
  estimateTotalCostWithDetour,
  formatPriceKwh,
} from './utils/tariffParser';
import { shouldApplyBackgroundGpsToLocation } from './utils/mapViewport';
import {
  formatCount,
  formatDuration,
  formatFrenchNumber,
} from './utils/textFormat';
import { StationMap } from './components/StationMap';
import { StationCard } from './components/StationCard';
import { StationDetailModal } from './components/StationDetailModal';
import { ChargeLogModal, ChargeLogPrefill } from './components/ChargeLogModal';
import { SettingsModal } from './components/SettingsModal';
import { ShareModal } from './components/ShareModal';

const SimulatorView = React.lazy(() =>
  import('./components/SimulatorView').then((m) => ({ default: m.SimulatorView }))
);
const LogbookView = React.lazy(() =>
  import('./components/LogbookView').then((m) => ({ default: m.LogbookView }))
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PAGE_SIZE = 20;

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'stations' | 'simulator' | 'logbook'>('stations');
  const [viewMode, setViewMode] = useState<'split' | 'map' | 'list'>('split');

  const [location, setLocation] = useState<GeoLocation>(() => loadLastLocation());
  const [filters, setFilters] = useState<SearchFilters>(() => loadSearchFilters());
  const [vehicle, setVehicle] = useState<VehicleProfile>(() => loadVehicleProfile());
  const [customVehicles, setCustomVehicles] = useState<EvPreset[]>(() =>
    loadCustomVehicles()
  );
  const [overrides, setOverrides] = useState<Record<string, UserPriceOverride>>(() =>
    loadPriceOverrides()
  );
  const [favorites, setFavorites] = useState<FavoriteStation[]>(() => loadFavorites());
  const [logs, setLogs] = useState<ChargeLogEntry[]>(() => loadChargeLogs());
  const [activeSubscriptions, setActiveSubscriptions] = useState<string[]>(() =>
    loadActiveSubscriptions()
  );

  const [rawStations, setRawStations] = useState<ChargingStation[]>([]);
  const [localRawStations, setLocalRawStations] = useState<ChargingStation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isTruncated, setIsTruncated] = useState<boolean>(false);

  // QualiCharge live OCPI tariff index
  const [ocpiIndex, setOcpiIndex] = useState<Record<string, OcpiTariffEvaluation>>({});
  const [ocpiError, setOcpiError] = useState<boolean>(false);
  const [minuteTick, setMinuteTick] = useState<number>(0);

  // Search mode: around location vs along route
  const [searchMode, setSearchMode] = useState<'around' | 'route'>('around');
  const [routeOrigin, setRouteOrigin] = useState<GeoLocation | null>(null);
  const [originQuery, setOriginQuery] = useState<string>('');
  const originSelectedQueryRef = useRef<string>('');
  const originSeqRef = useRef<number>(0);
  const [originSuggestions, setOriginSuggestions] = useState<GeocodedPlace[]>([]);
  const [isSearchingOrigin, setIsSearchingOrigin] = useState<boolean>(false);
  const [originSearchError, setOriginSearchError] = useState<string | null>(null);
  const [routeDest, setRouteDest] = useState<GeoLocation | null>(null);
  const [destQuery, setDestQuery] = useState<string>('');
  const destSelectedQueryRef = useRef<string>('');
  const destSeqRef = useRef<number>(0);
  const [destSuggestions, setDestSuggestions] = useState<GeocodedPlace[]>([]);
  const [isSearchingDest, setIsSearchingDest] = useState<boolean>(false);
  const [destSearchError, setDestSearchError] = useState<string | null>(null);
  const [corridorKm, setCorridorKm] = useState<number>(5);
  const [activeRoute, setActiveRoute] = useState<DrivingRoute | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Search / Geocoding / Live GPS state
  const [searchQuery, setSearchQuery] = useState<string>(() =>
    location.source === 'search' || location.source === 'city' ? location.label : ''
  );
  const selectedQueryRef = useRef<string>(
    location.source === 'search' || location.source === 'city' ? location.label : ''
  );
  const searchSeqRef = useRef<number>(0);
  const [suggestions, setSuggestions] = useState<GeocodedPlace[]>([]);
  const [isSearchingPlace, setIsSearchingPlace] = useState<boolean>(false);
  const [placeSearchError, setPlaceSearchError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [isManualRefreshing, setIsManualRefreshing] = useState<boolean>(false);
  const [isLoadingRoad, setIsLoadingRoad] = useState<boolean>(false);
  const [roadDistanceDegraded, setRoadDistanceDegraded] = useState<boolean>(false);
  const [userGpsPos, setUserGpsPos] = useState<{
    lat: number;
    lon: number;
    accuracy?: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<
    'idle' | 'locating' | 'active' | 'denied' | 'insecure'
  >('idle');
  const [recenterTick, setRecenterTick] = useState<number>(0);
  const locationRef = useRef<GeoLocation>(location);
  locationRef.current = location;
  const userGpsPosRef = useRef(userGpsPos);
  userGpsPosRef.current = userGpsPos;
  const isExploringMapRef = useRef<boolean>(false);
  const hasManualLocationRef = useRef<boolean>(
    location.source === 'search' || location.source === 'city' || location.source === 'map'
  );

  // Dynamic availability state
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, PdcDynamicStatus>>({});
  const [isLoadingAvailability, setIsLoadingAvailability] = useState<boolean>(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [availabilityRefreshTick, setAvailabilityRefreshTick] = useState<number>(0);
  const bypassAvailCacheRef = useRef<boolean>(false);

  // Real driving road distances & durations anchored to user GPS when nearby
  const distanceOrigin = useMemo(
    () => resolveDistanceOrigin(location, userGpsPos),
    [location, userGpsPos]
  );
  const originKey = `${distanceOrigin.lat.toFixed(4)},${distanceOrigin.lon.toFixed(4)}`;
  const [roadDistanceState, setRoadDistanceState] = useState<{
    originKey: string;
    entries: Record<string, RoadDistanceEstimate>;
  }>({ originKey: '', entries: {} });

  // Modals & Selection
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsOpenAbout, setSettingsOpenAbout] = useState<boolean>(false);
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [logModalPrefill, setLogModalPrefill] = useState<ChargeLogPrefill | null>(null);
  const [isLogModalOpen, setIsLogModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // PWA install prompt
  const deferredInstallPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [canInstallApp, setCanInstallApp] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredInstallPromptRef.current = e as BeforeInstallPromptEvent;
      setCanInstallApp(true);
    };
    const onInstalled = () => {
      deferredInstallPromptRef.current = null;
      setCanInstallApp(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    const promptEvt = deferredInstallPromptRef.current;
    if (!promptEvt) return;
    deferredInstallPromptRef.current = null;
    await promptEvt.prompt();
    const { outcome } = await promptEvt.userChoice;
    if (outcome === 'accepted') {
      showToast('📲 VoltPulse installée sur votre écran d’accueil !');
      setCanInstallApp(false);
    }
  };

  // Load QualiCharge OCPI live hourly tariffs in background (don't abort shared singleton under StrictMode)
  useEffect(() => {
    let active = true;
    fetchOcpiTariffIndex()
      .then((idx) => {
        if (active) {
          setOcpiIndex(idx);
          setOcpiError(false);
        }
      })
      .catch(() => {
        if (active) setOcpiError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Re-evaluate time-of-day OCPI tariffs every minute so transitions (e.g. 09h / 20h) apply automatically
  useEffect(() => {
    const id = window.setInterval(() => {
      setMinuteTick((t) => t + 1);
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Load IRVE stations (around location OR along active driving route)
  const loadStations = useCallback(
    async (bypassCache = false): Promise<boolean> => {
      const controller = new AbortController();
      setIsLoading(true);
      setFetchError(null);
      try {
        if (bypassCache) {
          fetchOcpiTariffIndex(controller.signal, true)
            .then((idx) => {
              setOcpiIndex(idx);
              setOcpiError(false);
            })
            .catch(() => {
              setOcpiError(true);
            });
        }
        const isRouteQuery = searchMode === 'route' && Boolean(activeRoute);
        const res = isRouteQuery && activeRoute
          ? await fetchStationsAlongRoute(
              activeRoute,
              corridorKm,
              filters.powerMode,
              controller.signal
            )
          : await fetchStationsAround(
              location.lat,
              location.lon,
              filters.radiusKm,
              filters.powerMode,
              controller.signal,
              bypassCache
            );
        setRawStations(res.stations);
        if (!isRouteQuery) {
          setLocalRawStations(res.stations);
        }
        setIsTruncated(res.truncated);
        setLastSyncAt(new Date());
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return false;
        setFetchError(
          err instanceof Error
            ? err.message
            : 'Impossible de joindre la base nationale IRVE.'
        );
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [
      searchMode,
      activeRoute,
      corridorKm,
      location.lat,
      location.lon,
      filters.radiusKm,
      filters.powerMode,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      if (searchMode === 'route' && !activeRoute) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setFetchError(null);
      try {
        const isRouteQuery = searchMode === 'route' && Boolean(activeRoute);
        const res = isRouteQuery && activeRoute
          ? await fetchStationsAlongRoute(
              activeRoute,
              corridorKm,
              filters.powerMode,
              controller.signal
            )
          : await fetchStationsAround(
              location.lat,
              location.lon,
              filters.radiusKm,
              filters.powerMode,
              controller.signal
            );
        if (!active) return;
        setRawStations(res.stations);
        if (!isRouteQuery) {
          setLocalRawStations(res.stations);
        }
        setIsTruncated(res.truncated);
        setLastSyncAt(new Date());
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setFetchError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger les bornes IRVE.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    searchMode,
    activeRoute,
    corridorKm,
    location.lat,
    location.lon,
    filters.radiusKm,
    filters.powerMode,
  ]);

  // Debounced IGN origin autocomplete (for free departure in "Sur mon trajet" mode)
  useEffect(() => {
    const q = originQuery.trim();
    if (q.length < 2 || q === originSelectedQueryRef.current) {
      setOriginSuggestions([]);
      setIsSearchingOrigin(false);
      setOriginSearchError(null);
      return;
    }
    const controller = new AbortController();
    const mySeq = originSeqRef.current;
    setIsSearchingOrigin(true);
    setOriginSearchError(null);
    const timer = window.setTimeout(async () => {
      try {
        const places = await searchFrenchPlaces(q, controller.signal);
        if (originSeqRef.current === mySeq) {
          setOriginSuggestions(places);
          setOriginSearchError(null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (originSeqRef.current === mySeq) {
          setOriginSuggestions([]);
          setOriginSearchError(
            err instanceof Error ? err.message : 'Recherche de lieu indisponible.'
          );
        }
      } finally {
        if (originSeqRef.current === mySeq) {
          setIsSearchingOrigin(false);
        }
      }
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [originQuery]);

  // Debounced IGN destination autocomplete (for "Sur mon trajet" mode)
  useEffect(() => {
    const q = destQuery.trim();
    if (q.length < 2 || q === destSelectedQueryRef.current) {
      setDestSuggestions([]);
      setIsSearchingDest(false);
      setDestSearchError(null);
      return;
    }
    const controller = new AbortController();
    const mySeq = destSeqRef.current;
    setIsSearchingDest(true);
    setDestSearchError(null);
    const timer = window.setTimeout(async () => {
      try {
        const places = await searchFrenchPlaces(q, controller.signal);
        if (destSeqRef.current === mySeq) {
          setDestSuggestions(places);
          setDestSearchError(null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (destSeqRef.current === mySeq) {
          setDestSuggestions([]);
          setDestSearchError(
            err instanceof Error ? err.message : 'Recherche de lieu indisponible.'
          );
        }
      } finally {
        if (destSeqRef.current === mySeq) {
          setIsSearchingDest(false);
        }
      }
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [destQuery]);

  // Debounced IGN place autocomplete
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2 || q === selectedQueryRef.current) {
      setSuggestions([]);
      setIsSearchingPlace(false);
      setPlaceSearchError(null);
      return;
    }

    const controller = new AbortController();
    const mySeq = searchSeqRef.current;
    setIsSearchingPlace(true);
    setPlaceSearchError(null);
    const timer = window.setTimeout(async () => {
      try {
        const places = await searchFrenchPlaces(q, controller.signal);
        if (searchSeqRef.current === mySeq) {
          setSuggestions(places);
          setPlaceSearchError(null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (searchSeqRef.current === mySeq) {
          setSuggestions([]);
          setPlaceSearchError(
            err instanceof Error ? err.message : 'Recherche de lieu indisponible.'
          );
        }
      } finally {
        if (searchSeqRef.current === mySeq) {
          setIsSearchingPlace(false);
        }
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Reset pagination whenever search context or filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, location.lat, location.lon, searchMode, activeRoute]);

  // Persist user changes
  const updateLocation = useCallback((next: GeoLocation) => {
    setLocation(next);
    saveLastLocation(next);
  }, []);

  const updateFilters = useCallback(
    (updater: React.SetStateAction<SearchFilters>) => {
      setFilters((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveSearchFilters(next);
        return next;
      });
    },
    []
  );

  const updateVehicle = (next: VehicleProfile) => {
    setVehicle(next);
    saveVehicleProfile(next);
  };

  const handleAddCustomVehicle = (preset: EvPreset) => {
    setCustomVehicles((prev) => {
      const next = [...prev, preset];
      saveCustomVehicles(next);
      return next;
    });
    updateVehicle({
      ...vehicle,
      name: preset.name,
      batteryKwh: preset.batteryKwh,
      maxDcKw: preset.maxDcKw,
      consumptionKwhPer100: preset.consumptionKwhPer100,
    });
    showToast(`🚗 Véhicule ajouté : ${preset.name.split(' (')[0]}`);
  };

  const handleDeleteCustomVehicle = (id: string) => {
    const deleted = customVehicles.find((v) => v.id === id);
    setCustomVehicles((prev) => {
      const next = prev.filter((v) => v.id !== id);
      saveCustomVehicles(next);
      return next;
    });
    if (deleted && vehicle.name === deleted.name) {
      updateVehicle({
        ...DEFAULT_VEHICLE_PROFILE,
        startSoc: vehicle.startSoc,
        targetSoc: vehicle.targetSoc,
        homeTariffPerKwh: vehicle.homeTariffPerKwh,
      });
    }
    showToast('Véhicule supprimé');
  };

  const handleToggleSubscription = (planId: string) => {
    setActiveSubscriptions((prev) => {
      const next = prev.includes(planId)
        ? prev.filter((id) => id !== planId)
        : [...prev, planId];
      saveActiveSubscriptions(next);
      return next;
    });
  };

  const handleComputeRoute = async (
    explicitDest?: GeoLocation,
    explicitOrigin?: GeoLocation
  ) => {
    setRouteError(null);
    let start: GeoLocation | null = explicitOrigin || routeOrigin || null;
    if (!start) {
      const originTrimmed = originQuery.trim();
      if (originTrimmed.length >= 2) {
        if (originSuggestions.length > 0) {
          const top = originSuggestions[0];
          start = {
            lat: top.lat,
            lon: top.lon,
            label: top.city || top.label,
            source: 'search',
          };
        } else {
          setIsLoadingRoute(true);
          try {
            const found = await searchFrenchPlaces(originTrimmed);
            if (found.length === 0) {
              setIsLoadingRoute(false);
              setRouteError('Lieu de départ introuvable en France.');
              return;
            }
            start = {
              lat: found[0].lat,
              lon: found[0].lon,
              label: found[0].city || found[0].label,
              source: 'search',
            };
          } catch {
            setIsLoadingRoute(false);
            setRouteError('Erreur lors de la recherche du lieu de départ.');
            return;
          }
        }
      } else {
        start = location;
      }
    }

    let dest = explicitDest || routeDest || null;
    if (!dest) {
      const trimmed = destQuery.trim();
      if (trimmed.length < 2) {
        setRouteError('Indiquez une ville ou adresse de destination.');
        return;
      }
      if (destSuggestions.length > 0) {
        const top = destSuggestions[0];
        dest = {
          lat: top.lat,
          lon: top.lon,
          label: top.city || top.label,
          source: 'search',
        };
      } else {
        setIsLoadingRoute(true);
        try {
          const found = await searchFrenchPlaces(trimmed);
          if (found.length === 0) {
            setIsLoadingRoute(false);
            setRouteError('Destination introuvable en France.');
            return;
          }
          dest = {
            lat: found[0].lat,
            lon: found[0].lon,
            label: found[0].city || found[0].label,
            source: 'search',
          };
        } catch {
          setIsLoadingRoute(false);
          setRouteError('Erreur lors de la recherche de destination.');
          return;
        }
      }
    }

    originSeqRef.current += 1;
    destSeqRef.current += 1;
    setOriginSuggestions([]);
    setDestSuggestions([]);
    setOriginSearchError(null);
    setDestSearchError(null);
    if (start.source === 'gps') {
      setRouteOrigin(null);
      originSelectedQueryRef.current = '';
      setOriginQuery('');
    } else if (explicitOrigin || routeOrigin || originQuery.trim().length >= 2) {
      setRouteOrigin(start);
      originSelectedQueryRef.current = start.label;
      setOriginQuery(start.label);
    }
    setRouteDest(dest);
    destSelectedQueryRef.current = dest.label;
    setDestQuery(dest.label);
    setIsLoadingRoute(true);
    try {
      const route = await fetchDrivingRoute(start, dest);
      setActiveRoute(route);
      setSearchMode('route');
      updateFilters((prev) =>
        prev.sortBy === 'route_order' ? prev : { ...prev, sortBy: 'route_order' }
      );
      showToast(`🛣️ Trajet tracé : ${formatFrenchNumber(route.distanceKm, 1, 1)}\u00A0km (~${formatDuration(route.durationMin)})`);
    } catch (err) {
      setRouteError(
        err instanceof Error ? err.message : 'Impossible de calculer le trajet.'
      );
    } finally {
      setIsLoadingRoute(false);
    }
  };

  const handleSwapRouteEndpoints = () => {
    const currentStart = routeOrigin ?? activeRoute?.start ?? location;
    const currentEnd = routeDest ?? activeRoute?.end ?? null;
    if (!currentEnd && destQuery.trim().length < 2) {
      showToast('Indiquez d’abord une destination pour inverser le trajet.');
      return;
    }

    originSeqRef.current += 1;
    destSeqRef.current += 1;
    setOriginSuggestions([]);
    setDestSuggestions([]);

    if (currentEnd) {
      setRouteOrigin(currentEnd);
      originSelectedQueryRef.current = currentEnd.label;
      setOriginQuery(currentEnd.label);
      setRouteDest(currentStart);
      destSelectedQueryRef.current = currentStart.label;
      setDestQuery(currentStart.label);
      void handleComputeRoute(currentStart, currentEnd);
      return;
    }

    const nextOriginText = destQuery.trim();
    const nextDestText = originQuery.trim() || currentStart.label;
    setRouteOrigin(null);
    originSelectedQueryRef.current = nextOriginText;
    setOriginQuery(nextOriginText);
    setRouteDest(currentStart);
    destSelectedQueryRef.current = nextDestText;
    setDestQuery(nextDestText);
  };

  const handleClearRoute = () => {
    setActiveRoute(null);
    destSeqRef.current += 1;
    destSelectedQueryRef.current = '';
    setRouteDest(null);
    setDestQuery('');
    setDestSuggestions([]);
    setRouteError(null);
    setSearchMode('around');
    setRecenterTick((t) => t + 1);
    updateFilters((prev) =>
      prev.sortBy === 'route_order' ? { ...prev, sortBy: 'total_cost' } : prev
    );
  };

  const handleApplyPlace = useCallback(
    (place: GeocodedPlace) => {
      const label = place.city || place.label;
      searchSeqRef.current += 1;
      hasManualLocationRef.current = true;
      isExploringMapRef.current = false;
      selectedQueryRef.current = label;
      setIsSearchingPlace(false);
      setSearchQuery(label);
      setSuggestions([]);
      setLocation({
        lat: place.lat,
        lon: place.lon,
        label,
        source: 'search',
      });
      saveLastLocation({
        lat: place.lat,
        lon: place.lon,
        label,
        source: 'search',
      });
      setRecenterTick((t) => t + 1);
    },
    []
  );

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    if (suggestions.length > 0) {
      handleApplyPlace(suggestions[0]);
      return;
    }
    setIsSearchingPlace(true);
    try {
      const places = await searchFrenchPlaces(q);
      setPlaceSearchError(null);
      if (places.length > 0) {
        handleApplyPlace(places[0]);
      } else {
        showToast('Aucun lieu trouvé pour cette recherche.');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Service de recherche de lieu indisponible.';
      setPlaceSearchError(msg);
      showToast(msg);
    } finally {
      setIsSearchingPlace(false);
    }
  };

  const handleTopbarRefresh = async () => {
    setIsManualRefreshing(true);
    bypassAvailCacheRef.current = true;
    setAvailabilityRefreshTick((t) => t + 1);
    const ok = await loadStations(true);
    const now = new Date();
    const hhmm = now.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    if (ok) {
      setLastSyncAt(now);
      showToast(`✅ Données actualisées à ${hhmm}`);
    } else {
      showToast('⚠️ Échec de l’actualisation des données');
    }
    setIsManualRefreshing(false);
  };

  const applyGpsCoords = useCallback(
    async (
      lat: number,
      lon: number,
      accuracy: number | undefined,
      options: { notify: boolean; explicit: boolean }
    ) => {
      setUserGpsPos({ lat, lon, accuracy });
      setGpsStatus('active');

      if (!options.explicit && (isExploringMapRef.current || hasManualLocationRef.current)) {
        return;
      }

      if (options.explicit) {
        isExploringMapRef.current = false;
        hasManualLocationRef.current = false;
        setRecenterTick((t) => t + 1);
      }

      searchSeqRef.current += 1;
      selectedQueryRef.current = '';
      setSearchQuery('');
      setSuggestions([]);
      updateLocation({
        lat,
        lon,
        label: 'Ma position',
        source: 'gps',
      });
      if (options.notify) {
        showToast('📍 Position GPS détectée');
      }
      const city = await reverseGeocodeFrenchPlace(lat, lon);
      if (
        city &&
        locationRef.current.source === 'gps' &&
        !isExploringMapRef.current &&
        Math.abs(locationRef.current.lat - lat) < 0.0001 &&
        Math.abs(locationRef.current.lon - lon) < 0.0001
      ) {
        updateLocation({
          lat,
          lon,
          label: `${city} (GPS)`,
          source: 'gps',
        });
      }
    },
    [showToast, updateLocation]
  );

  const requestGps = useCallback(
    (silent = false) => {
      if (!silent) {
        isExploringMapRef.current = false;
        hasManualLocationRef.current = false;
        searchSeqRef.current += 1;
        selectedQueryRef.current = '';
        setSearchQuery('');
        setSuggestions([]);
        const cachedGps = userGpsPosRef.current;
        if (cachedGps) {
          updateLocation({
            lat: cachedGps.lat,
            lon: cachedGps.lon,
            label:
              locationRef.current.source === 'gps'
                ? locationRef.current.label
                : 'Ma position',
            source: 'gps',
          });
          setRecenterTick((t) => t + 1);
        }
      }
      if (!('geolocation' in navigator)) {
        setGpsStatus('denied');
        if (!silent) {
          showToast('Géolocalisation non disponible sur ce navigateur.');
        }
        return;
      }
      if (!window.isSecureContext) {
        setGpsStatus('insecure');
        if (!silent) {
          showToast('GPS bloqué hors HTTPS (utilisez localhost ou HTTPS).');
        }
        return;
      }
      setGpsStatus('locating');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void applyGpsCoords(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy,
            { notify: !silent, explicit: !silent }
          );
        },
        (err) => {
          setGpsStatus(err.code === 1 ? 'denied' : 'idle');
          if (!silent) {
            showToast(
              err.code === 1
                ? 'Accès GPS refusé — autorisez la localisation ou choisissez une ville.'
                : 'Position GPS indisponible pour le moment.'
            );
          }
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    },
    [applyGpsCoords, showToast, updateLocation]
  );

  // Auto-geolocate on startup when permitted or on first visit
  useEffect(() => {
    if (!window.isSecureContext || !('geolocation' in navigator)) return;
    const savedAlready = hasSavedLocation();
    const prefersGps = locationRef.current.source === 'gps';

    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((perm) => {
          if (
            perm.state === 'granted' ||
            (!savedAlready && perm.state === 'prompt') ||
            (prefersGps && perm.state === 'prompt')
          ) {
            requestGps(true);
          }
        })
        .catch(() => {
          if (!savedAlready || prefersGps) requestGps(true);
        });
    } else if (!savedAlready || prefersGps) {
      requestGps(true);
    }
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watch position continuously while user is in GPS mode
  useEffect(() => {
    if (
      location.source !== 'gps' ||
      gpsStatus !== 'active' ||
      !window.isSecureContext ||
      !('geolocation' in navigator)
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLon = pos.coords.longitude;
        setUserGpsPos({
          lat: nextLat,
          lon: nextLon,
          accuracy: pos.coords.accuracy,
        });
        if (
          shouldApplyBackgroundGpsToLocation({
            isExploringMap: isExploringMapRef.current,
            hasManualSelection: hasManualLocationRef.current,
            currentLocationSource: locationRef.current.source ?? 'default',
            currentLat: locationRef.current.lat,
            currentLon: locationRef.current.lon,
            nextLat,
            nextLon,
            minMoveKm: 0.5,
          })
        ) {
          void applyGpsCoords(nextLat, nextLon, pos.coords.accuracy, {
            notify: false,
            explicit: false,
          });
        }
      },
      () => {
        // Ignore transient watch timeouts
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [location.source, gpsStatus, applyGpsCoords]);

  // Progressive dynamic availability fetch for loaded stations
  useEffect(() => {
    if (rawStations.length === 0) {
      setIsLoadingAvailability(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    const prioritizedPdcIds = [...rawStations]
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .flatMap((s) => s.pdcIds);

    if (prioritizedPdcIds.length === 0) {
      setIsLoadingAvailability(false);
      return;
    }

    const bypass = bypassAvailCacheRef.current;
    bypassAvailCacheRef.current = false;

    const run = async () => {
      setIsLoadingAvailability(true);
      try {
        const fetched = await fetchDynamicStatusesForPdcIds(
          prioritizedPdcIds,
          controller.signal,
          bypass
        );
        if (!active) return;
        setAvailabilityMap((prev) => ({ ...prev, ...fetched }));
        setAvailabilityError(null);
        setLastSyncAt(new Date());
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        const idSet = new Set(prioritizedPdcIds);
        setAvailabilityMap((prev) => {
          let changed = false;
          const next: Record<string, PdcDynamicStatus> = {};
          for (const [k, v] of Object.entries(prev)) {
            if (idSet.has(k)) {
              changed = true;
            } else {
              next[k] = v;
            }
          }
          return changed ? next : prev;
        });
        setAvailabilityError(
          err instanceof Error
            ? err.message
            : 'Disponibilité temps réel indisponible.'
        );
      } finally {
        if (active) setIsLoadingAvailability(false);
      }
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [rawStations, availabilityRefreshTick]);

  const handleRefreshStationAvailability = useCallback(
    async (station: ChargingStation): Promise<boolean> => {
      if (station.pdcIds.length === 0) return false;
      try {
        const fetched = await fetchDynamicStatusesForPdcIds(
          station.pdcIds,
          undefined,
          true
        );
        const nextAvail = computeStationAvailability(station, fetched);
        setAvailabilityMap((prev) => ({ ...prev, ...fetched }));
        setAvailabilityError(null);
        if (nextAvail.knownCount === 0 && nextAvail.staleCount > 0) {
          showToast('⚠️ Données opérateur trop anciennes (état non fiable)');
        } else {
          showToast('🔄 Disponibilité vérifiée');
        }
        return true;
      } catch {
        showToast('Impossible d’actualiser la disponibilité pour le moment.');
        return false;
      }
    },
    [showToast]
  );

  const isRouteActive = searchMode === 'route' && Boolean(activeRoute);

  // Real driving distances from origin (GPS if active nearby, else searched center) via OSRM Table API
  useEffect(() => {
    if (isRouteActive || rawStations.length === 0) {
      setRoadDistanceDegraded(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    const ordered = [...rawStations].sort(
      (a, b) =>
        haversineKm(distanceOrigin.lat, distanceOrigin.lon, a.lat, a.lon) -
        haversineKm(distanceOrigin.lat, distanceOrigin.lon, b.lat, b.lon)
    );

    const run = async () => {
      setIsLoadingRoad(true);
      try {
        const fetched = await fetchDrivingDistancesToStations(
          distanceOrigin,
          ordered,
          controller.signal
        );
        if (!active) return;
        setRoadDistanceState({ originKey, entries: fetched });
        setRoadDistanceDegraded(ordered.length > 0 && Object.keys(fetched).length === 0);
      } catch {
        if (!active) return;
        // Fallback cleanly to Haversine straight-line distanceKm and settle originKey
        setRoadDistanceState({ originKey, entries: {} });
        setRoadDistanceDegraded(true);
      } finally {
        if (active) setIsLoadingRoad(false);
      }
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [rawStations, isRouteActive, distanceOrigin.lat, distanceOrigin.lon, originKey]);

  const isRoadPending =
    !isRouteActive &&
    rawStations.length > 0 &&
    (isLoadingRoad || roadDistanceState.originKey !== originKey);
  const isStationsSettling = isLoading || isRoadPending;

  // Apply user price overrides + active subscriptions + OCPI + live dynamic availability + road distances + client filters + sorting
  const stationsEnriched = useMemo(() => {
    void minuteTick;
    const withPricing = applyPricingLayers(
      rawStations,
      overrides,
      activeSubscriptions,
      ocpiIndex,
      new Date()
    );
    const hasRoadMap = !isRouteActive && roadDistanceState.originKey === originKey;
    return withPricing.map((st) => {
      const road = hasRoadMap ? roadDistanceState.entries[st.id] : undefined;
      return {
        ...st,
        roadDistanceKm: road?.distanceKm,
        roadDurationMin: road?.durationMin,
        availability: computeStationAvailability(st, availabilityMap),
      };
    });
  }, [
    rawStations,
    overrides,
    activeSubscriptions,
    ocpiIndex,
    availabilityMap,
    minuteTick,
    isRouteActive,
    roadDistanceState,
    originKey,
  ]);

  const visibleStations = useMemo(() => {
    const isRouteActive = searchMode === 'route' && Boolean(activeRoute);
    const filtered = stationsEnriched.filter((st) => {
      if (
        !isRouteActive &&
        (haversineKm(location.lat, location.lon, st.lat, st.lon) > filters.radiusKm ||
          (st.roadDistanceKm !== undefined && st.roadDistanceKm > filters.radiusKm))
      ) {
        return false;
      }
      if (filters.publicOnly && isRestrictedPrivateAccess(st)) {
        return false;
      }
      if (filters.cbOnly && !st.paymentCb) return false;
      if (filters.knownPriceOnly && st.resolvedPrice.pricePerKwh === null) {
        return false;
      }
      if (filters.availableOnly && st.availability?.status !== 'available') {
        return false;
      }
      if (
        filters.maxPricePerKwh !== null &&
        (st.resolvedPrice.pricePerKwh === null ||
          st.resolvedPrice.pricePerKwh > filters.maxPricePerKwh)
      ) {
        return false;
      }
      return true;
    });

    const totalCostCache = new Map<string, number | null>();
    if (filters.sortBy === 'total_cost') {
      for (const st of filtered) {
        totalCostCache.set(st.id, estimateTotalCostWithDetour(st, vehicle).totalEffectiveEur);
      }
    }

    const effectiveDist = (st: ChargingStation) =>
      st.routeDetourKm ?? st.roadDistanceKm ?? st.distanceKm;

    const usabilityRank = (st: ChargingStation) => {
      if (st.availability?.status === 'out_of_service') return 2;
      if (st.availability?.status === 'occupied') return 1;
      return 0;
    };

    filtered.sort((a, b) => {
      if (filters.sortBy === 'route_order') {
        return (a.alongRouteKm ?? effectiveDist(a)) - (b.alongRouteKm ?? effectiveDist(b));
      }

      const rankDiff = usabilityRank(a) - usabilityRank(b);
      if (rankDiff !== 0) return rankDiff;

      if (filters.sortBy === 'price') {
        const pa = a.resolvedPrice.pricePerKwh;
        const pb = b.resolvedPrice.pricePerKwh;
        if (pa !== null && pb !== null && pa !== pb) return pa - pb;
        if (pa !== null && pb === null) return -1;
        if (pa === null && pb !== null) return 1;
        return effectiveDist(a) - effectiveDist(b);
      }
      if (filters.sortBy === 'total_cost') {
        const ta = totalCostCache.get(a.id) ?? null;
        const tb = totalCostCache.get(b.id) ?? null;
        if (ta !== null && tb !== null && ta !== tb) return ta - tb;
        if (ta !== null && tb === null) return -1;
        if (ta === null && tb !== null) return 1;
        return effectiveDist(a) - effectiveDist(b);
      }
      if (filters.sortBy === 'power') {
        if (b.maxPowerKw !== a.maxPowerKw) return b.maxPowerKw - a.maxPowerKw;
        return effectiveDist(a) - effectiveDist(b);
      }
      return effectiveDist(a) - effectiveDist(b);
    });

    return filtered;
  }, [
    stationsEnriched,
    filters,
    searchMode,
    activeRoute,
    vehicle,
    location.lat,
    location.lon,
  ]);

  const simulatorStations = useMemo(() => {
    if (searchMode !== 'route') return visibleStations;
    const base = localRawStations.length > 0 ? localRawStations : rawStations;
    const withPricing = applyPricingLayers(
      base,
      overrides,
      activeSubscriptions,
      ocpiIndex,
      new Date()
    );
    const hasRoadMap = roadDistanceState.originKey === originKey;
    return withPricing
      .map((st) => {
        const road = hasRoadMap ? roadDistanceState.entries[st.id] : undefined;
        return {
          ...st,
          roadDistanceKm: road?.distanceKm,
          roadDurationMin: road?.durationMin,
          availability: computeStationAvailability(st, availabilityMap),
        };
      })
      .filter((st) => {
        if (
          haversineKm(location.lat, location.lon, st.lat, st.lon) > filters.radiusKm ||
          (st.roadDistanceKm !== undefined && st.roadDistanceKm > filters.radiusKm)
        ) {
          return false;
        }
        if (filters.publicOnly && isRestrictedPrivateAccess(st)) {
          return false;
        }
        return true;
      });
  }, [
    searchMode,
    visibleStations,
    localRawStations,
    rawStations,
    overrides,
    activeSubscriptions,
    ocpiIndex,
    roadDistanceState,
    originKey,
    availabilityMap,
    location.lat,
    location.lon,
    filters.radiusKm,
    filters.publicOnly,
  ]);

  const sectorStats = useMemo(() => {
    const prices = visibleStations
      .filter(
        (s) =>
          s.resolvedPrice.pricePerKwh !== null &&
          (s.resolvedPrice.pricePerKwh > 0 || s.isFree || s.resolvedPrice.tier === 'free')
      )
      .map((s) => s.resolvedPrice.pricePerKwh as number);
    const totalPoints = visibleStations.reduce((sum, s) => sum + s.pointCount, 0);
    const availableStationsCount = visibleStations.filter(
      (s) => s.availability?.status === 'available'
    ).length;
    const knownAvailCount = visibleStations.filter(
      (s) => (s.availability?.knownCount ?? 0) > 0
    ).length;

    if (prices.length === 0) {
      return {
        cheapest: null as number | null,
        average: null as number | null,
        pricedCount: 0,
        totalPoints,
        availableStationsCount,
        knownAvailCount,
      };
    }
    const cheapest = Math.min(...prices);
    const average =
      Math.round((prices.reduce((a, b) => a + b, 0) / prices.length) * 1000) / 1000;
    return {
      cheapest,
      average,
      pricedCount: prices.length,
      totalPoints,
      availableStationsCount,
      knownAvailCount,
    };
  }, [visibleStations]);

  const selectedStation = useMemo(
    () => stationsEnriched.find((s) => s.id === selectedStationId) || null,
    [stationsEnriched, selectedStationId]
  );

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.id)),
    [favorites]
  );

  const handleToggleFavorite = (station: ChargingStation) => {
    setFavorites((prev) => {
      const exists = prev.some((f) => f.id === station.id);
      const next = exists
        ? prev.filter((f) => f.id !== station.id)
        : [
            {
              id: station.id,
              name: station.name,
              brand: station.brand,
              operator: station.operator,
              address: station.address,
              city: station.city,
              lat: station.lat,
              lon: station.lon,
              maxPowerKw: station.maxPowerKw,
              connectors: station.connectors,
              lastKnownPricePerKwh: station.resolvedPrice.pricePerKwh,
              lastKnownSource: station.resolvedPrice.source,
              isFree: station.isFree || station.resolvedPrice.tier === 'free',
              savedAt: new Date().toISOString(),
            },
            ...prev,
          ];
      saveFavorites(next);
      showToast(exists ? 'Retirée des favoris' : '❤️ Borne ajoutée aux favoris');
      return next;
    });
  };

  const handleSaveOverride = (
    station: ChargingStation,
    pricePerKwh: number,
    note: string
  ) => {
    const next: Record<string, UserPriceOverride> = {
      ...overrides,
      [station.id]: {
        stationId: station.id,
        stationName: station.name,
        pricePerKwh,
        note: note || undefined,
        updatedAt: new Date().toISOString(),
      },
    };
    setOverrides(next);
    savePriceOverrides(next);
    showToast(`✓ Tarif vérifié enregistré : ${formatPriceKwh(pricePerKwh, true)}`);
  };

  const handleDeleteOverride = (stationId: string) => {
    const next = { ...overrides };
    delete next[stationId];
    setOverrides(next);
    savePriceOverrides(next);
    showToast('Tarif réinitialisé sur la référence IRVE/réseau');
  };

  const handleSaveChargeLog = (
    entryData: Omit<ChargeLogEntry, 'id'>,
    alsoSaveOverride: boolean
  ) => {
    const entry: ChargeLogEntry = {
      ...entryData,
      id: `chg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    };
    const nextLogs = [entry, ...logs];
    setLogs(nextLogs);
    saveChargeLogs(nextLogs);

    if (alsoSaveOverride && entry.stationId) {
      const nextOv: Record<string, UserPriceOverride> = {
        ...overrides,
        [entry.stationId]: {
          stationId: entry.stationId,
          stationName: entry.stationName,
          pricePerKwh: entry.pricePerKwh,
          note: entry.notes || 'Relevé depuis une recharge',
          updatedAt: new Date().toISOString(),
        },
      };
      setOverrides(nextOv);
      savePriceOverrides(nextOv);
    }

    showToast('⚡ Recharge ajoutée à votre carnet');
  };

  const handleDeleteLog = (id: string) => {
    const next = logs.filter((l) => l.id !== id);
    setLogs(next);
    saveChargeLogs(next);
    showToast('Recharge supprimée');
  };

  const handleExportJson = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltpulse-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('💾 Sauvegarde JSON téléchargée');
  };

  const handleImportJson = (text: string) => {
    try {
      const restored = importAllDataJson(text);
      setVehicle(restored.vehicle);
      setCustomVehicles(restored.customVehicles || []);
      setOverrides(restored.overrides);
      setFavorites(restored.favorites);
      setLogs(restored.logs);
      setActiveSubscriptions(restored.subscriptions || []);
      showToast('✅ Sauvegarde importée avec succès');
    } catch {
      showToast('❌ Fichier JSON invalide');
    }
  };

  const handleResetAll = () => {
    resetAllLocalData();
    setVehicle(loadVehicleProfile());
    setCustomVehicles([]);
    setOverrides({});
    setFavorites([]);
    setLogs([]);
    setActiveSubscriptions([]);
    setFilters(loadSearchFilters());
    showToast('Données locales réinitialisées');
  };

  const topbarLocationLabel =
    searchMode === 'route' && activeRoute
      ? `${activeRoute.start.label.replace(' (GPS)', '')} → ${activeRoute.end.label}`
      : location.label.replace(' (GPS)', ' · GPS');

  return (
    <div className="app-shell">
      {/* Compact Sticky Top App Bar (<12% height) */}
      <header className="app-topbar">
        <div className="brand-block">
          <div className="brand-logo" aria-hidden="true">
            <Zap size={19} strokeWidth={2.5} />
          </div>
          <div className="brand-text-col">
            <div className="brand-name">VoltPulse</div>
            <div className="brand-sub">{topbarLocationLabel}</div>
          </div>
        </div>

        <div className="topbar-actions">
          {fetchError && (
            <span className="conn-badge" title="Source des données IRVE">
              <span className="status-dot" aria-hidden="true" />
              <span>Hors-ligne</span>
            </span>
          )}
          <button
            type="button"
            className="icon-ghost-btn"
            onClick={() => void handleTopbarRefresh()}
            disabled={isManualRefreshing}
            aria-label="Actualiser les bornes et disponibilités"
            title="Actualiser"
          >
            <RefreshCw
              size={17}
              className={
                isManualRefreshing || isLoading || isLoadingAvailability ? 'spin' : ''
              }
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            className="icon-ghost-btn"
            onClick={() => setIsShareOpen(true)}
            aria-label="Partager l’application par QR code"
            title="Partager (QR code)"
          >
            <QrCode size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-ghost-btn"
            onClick={() => {
              setSettingsOpenAbout(false);
              setIsSettingsOpen(true);
            }}
            aria-label="Paramètres et sources"
            title="Paramètres"
          >
            <Settings size={17} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="app-content">
        {activeTab === 'stations' && (
          <div className="stations-view">
            {/* Location Search / Route Corridor Mode */}
            <section className="search-panel" aria-label="Recherche de lieu ou trajet">
              <div className="mode-switch-tabs" role="tablist" aria-label="Mode de recherche">
                <button
                  type="button"
                  role="tab"
                  aria-selected={searchMode === 'around'}
                  className={`mode-switch-tab${searchMode === 'around' ? ' active' : ''}`}
                  onClick={() => setSearchMode('around')}
                >
                  Autour d’un lieu
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={searchMode === 'route'}
                  className={`mode-switch-tab${searchMode === 'route' ? ' active' : ''}`}
                  onClick={() => setSearchMode('route')}
                >
                  <Route size={14} aria-hidden="true" />
                  <span>Sur mon trajet</span>
                </button>
              </div>

              {searchMode === 'around' ? (
                <>
                  <form className="search-input-row" onSubmit={(e) => void handleSearchSubmit(e)}>
                    <div className="search-field-wrap">
                      <Search size={16} className="search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        placeholder="Ville ou code postal…"
                        aria-label="Rechercher une ville ou adresse en France"
                        value={searchQuery}
                        onChange={(e) => {
                          selectedQueryRef.current = '';
                          setSearchQuery(e.target.value);
                        }}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="search-clear-btn"
                          onClick={() => {
                            selectedQueryRef.current = '';
                            setSearchQuery('');
                            setSuggestions([]);
                          }}
                          aria-label="Effacer la recherche"
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`gps-pill-btn${
                        location.source === 'gps' && gpsStatus === 'active' ? ' active' : ''
                      }`}
                      onClick={() => {
                        selectedQueryRef.current = '';
                        setSearchQuery('');
                        setSuggestions([]);
                        requestGps(false);
                      }}
                      disabled={gpsStatus === 'locating'}
                      aria-label="Me géolocaliser en temps réel"
                      aria-pressed={location.source === 'gps' && gpsStatus === 'active'}
                    >
                      <Crosshair
                        size={16}
                        className={gpsStatus === 'locating' ? 'spin' : ''}
                        aria-hidden="true"
                      />
                      <span>
                        {gpsStatus === 'locating'
                          ? 'GPS…'
                          : location.source === 'gps' && gpsStatus === 'active'
                          ? 'GPS actif'
                          : 'GPS'}
                      </span>
                    </button>
                  </form>

                  {(suggestions.length > 0 || isSearchingPlace) && (
                    <div className="autocomplete-dropdown" role="listbox" aria-label="Suggestions de lieux">
                      {isSearchingPlace && suggestions.length === 0 ? (
                        <div className="autocomplete-loading">Recherche d’adresse…</div>
                      ) : (
                        suggestions.map((place) => (
                          <button
                            key={`${place.label}_${place.lat}_${place.lon}`}
                            type="button"
                            role="option"
                            className="autocomplete-item"
                            onClick={() => handleApplyPlace(place)}
                          >
                            <strong>{place.label}</strong>
                            {place.context && <span>{place.context}</span>}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                  {placeSearchError && !isSearchingPlace && (
                    <p className="field-error-text" role="alert" style={{ marginTop: '0.4rem', marginBottom: 0 }}>
                      {placeSearchError}
                    </p>
                  )}
                </>
              ) : (
                <div className="route-form-card">
                  <div className="route-origin-row">
                    <span>
                      {routeOrigin && routeOrigin.source !== 'gps' ? (
                        <>
                          Départ choisi : <strong>{routeOrigin.label}</strong>
                        </>
                      ) : location.source === 'gps' ? (
                        <>
                          Départ : <strong>Ma position ({location.label.replace(' (GPS)', '')})</strong>
                        </>
                      ) : (
                        <>
                          Départ : <strong>{location.label}</strong>
                        </>
                      )}
                    </span>
                    <div className="route-origin-actions">
                      <button
                        type="button"
                        className="discard-draft-btn"
                        onClick={() => {
                          originSeqRef.current += 1;
                          originSelectedQueryRef.current = '';
                          setRouteOrigin(null);
                          setOriginQuery('');
                          setOriginSuggestions([]);
                          const cached = userGpsPosRef.current;
                          requestGps(false);
                          const destTarget = routeDest ?? activeRoute?.end;
                          if (destTarget && cached) {
                            void handleComputeRoute(destTarget, {
                              lat: cached.lat,
                              lon: cached.lon,
                              label:
                                locationRef.current.source === 'gps'
                                  ? locationRef.current.label
                                  : 'Ma position',
                              source: 'gps',
                            });
                          }
                        }}
                      >
                        <Crosshair size={12} aria-hidden="true" /> Ma position
                      </button>
                      <button
                        type="button"
                        className="discard-draft-btn"
                        onClick={handleSwapRouteEndpoints}
                        aria-label="Inverser départ et arrivée"
                        title="Inverser départ et arrivée"
                      >
                        <ArrowUpDown size={12} aria-hidden="true" /> Inverser
                      </button>
                    </div>
                  </div>

                  <form
                    className="route-inputs-stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleComputeRoute();
                    }}
                  >
                    <div className="route-origin-input-row">
                      <div className="search-field-wrap" style={{ position: 'relative' }}>
                        <Search size={16} className="search-icon" aria-hidden="true" />
                        <input
                          type="search"
                          placeholder="Ma position — ou lieu de départ…"
                          aria-label="Lieu de départ du trajet"
                          value={originQuery}
                          onChange={(e) => {
                            originSelectedQueryRef.current = '';
                            setRouteOrigin(null);
                            setOriginQuery(e.target.value);
                          }}
                        />
                        {(originQuery || routeOrigin) && (
                          <button
                            type="button"
                            className="search-clear-btn"
                            onClick={() => {
                              originSeqRef.current += 1;
                              originSelectedQueryRef.current = '';
                              setRouteOrigin(null);
                              setOriginQuery('');
                              setOriginSuggestions([]);
                            }}
                            aria-label="Revenir au départ par défaut"
                          >
                            <X size={15} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {(originSuggestions.length > 0 || isSearchingOrigin) && (
                      <div
                        className="autocomplete-dropdown"
                        style={{ position: 'static', marginTop: '0.15rem' }}
                        role="listbox"
                        aria-label="Suggestions de départ"
                      >
                        {isSearchingOrigin && originSuggestions.length === 0 ? (
                          <div className="autocomplete-loading">Recherche lieu de départ…</div>
                        ) : (
                          originSuggestions.map((place) => (
                            <button
                              key={`orig_${place.label}_${place.lat}_${place.lon}`}
                              type="button"
                              role="option"
                              className="autocomplete-item"
                              onClick={() => {
                                const label = place.city || place.label;
                                originSeqRef.current += 1;
                                originSelectedQueryRef.current = label;
                                setOriginQuery(label);
                                setOriginSuggestions([]);
                                setRouteOrigin({
                                  lat: place.lat,
                                  lon: place.lon,
                                  label,
                                  source: 'search',
                                });
                              }}
                            >
                              <strong>{place.label}</strong>
                              {place.context && <span>{place.context}</span>}
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {originSearchError && !isSearchingOrigin && (
                      <p className="field-error-text" role="alert" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
                        {originSearchError}
                      </p>
                    )}

                    <div className="route-dest-row">
                      <div className="search-field-wrap" style={{ position: 'relative' }}>
                        <Search size={16} className="search-icon" aria-hidden="true" />
                        <input
                          type="search"
                          placeholder="Destination (ex. Nantes, Paris)…"
                          aria-label="Destination du trajet"
                          value={destQuery}
                          onChange={(e) => {
                            destSelectedQueryRef.current = '';
                            setRouteDest(null);
                            setDestQuery(e.target.value);
                          }}
                        />
                        {destQuery && (
                          <button
                            type="button"
                            className="search-clear-btn"
                            onClick={() => {
                              destSeqRef.current += 1;
                              destSelectedQueryRef.current = '';
                              setRouteDest(null);
                              setDestQuery('');
                              setDestSuggestions([]);
                            }}
                            aria-label="Effacer la destination"
                          >
                            <X size={15} aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <select
                        aria-label="Corridor max autour du trajet"
                        className="compact-select"
                        value={corridorKm}
                        onChange={(e) => setCorridorKm(Number(e.target.value))}
                      >
                        <option value={3}>± 3 km</option>
                        <option value={5}>± 5 km</option>
                        <option value={10}>± 10 km</option>
                      </select>

                      <button
                        type="submit"
                        className="primary-btn-sm"
                        disabled={isLoadingRoute}
                      >
                        {isLoadingRoute ? 'Calcul…' : 'Tracer'}
                      </button>
                    </div>
                  </form>

                  {(destSuggestions.length > 0 || isSearchingDest) && (
                    <div
                      className="autocomplete-dropdown"
                      style={{ position: 'static', marginTop: '0.4rem' }}
                      role="listbox"
                      aria-label="Suggestions de destination"
                    >
                      {isSearchingDest && destSuggestions.length === 0 ? (
                        <div className="autocomplete-loading">Recherche destination…</div>
                      ) : (
                        destSuggestions.map((place) => (
                          <button
                            key={`${place.label}_${place.lat}_${place.lon}`}
                            type="button"
                            role="option"
                            className="autocomplete-item"
                            onClick={() => {
                              const destPlace: GeoLocation = {
                                lat: place.lat,
                                lon: place.lon,
                                label: place.city || place.label,
                                source: 'search',
                              };
                              void handleComputeRoute(destPlace);
                            }}
                          >
                            <strong>{place.label}</strong>
                            {place.context && <span>{place.context}</span>}
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {destSearchError && !isSearchingDest && (
                    <p className="field-error-text" role="alert" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                      {destSearchError}
                    </p>
                  )}

                  {routeError && (
                    <div className="route-error-row" role="alert">
                      <p className="field-error-text" style={{ margin: 0 }}>{routeError}</p>
                      <button
                        type="button"
                        className="discard-draft-btn"
                        disabled={isLoadingRoute}
                        onClick={() => void handleComputeRoute()}
                      >
                        Réessayer
                      </button>
                    </div>
                  )}

                  {activeRoute && (
                    <div className="route-summary-bar">
                      <span>
                        🛣️ <strong>{activeRoute.start.label}</strong> →{' '}
                        <strong>{activeRoute.end.label}</strong> ·{' '}
                        {formatFrenchNumber(activeRoute.distanceKm, 1, 1)}&nbsp;km (~
                        {formatDuration(activeRoute.durationMin)})
                      </span>
                      <button
                        type="button"
                        className="discard-draft-btn"
                        onClick={handleClearRoute}
                      >
                        Quitter
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Power & Price Filters */}
            <section className="filters-panel" aria-label="Filtres de puissance et tarifs">
              <div className="secondary-filters-row">
                <select
                  aria-label="Type de recharge"
                  className={`compact-select power-select${
                    filters.powerMode !== 'all' ? ' active' : ''
                  }`}
                  value={filters.powerMode}
                  onChange={(e) =>
                    updateFilters((prev) => ({
                      ...prev,
                      powerMode: e.target.value as PowerMode,
                    }))
                  }
                >
                  <option value="ccs50">⚡ Rapide ≥ 24 kW</option>
                  <option value="ccs150">⚡ Ultra ≥ 150 kW</option>
                  <option value="ac">🔌 Type 2 AC</option>
                  <option value="all">Toutes puissances</option>
                </select>

                {searchMode === 'around' && (
                  <select
                    aria-label="Rayon de recherche"
                    className="compact-select"
                    value={filters.radiusKm}
                    onChange={(e) =>
                      updateFilters((prev) => ({
                        ...prev,
                        radiusKm: Number(e.target.value),
                      }))
                    }
                  >
                    <option value={5}>Rayon 5 km</option>
                    <option value={15}>Rayon 15 km</option>
                    <option value={30}>Rayon 30 km</option>
                    <option value={50}>Rayon 50 km</option>
                  </select>
                )}

                <select
                  aria-label="Trier les bornes"
                  className="compact-select"
                  value={filters.sortBy}
                  onChange={(e) =>
                    updateFilters((prev) => ({
                      ...prev,
                      sortBy: e.target.value as SortBy,
                    }))
                  }
                >
                  <option value="total_cost">Tri : Prix + distance</option>
                  <option value="price">Tri : Prix €/kWh ↑</option>
                  {searchMode === 'route' && activeRoute && (
                    <option value="route_order">Tri : Ordre du trajet</option>
                  )}
                  <option value="distance">Tri : Distance ↑</option>
                  <option value="power">Tri : Puissance ↓</option>
                </select>

                <button
                  type="button"
                  className={`filter-toggle-chip${filters.maxPricePerKwh === 0.4 ? ' active' : ''}`}
                  aria-pressed={filters.maxPricePerKwh === 0.4}
                  onClick={() =>
                    updateFilters((prev) => ({
                      ...prev,
                      maxPricePerKwh: prev.maxPricePerKwh === 0.4 ? null : 0.4,
                    }))
                  }
                >
                  ≤ 0,40 €
                </button>

                <button
                  type="button"
                  className={`filter-toggle-chip${filters.cbOnly ? ' active' : ''}`}
                  aria-pressed={filters.cbOnly}
                  onClick={() =>
                    updateFilters((prev) => ({ ...prev, cbOnly: !prev.cbOnly }))
                  }
                >
                  CB
                </button>

                <button
                  type="button"
                  className={`filter-toggle-chip${filters.knownPriceOnly ? ' active' : ''}`}
                  aria-pressed={filters.knownPriceOnly}
                  onClick={() =>
                    updateFilters((prev) => ({
                      ...prev,
                      knownPriceOnly: !prev.knownPriceOnly,
                    }))
                  }
                >
                  Prix connu
                </button>

                <button
                  type="button"
                  className={`filter-toggle-chip avail-filter-chip${
                    filters.availableOnly ? ' active' : ''
                  }`}
                  aria-pressed={filters.availableOnly}
                  onClick={() =>
                    updateFilters((prev) => ({
                      ...prev,
                      availableOnly: !prev.availableOnly,
                    }))
                  }
                >
                  <span className="avail-chip-dot" aria-hidden="true" />
                  <span>Dispo</span>
                </button>

                <button
                  type="button"
                  className={`filter-toggle-chip subs-shortcut-chip${
                    activeSubscriptions.length > 0 ? ' active' : ''
                  }`}
                  onClick={() => setIsSettingsOpen(true)}
                >
                  <Ticket size={13} aria-hidden="true" />
                  <span>
                    Abos{activeSubscriptions.length > 0 ? ` (${activeSubscriptions.length})` : ''}
                  </span>
                </button>
              </div>
            </section>

            {/* Summary & View Mode Switcher */}
            <div className="results-toolbar">
              <div className="results-summary" aria-live="polite">
                {isStationsSettling ? (
                  <span className="summary-avg-muted">
                    Chargement des bornes et distances…
                  </span>
                ) : (
                  <>
                    <strong>
                      {formatCount(visibleStations.length, 'station', 'stations')}
                    </strong>
                    {sectorStats.totalPoints > 0 && (
                      <span className="summary-avg-muted">
                        ({sectorStats.totalPoints}&nbsp;PDC)
                      </span>
                    )}
                    {sectorStats.cheapest !== null && (
                      <span className="summary-price-highlight">
                        · dès <strong>{formatPriceKwh(sectorStats.cheapest, true)}</strong>
                      </span>
                    )}
                    {sectorStats.knownAvailCount > 0 ? (
                      <span className="summary-avail-highlight">
                        · <strong>{sectorStats.availableStationsCount}&nbsp;dispo</strong>
                      </span>
                    ) : isLoadingAvailability && visibleStations.length > 0 ? (
                      <span className="summary-avg-muted">· Dispo…</span>
                    ) : null}
                    {sectorStats.average !== null && (
                      <span className="summary-avg-muted">
                        · moy. {formatPriceKwh(sectorStats.average)} ({sectorStats.pricedCount}&nbsp;tarifées)
                      </span>
                    )}
                    {lastSyncAt && (
                      <span className="summary-avg-muted">
                        · MÀJ{' '}
                        {lastSyncAt.toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </>
                )}
              </div>

              <div className="view-mode-switch" role="group" aria-label="Mode d'affichage">
                <button
                  type="button"
                  className={`view-mode-btn${viewMode === 'split' ? ' active' : ''}`}
                  onClick={() => setViewMode('split')}
                  title="Carte + Liste"
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Mix</span>
                </button>
                <button
                  type="button"
                  className={`view-mode-btn${viewMode === 'map' ? ' active' : ''}`}
                  onClick={() => setViewMode('map')}
                  title="Carte uniquement"
                >
                  <MapIcon size={14} aria-hidden="true" />
                  <span>Carte</span>
                </button>
                <button
                  type="button"
                  className={`view-mode-btn${viewMode === 'list' ? ' active' : ''}`}
                  onClick={() => setViewMode('list')}
                  title="Liste uniquement"
                >
                  <List size={14} aria-hidden="true" />
                  <span>Liste</span>
                </button>
              </div>
            </div>

            {isTruncated && searchMode === 'around' && (
              <p className="truncated-hint">
                Zone très dense : les 1 600 premiers points de charge du secteur sont affichés. Zoomez ou réduisez le rayon.
              </p>
            )}

            {fetchError && (
              <div className="error-banner" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <strong>Erreur réseau IRVE</strong>
                  <p>{fetchError}</p>
                </div>
                <button
                  type="button"
                  className="primary-btn-sm"
                  onClick={() => loadStations(true)}
                >
                  Réessayer
                </button>
              </div>
            )}

            {!isLoading &&
              (availabilityError || ocpiError || (!isRouteActive && !isRoadPending && roadDistanceDegraded)) && (
                <div className="degraded-notice-bar" role="status">
                  <div className="degraded-notice-items">
                    {availabilityError && (
                      <span>Disponibilité inconnue (flux temps réel indisponible)</span>
                    )}
                    {ocpiError && (
                      <span>Tarifs horaires OCPI indisponibles — grilles indicatives affichées</span>
                    )}
                    {!isRouteActive && !isRoadPending && roadDistanceDegraded && (
                      <span>Distances routières OSRM indisponibles — affichage à vol d’oiseau</span>
                    )}
                  </div>
                  <div className="degraded-notice-actions">
                    {availabilityError && (
                      <button
                        type="button"
                        className="discard-draft-btn"
                        disabled={isLoadingAvailability}
                        onClick={() => {
                          bypassAvailCacheRef.current = true;
                          setAvailabilityRefreshTick((t) => t + 1);
                        }}
                      >
                        Réessayer dispo
                      </button>
                    )}
                    {ocpiError && (
                      <button
                        type="button"
                        className="discard-draft-btn"
                        onClick={() => {
                          fetchOcpiTariffIndex(undefined, true)
                            .then((idx) => {
                              setOcpiIndex(idx);
                              setOcpiError(false);
                              showToast('🔄 Tarifs OCPI actualisés');
                            })
                            .catch(() => setOcpiError(true));
                        }}
                      >
                        Réessayer tarifs
                      </button>
                    )}
                  </div>
                </div>
              )}

            {/* Map */}
            {viewMode !== 'list' && (
              <StationMap
                center={location}
                radiusKm={filters.radiusKm}
                userGpsPos={userGpsPos}
                route={searchMode === 'route' ? activeRoute : null}
                stations={visibleStations}
                cheapestPrice={sectorStats.cheapest}
                selectedStationId={selectedStationId}
                onSelectStation={(st) => setSelectedStationId(st.id)}
                onSearchArea={(lat, lon) => {
                  hasManualLocationRef.current = true;
                  isExploringMapRef.current = false;
                  updateLocation({ lat, lon, label: 'Zone carte', source: 'map' });
                }}
                onRequestGps={() => requestGps(false)}
                onUserPan={() => {
                  isExploringMapRef.current = true;
                }}
                recenterTick={recenterTick}
                isFullHeight={viewMode === 'map'}
              />
            )}

            {/* Stations List */}
            {viewMode !== 'map' && (
              <section className="station-list" aria-label="Liste des stations triées">
                {isStationsSettling ? (
                  <div className="loading-skeleton-stack">
                    <div className="skeleton-card" />
                    <div className="skeleton-card" />
                    <div className="skeleton-card" />
                  </div>
                ) : visibleStations.length === 0 && !fetchError ? (
                  <div className="empty-state-card">
                    <Zap size={28} aria-hidden="true" />
                    <h3>Aucune station trouvée avec ces filtres</h3>
                    <p>
                      Essayez d’élargir le rayon ou de passer sur « Toutes » pour inclure les bornes AC.
                    </p>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() =>
                        updateFilters({
                          ...filters,
                          radiusKm: Math.max(30, filters.radiusKm),
                          maxPricePerKwh: null,
                          cbOnly: false,
                          knownPriceOnly: false,
                          availableOnly: false,
                        })
                      }
                    >
                      Élargir la recherche
                    </button>
                  </div>
                ) : (
                  <>
                    {visibleStations.slice(0, visibleCount).map((station) => {
                      const isCheapest =
                        sectorStats.cheapest !== null &&
                        station.resolvedPrice.pricePerKwh !== null &&
                        Math.abs(station.resolvedPrice.pricePerKwh - sectorStats.cheapest) < 0.001;
                      return (
                        <StationCard
                          key={station.id}
                          station={station}
                          vehicle={vehicle}
                          isFavorite={favoriteIds.has(station.id)}
                          isCheapest={isCheapest}
                          isLoadingAvailability={isLoadingAvailability}
                          powerMode={filters.powerMode}
                          onSelect={(st) => setSelectedStationId(st.id)}
                          onToggleFavorite={handleToggleFavorite}
                        />
                      );
                    })}
                    {visibleStations.length > visibleCount && (
                      <div className="pagination-bar">
                        <span className="pagination-meta">
                          Affichées : {Math.min(visibleCount, visibleStations.length)} /{' '}
                          {visibleStations.length}
                        </span>
                        <button
                          type="button"
                          className="secondary-btn pagination-more-btn"
                          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        >
                          Afficher{' '}
                          {Math.min(PAGE_SIZE, visibleStations.length - visibleCount)} de plus
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        )}

        {activeTab === 'simulator' && (
          <React.Suspense fallback={<div className="tab-loading-fallback">Chargement du simulateur…</div>}>
            <SimulatorView
              vehicle={vehicle}
              customVehicles={customVehicles}
              stations={simulatorStations}
              locationLabel={location.label}
              activeSubscriptions={activeSubscriptions}
              onUpdateVehicle={updateVehicle}
              onAddCustomVehicle={handleAddCustomVehicle}
              onDeleteCustomVehicle={handleDeleteCustomVehicle}
              onSelectStation={(st) => setSelectedStationId(st.id)}
              onToggleSubscription={handleToggleSubscription}
            />
          </React.Suspense>
        )}

        {activeTab === 'logbook' && (
          <React.Suspense fallback={<div className="tab-loading-fallback">Chargement du carnet…</div>}>
            <LogbookView
              logs={logs}
              favorites={favorites}
              overrides={overrides}
              vehicle={vehicle}
              onAddLog={() => {
                setLogModalPrefill(null);
                setIsLogModalOpen(true);
              }}
              onDeleteLog={handleDeleteLog}
              onRemoveFavorite={(id) => {
                const next = favorites.filter((f) => f.id !== id);
                setFavorites(next);
                saveFavorites(next);
                showToast('Favori retiré');
              }}
              onLogFromFavorite={(fav) => {
                const ov = overrides[fav.id];
                setLogModalPrefill({
                  stationId: fav.id,
                  stationName: fav.name,
                  operator: fav.brand || fav.operator,
                  pricePerKwh: ov ? ov.pricePerKwh : fav.lastKnownPricePerKwh,
                  powerKw: fav.maxPowerKw,
                });
                setIsLogModalOpen(true);
              }}
              onDeleteOverride={handleDeleteOverride}
              onUpdateOverride={(stationId, price) => {
                const existing = overrides[stationId];
                if (!existing) return;
                const next = {
                  ...overrides,
                  [stationId]: {
                    ...existing,
                    pricePerKwh: price,
                    updatedAt: new Date().toISOString(),
                  },
                };
                setOverrides(next);
                savePriceOverrides(next);
                showToast('Tarif mis à jour');
              }}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
            />
          </React.Suspense>
        )}
        <footer className="app-sources-footer">
          <span>
            Sources :{' '}
            <a
              href="https://www.data.gouv.fr/fr/datasets/fichier-consolide-des-bornes-de-recharge-pour-vehicules-electriques/"
              target="_blank"
              rel="noopener noreferrer"
            >
              IRVE (data.gouv.fr)
            </a>
            {' · '}
            <a
              href="https://transport.data.gouv.fr/datasets/fichier-consolide-des-bornes-de-recharge-pour-vehicules-electriques-irve"
              target="_blank"
              rel="noopener noreferrer"
            >
              Dispo temps réel
            </a>
            {' · '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
            >
              OpenStreetMap
            </a>
          </span>
          <button
            type="button"
            className="footer-about-btn"
            onClick={() => {
              setSettingsOpenAbout(true);
              setIsSettingsOpen(true);
            }}
          >
            À propos &amp; mentions légales
          </button>
        </footer>
      </main>

      {/* Fixed Bottom Tabbar (SportApp style) */}
      <nav className="bottom-tabbar" aria-label="Navigation principale">
        <button
          type="button"
          className={`tabbar-item${activeTab === 'stations' ? ' active' : ''}`}
          aria-current={activeTab === 'stations' ? 'page' : undefined}
          onClick={() => setActiveTab('stations')}
        >
          <Zap size={20} aria-hidden="true" />
          <span>Bornes</span>
        </button>

        <button
          type="button"
          className={`tabbar-item${activeTab === 'simulator' ? ' active' : ''}`}
          aria-current={activeTab === 'simulator' ? 'page' : undefined}
          onClick={() => setActiveTab('simulator')}
        >
          <Calculator size={20} aria-hidden="true" />
          <span>Simulateur</span>
        </button>

        <button
          type="button"
          className={`tabbar-item${activeTab === 'logbook' ? ' active' : ''}`}
          aria-current={activeTab === 'logbook' ? 'page' : undefined}
          onClick={() => setActiveTab('logbook')}
        >
          <BookOpen size={20} aria-hidden="true" />
          <span>Carnet</span>
        </button>
      </nav>

      {/* Native <dialog> Modals */}
      <StationDetailModal
        station={selectedStation}
        vehicle={vehicle}
        areaAveragePrice={sectorStats.average}
        existingOverride={selectedStation ? overrides[selectedStation.id] : undefined}
        activeSubscriptions={activeSubscriptions}
        isFavorite={selectedStation ? favoriteIds.has(selectedStation.id) : false}
        onClose={() => setSelectedStationId(null)}
        onRefreshAvailability={handleRefreshStationAvailability}
        onToggleSubscription={handleToggleSubscription}
        onSaveOverride={handleSaveOverride}
        onDeleteOverride={handleDeleteOverride}
        onToggleFavorite={handleToggleFavorite}
        onLogChargeHere={(st) => {
          setLogModalPrefill({
            stationId: st.id,
            stationName: st.name,
            operator: st.brand || st.operator,
            pricePerKwh: st.resolvedPrice.pricePerKwh,
            powerKw: st.maxPowerKw,
          });
          setIsLogModalOpen(true);
        }}
      />

      <ChargeLogModal
        isOpen={isLogModalOpen}
        prefill={logModalPrefill}
        vehicle={vehicle}
        onClose={() => setIsLogModalOpen(false)}
        onSaveLog={handleSaveChargeLog}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        defaultOpenAbout={settingsOpenAbout}
        onClose={() => {
          setIsSettingsOpen(false);
          setSettingsOpenAbout(false);
        }}
        filters={filters}
        vehicle={vehicle}
        activeSubscriptions={activeSubscriptions}
        canInstallApp={canInstallApp}
        onInstallApp={handleInstallApp}
        onOpenShare={() => {
          setIsSettingsOpen(false);
          setIsShareOpen(true);
        }}
        onUpdateFilters={updateFilters}
        onUpdateVehicle={updateVehicle}
        onToggleSubscription={handleToggleSubscription}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onResetAll={handleResetAll}
      />

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        onNotify={showToast}
      />

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
};
