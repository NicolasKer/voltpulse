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
import { ChargingStation, SortBy, VehicleProfile } from '../types/charging';
import {
  computeSubscriptionBreakeven,
  estimateChargeSession,
  estimateTotalCostWithDetour,
  formatPriceKwh,
} from '../utils/tariffParser';

interface StationCardProps {
  station: ChargingStation;
  vehicle: VehicleProfile;
  isFavorite: boolean;
  isCheapest: boolean;
  isLoadingAvailability?: boolean;
  sortBy?: SortBy;
  onSelect: (station: ChargingStation) => void;
  onToggleFavorite: (station: ChargingStation) => void;
}

export const StationCard: React.FC<StationCardProps> = ({
  station,
  vehicle,
  isFavorite,
  isCheapest,
  isLoadingAvailability = false,
  sortBy = 'price',
  onSelect,
  onToggleFavorite,
}) => {
  const { resolvedPrice, availability } = station;
  const sim = estimateChargeSession(
    resolvedPrice.pricePerKwh,
    station.maxPowerKw,
    vehicle
  );
  const detourEst =
    sortBy === 'total_cost' ? estimateTotalCostWithDetour(station, vehicle) : null;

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
    resolvedPrice.source === 'ocpi' &&
    resolvedPrice.timeSlots &&
    resolvedPrice.timeSlots.length > 1
      ? findActiveAndNextSlot(resolvedPrice.timeSlots, resolvedPrice.pricePerKwh)
      : null;

  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lon}`;
  const isStaleAvailability = Boolean(
    availability && availability.knownCount === 0 && availability.staleCount > 0
  );
  const isOutOfService = availability?.status === 'out_of_service';

  return (
    <article
      className={`station-card tier-${resolvedPrice.tier}${
        isCheapest ? ' is-cheapest-card' : ''
      }${isStaleAvailability ? ' is-avail-stale' : ''}${
        isOutOfService ? ' is-avail-hs' : ''
      }`}
    >
      <div className="station-card-main" onClick={() => onSelect(station)}>
        <div
          className={`price-hero-badge tier-${resolvedPrice.tier}${
            isStaleAvailability ? ' is-avail-stale' : ''
          }${isOutOfService ? ' is-avail-hs' : ''}`}
        >
          {isOutOfService ? (
            <span
              className="price-stale-dot is-hs"
              title="Station hors service"
              aria-hidden="true"
            />
          ) : isStaleAvailability ? (
            <span
              className="price-stale-dot"
              title="État temps réel indisponible"
              aria-hidden="true"
            />
          ) : null}
          <div className="price-hero-val">
            {resolvedPrice.pricePerKwh === null
              ? '? €'
              : resolvedPrice.pricePerKwh === 0
              ? '0,00 €'
              : formatPriceKwh(resolvedPrice.pricePerKwh)}
          </div>
          <div className="price-hero-unit">
            {resolvedPrice.pricePerKwh === 0 ? 'GRATUIT' : 'par kWh'}
          </div>
          <div className={`price-source-tag src-${resolvedPrice.source}`}>
            {resolvedPrice.source === 'user' && (
              <CheckCircle2 size={10} aria-hidden="true" />
            )}
            <span>
              {resolvedPrice.source === 'user'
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
                  })}{' '}
                  km
                  {station.roadDurationMin !== undefined ? ` · ${station.roadDurationMin} min` : ''}
                </>
              )}
            </span>
          </div>

          <h3 className="station-name">{station.name}</h3>
          {(station.address || station.city) && (
            <p className="station-addr">
              {station.address || station.city}
            </p>
          )}

          <div className="station-chips-row">
            {availability && availability.knownCount > 0 ? (
              <span className={`avail-pill avail-${availability.status}`}>
                <span className="avail-pill-dot" aria-hidden="true" />
                {availability.status === 'available'
                  ? `${availability.availableCount}/${availability.totalCount} libre${
                      availability.availableCount > 1 ? 's' : ''
                    }`
                  : availability.status === 'occupied'
                  ? `Complet (0/${availability.totalCount})`
                  : 'Hors service'}
              </span>
            ) : availability && availability.staleCount > 0 ? (
              <span className="avail-pill avail-stale">
                <span className="avail-pill-dot" aria-hidden="true" />
                État non fiable
              </span>
            ) : isLoadingAvailability && station.pdcIds.length > 0 ? (
              <span className="avail-pill avail-loading">Dispo…</span>
            ) : null}
            {station.maxPowerKw > 0 && (
              <span className="spec-chip power-chip">
                <Zap size={12} aria-hidden="true" />
                {Math.round(station.maxPowerKw)} kW
              </span>
            )}
            {!(availability && availability.knownCount > 0) && (
              <span className="spec-chip">
                {station.pointCount} borne{station.pointCount > 1 ? 's' : ''}
              </span>
            )}
            {station.paymentCb && (
              <span className="spec-chip cb-chip">
                <CreditCard size={11} aria-hidden="true" /> CB
              </span>
            )}
            {hourlyInfo?.activeSlot && (
              <span className="spec-chip hourly-chip">
                <Clock size={11} aria-hidden="true" />
                {hourlyInfo.nextCheaperSlot
                  ? `${hourlyInfo.activeSlot.startLabel}–${hourlyInfo.activeSlot.endLabel} · ${formatPriceKwh(
                      hourlyInfo.nextCheaperSlot.pricePerKwh
                    )} dès ${hourlyInfo.nextCheaperSlot.startLabel}`
                  : `${hourlyInfo.activeSlot.startLabel}–${hourlyInfo.activeSlot.endLabel} (tarif bas)`}
              </span>
            )}
            {activeBreakeven && activeBreakeven.isProfitable && (
              <span className="spec-chip sub-chip">
                <Ticket size={11} aria-hidden="true" /> Rentable ≥{' '}
                {activeBreakeven.breakEvenKwh} kWh (~{activeBreakeven.breakEvenCharges} rech.)
              </span>
            )}
            {hintPlan && hintBreakeven && hintBreakeven.isProfitable && (
              <span className="spec-chip sub-hint-chip">
                <Ticket size={11} aria-hidden="true" /> Abo {hintPlan.discountPercent ? '~' : ''}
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
          {detourEst && detourEst.totalEffectiveEur !== null ? (
            <>
              <span className="sim-main-txt">
                Détour{' '}
                {detourEst.detourRoundTripKm.toLocaleString('fr-FR', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}{' '}
                km A/R :{' '}
                <strong>
                  ~
                  {detourEst.totalEffectiveEur.toLocaleString('fr-FR', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  €
                </strong>
              </span>
              <span className="sim-sub-txt">
                +{detourEst.detourMinutes} min · soit{' '}
                {formatPriceKwh(detourEst.effectivePricePerKwh, true)}
              </span>
            </>
          ) : sim.estimatedCostEur !== null ? (
            <>
              <span className="sim-main-txt">
                ⚡ {sim.energyKwh} kWh :{' '}
                <strong>
                  ~
                  {sim.estimatedCostEur.toLocaleString('fr-FR', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  €
                </strong>
              </span>
              <span className="sim-sub-txt">~{sim.estimatedMinutes} min</span>
            </>
          ) : (
            <span className="sim-unknown-txt">
              Prix non publié — appuyez pour noter le tarif vu sur place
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
