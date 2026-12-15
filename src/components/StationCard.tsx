import React from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Heart,
  MapPin,
  Navigation,
  Ticket,
  Zap,
} from 'lucide-react';
import {
  computeEffectiveSubscriptionPrice,
  findAvailableSubscriptionsForStation,
} from '../data/networkTariffs';
import { findActiveAndNextSlot } from '../services/ocpiTariffApi';
import { ChargingStation, PowerMode, VehicleProfile } from '../types/charging';
import {
  computeSubscriptionBreakeven,
  estimateChargeSession,
  estimateTotalCostWithDetour,
  formatPriceKwh,
} from '../utils/tariffParser';
import {
  formatCount,
  formatDuration,
  formatEur,
  formatFrenchNumber,
} from '../utils/textFormat';

interface StationCardProps {
  station: ChargingStation;
  vehicle: VehicleProfile;
  isFavorite: boolean;
  isCheapest: boolean;
  isLoadingAvailability?: boolean;
  powerMode?: PowerMode;
  onSelect: (station: ChargingStation) => void;
  onToggleFavorite: (station: ChargingStation) => void;
}

export const StationCard: React.FC<StationCardProps> = ({
  station,
  vehicle,
  isFavorite,
  isCheapest,
  isLoadingAvailability = false,
  powerMode = 'all',
  onSelect,
  onToggleFavorite,
}) => {
  const { resolvedPrice, availability } = station;
  const sim = estimateChargeSession(
    resolvedPrice.pricePerKwh,
    station.maxPowerKw,
    vehicle
  );
  const detourEst = estimateTotalCostWithDetour(station, vehicle);

  const availablePlans = findAvailableSubscriptionsForStation(
    station.brand,
    station.operator
  );
  const activeSubPlan =
    resolvedPrice.source === 'subscription'
      ? availablePlans.find((p) => p.id === resolvedPrice.subscriptionPlanId) ??
        availablePlans[0] ??
        null
      : null;
  const activeBreakeven = activeSubPlan
    ? computeSubscriptionBreakeven(
        activeSubPlan,
        resolvedPrice.publicPricePerKwh ?? null,
        vehicle
      )
    : null;
  const hintPlan =
    resolvedPrice.source !== 'subscription' && resolvedPrice.source !== 'user'
      ? availablePlans.find(
          (p) =>
            resolvedPrice.pricePerKwh === null ||
            computeEffectiveSubscriptionPrice(p, resolvedPrice.pricePerKwh) <
              resolvedPrice.pricePerKwh
        ) ?? null
      : null;
  const hintBreakeven = hintPlan
    ? computeSubscriptionBreakeven(hintPlan, resolvedPrice.pricePerKwh, vehicle)
    : null;
  const hourlyInfo =
    (resolvedPrice.source === 'ocpi' || resolvedPrice.source === 'network') &&
    resolvedPrice.timeSlots &&
    resolvedPrice.timeSlots.length > 1
      ? findActiveAndNextSlot(resolvedPrice.timeSlots, resolvedPrice.pricePerKwh)
      : null;

  let hourlyRange: { min: number; max: number } | null = null;
  if (
    (resolvedPrice.source === 'ocpi' || resolvedPrice.source === 'network') &&
    resolvedPrice.timeSlots &&
    resolvedPrice.timeSlots.length > 1
  ) {
    const slotPrices = resolvedPrice.timeSlots.map((s) => s.pricePerKwh);
    const min = Math.min(...slotPrices);
    const max = Math.max(...slotPrices);
    if (Math.abs(max - min) >= 0.005) {
      hourlyRange = { min, max };
    }
  }

  const isConfirmedFree =
    station.isFree ||
    resolvedPrice.tier === 'free' ||
    resolvedPrice.source === 'user';
  const isUnknownPrice =
    resolvedPrice.pricePerKwh === null ||
    !Number.isFinite(resolvedPrice.pricePerKwh) ||
    resolvedPrice.pricePerKwh < 0 ||
    (resolvedPrice.pricePerKwh === 0 && !isConfirmedFree);
  const heroTier = isUnknownPrice ? 'unknown' : resolvedPrice.tier;
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lon}`;
  const isStaleAvailability = Boolean(
    availability && availability.knownCount === 0 && availability.staleCount > 0
  );
  const isOutOfService = availability?.status === 'out_of_service';
  const isOccupiedFull = availability?.status === 'occupied';
  const getScopeSuffix = (count: number) => {
    if (powerMode === 'ccs50') return count === 1 ? ' rapide' : ' rapides';
    if (powerMode === 'ccs150') return ' ultra';
    if (powerMode === 'ac') return ' AC';
    return '';
  };

  return (
    <article
      className={`station-card tier-${heroTier}${
        isCheapest ? ' is-cheapest-card' : ''
      }${isStaleAvailability ? ' is-avail-stale' : ''}${
        isOutOfService ? ' is-avail-hs' : ''
      }${isOccupiedFull ? ' is-avail-full' : ''}`}
    >
      <div className="station-card-main" onClick={() => onSelect(station)}>
        <div
          className={`price-hero-badge tier-${heroTier}${
            isStaleAvailability ? ' is-avail-stale' : ''
          }${isOutOfService ? ' is-avail-hs' : ''}${
            isOccupiedFull ? ' is-avail-full' : ''
          }`}
        >
          {isOutOfService ? (
            <span
              className="price-stale-dot is-hs"
              title="Station hors service"
              aria-hidden="true"
            />
          ) : isOccupiedFull ? (
            <span
              className="price-stale-dot"
              title="Toutes les bornes sont occupées"
              aria-hidden="true"
            />
          ) : isStaleAvailability ? (
            <span
              className="price-stale-dot"
              title="Disponibilité non remontée par l’opérateur"
              aria-hidden="true"
            />
          ) : null}
          <div className="price-hero-val">
            {isUnknownPrice
              ? 'Prix inconnu'
              : resolvedPrice.pricePerKwh === 0
              ? '0,00\u00A0€'
              : formatPriceKwh(resolvedPrice.pricePerKwh, false, isConfirmedFree)}
          </div>
          <div className="price-hero-unit">
            {isUnknownPrice
              ? 'non communiqué'
              : resolvedPrice.pricePerKwh === 0
              ? 'GRATUIT'
              : 'par kWh'}
          </div>
          <div className={`price-source-tag src-${isUnknownPrice ? 'unknown' : resolvedPrice.source}`}>
            {resolvedPrice.source === 'user' && (
              <CheckCircle2 size={10} aria-hidden="true" />
            )}
            <span>
              {isUnknownPrice
                ? 'Inconnu'
                : resolvedPrice.source === 'user'
                ? 'Vérifié'
                : resolvedPrice.source === 'subscription'
                ? resolvedPrice.sourceLabel
                : resolvedPrice.source === 'ocpi'
                ? resolvedPrice.sourceLabel
                : resolvedPrice.source === 'irve'
                ? 'IRVE'
                : resolvedPrice.source === 'network'
                ? 'Réf. réseau'
                : 'Inconnu'}
            </span>
          </div>
          {resolvedPrice.source === 'subscription' &&
            resolvedPrice.subscriptionMonthlyLabel && (
              <div className="price-sub-fee">
                Abo {resolvedPrice.subscriptionMonthlyLabel.replace('/mois', '/m')}
              </div>
            )}
        </div>

        <div className="station-info-col">
          <div className="station-title-row">
            <span className="station-brand-pill">{station.brand}</span>
            {isCheapest && resolvedPrice.pricePerKwh !== null && (
              <span className="cheapest-pill">★ Moins cher</span>
            )}
            <span className="station-dist">
              <MapPin size={12} aria-hidden="true" />
              {station.routeDetourKm !== undefined ? (
                <>
                  +{station.routeDetourKm.toLocaleString('fr-FR', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}{' '}
                  km · km {station.alongRouteKm}
                </>
              ) : (
                <>
                  {(station.roadDistanceKm ?? station.distanceKm).toLocaleString('fr-FR', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                  {'\u00A0km'}
                  {station.roadDurationMin !== undefined
                    ? ` · ${formatDuration(station.roadDurationMin)}`
                    : ''}
                </>
              )}
            </span>
          </div>

          <h3 className="station-name">{station.name}</h3>
          <p className="station-addr">
            {station.address || station.city || 'Adresse non renseignée'}
          </p>

          <div className="station-chips-row">
            {availability && availability.knownCount > 0 ? (
              <span className={`avail-pill avail-${availability.status}`}>
                <span className="avail-pill-dot" aria-hidden="true" />
                {availability.status === 'available'
                  ? `${availability.availableCount}/${availability.totalCount}${getScopeSuffix(
                      availability.totalCount
                    )} libre${availability.availableCount > 1 ? 's' : ''}`
                  : availability.status === 'occupied'
                  ? `Complet (0/${availability.totalCount}${getScopeSuffix(
                      availability.totalCount
                    )})`
                  : 'Hors service'}
              </span>
            ) : availability && availability.staleCount > 0 ? (
              <span
                className="avail-pill avail-stale"
                title="Disponibilité non remontée par l’opérateur"
                aria-label="Disponibilité non remontée par l’opérateur"
              >
                <span className="avail-pill-dot" aria-hidden="true" />
                Dispo non remontée
              </span>
            ) : isLoadingAvailability && station.pdcIds.length > 0 ? (
              <span className="avail-pill avail-loading">Dispo…</span>
            ) : null}
            {station.maxPowerKw > 0 && (
              <span className="spec-chip power-chip">
                <Zap size={12} aria-hidden="true" />
                {Math.round(station.maxPowerKw)}&nbsp;kW
              </span>
            )}
            {!(availability && availability.knownCount > 0) && (
              <span className="spec-chip">
                {formatCount(station.pointCount, 'borne', 'bornes')}
                {getScopeSuffix(station.pointCount)}
              </span>
            )}
            {station.paymentCb && (
              <span className="spec-chip cb-chip">
                <CreditCard size={11} aria-hidden="true" /> CB
              </span>
            )}
            {hourlyRange ? (
              <span className="spec-chip hourly-chip">
                <Clock size={11} aria-hidden="true" />
                {formatPriceKwh(hourlyRange.min)} – {formatPriceKwh(hourlyRange.max)} selon l’heure
              </span>
            ) : (
              hourlyInfo?.activeSlot && (
                <span className="spec-chip hourly-chip">
                  <Clock size={11} aria-hidden="true" />
                  {hourlyInfo.nextCheaperSlot
                    ? `${hourlyInfo.activeSlot.startLabel}–${hourlyInfo.activeSlot.endLabel} · ${formatPriceKwh(
                        hourlyInfo.nextCheaperSlot.pricePerKwh
                      )} dès ${hourlyInfo.nextCheaperSlot.startLabel}`
                    : `${hourlyInfo.activeSlot.startLabel}–${hourlyInfo.activeSlot.endLabel} (tarif bas)`}
                </span>
              )
            )}
            {activeBreakeven && activeBreakeven.isProfitable && (
              <span className="spec-chip sub-chip">
                <Ticket size={11} aria-hidden="true" /> Rentable ≥{' '}
                {activeBreakeven.breakEvenKwh} kWh (~{activeBreakeven.breakEvenCharges} rech.)
              </span>
            )}
            {hintPlan && hintBreakeven && hintBreakeven.isProfitable && (
              <span className="spec-chip sub-hint-chip">
                <Ticket size={11} aria-hidden="true" /> Abo{' '}
                {hintPlan.discountPercent || hintPlan.discountEurPerKwh ? '~' : ''}
                {formatPriceKwh(hintBreakeven.effectiveSubPricePerKwh)} · ≥{' '}
                {hintBreakeven.breakEvenKwh} kWh
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="station-sim-strip">
        <button
          type="button"
          className="station-sim-trigger"
          onClick={() => onSelect(station)}
        >
          {!isUnknownPrice && detourEst.totalEffectiveEur !== null && detourEst.detourRoundTripKm > 0 ? (
            <>
              <span className="sim-main-txt">
                Détour {formatFrenchNumber(detourEst.detourRoundTripKm, 1, 1)}&nbsp;km A/R :{' '}
                <strong>~{formatEur(detourEst.totalEffectiveEur)}</strong>
              </span>
              <span className="sim-sub-txt">
                +{formatDuration(detourEst.detourMinutes)} · soit{' '}
                {formatPriceKwh(detourEst.effectivePricePerKwh, true, isConfirmedFree)}
              </span>
            </>
          ) : !isUnknownPrice && sim.estimatedCostEur !== null ? (
            <>
              <span className="sim-main-txt">
                ⚡ {formatFrenchNumber(sim.energyKwh)}&nbsp;kWh :{' '}
                <strong>~{formatEur(sim.estimatedCostEur)}</strong>
              </span>
              <span className="sim-sub-txt">{formatDuration(sim.estimatedMinutes)}</span>
            </>
          ) : (
            <span className="sim-unknown-txt">
              Prix inconnu — appuyez pour noter le tarif vu sur place
            </span>
          )}
        </button>

        <div className="station-quick-actions">
          <button
            type="button"
            className={`icon-action-btn${isFavorite ? ' is-fav' : ''}`}
            onClick={() => onToggleFavorite(station)}
            aria-label={
              isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'
            }
            aria-pressed={isFavorite}
          >
            <Heart
              size={16}
              fill={isFavorite ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="icon-action-btn nav-link-btn"
            aria-label={`Itinéraire GPS vers ${station.name}`}
            title="Ouvrir dans Google Maps"
          >
            <Navigation size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
};
