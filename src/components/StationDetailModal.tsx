import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Heart,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Ticket,
  Zap,
} from 'lucide-react';
import { findAvailableSubscriptionsForStation } from '../data/networkTariffs';
import { ChargingStation, UserPriceOverride, VehicleProfile } from '../types/charging';
import {
  computeSubscriptionBreakeven,
  estimateChargeSession,
  estimateTotalCostWithDetour,
  formatPriceKwh,
  formatVerifiedDateFr,
  getPriceTier,
} from '../utils/tariffParser';
import {
  formatCount,
  formatDuration,
  formatEur,
  formatFrenchNumber,
  round2,
} from '../utils/textFormat';
import { formatRelativeTimestamp } from '../services/availabilityApi';
import { findActiveAndNextSlot } from '../services/ocpiTariffApi';
import { ModalDialog } from './ModalDialog';

interface StationDetailModalProps {
  station: ChargingStation | null;
  vehicle: VehicleProfile;
  areaAveragePrice: number | null;
  existingOverride?: UserPriceOverride;
  activeSubscriptions: string[];
  isFavorite: boolean;
  onClose: () => void;
  onRefreshAvailability?: (station: ChargingStation) => Promise<boolean>;
  onToggleSubscription: (planId: string) => void;
  onSaveOverride: (station: ChargingStation, pricePerKwh: number, note: string) => void;
  onDeleteOverride: (stationId: string) => void;
  onToggleFavorite: (station: ChargingStation) => void;
  onLogChargeHere: (station: ChargingStation) => void;
}

export const StationDetailModal: React.FC<StationDetailModalProps> = ({
  station,
  vehicle,
  areaAveragePrice,
  existingOverride,
  activeSubscriptions,
  isFavorite,
  onClose,
  onRefreshAvailability,
  onToggleSubscription,
  onSaveOverride,
  onDeleteOverride,
  onToggleFavorite,
  onLogChargeHere,
}) => {
  const [priceInput, setPriceInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isRefreshingAvail, setIsRefreshingAvail] = useState<boolean>(false);
  const [justRefreshed, setJustRefreshed] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setJustRefreshed(false);
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    if (!station) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(id);
  }, [station]);

  useEffect(() => {
    if (!station) return;
    if (existingOverride) {
      setPriceInput(round2(existingOverride.pricePerKwh).toFixed(2));
      setNoteInput(existingOverride.note || '');
    } else if (
      station.resolvedPrice.pricePerKwh !== null &&
      (station.resolvedPrice.pricePerKwh > 0 ||
        station.isFree ||
        station.resolvedPrice.tier === 'free')
    ) {
      setPriceInput(round2(station.resolvedPrice.pricePerKwh).toFixed(2));
      setNoteInput('');
    } else {
      setPriceInput('');
      setNoteInput('');
    }
    setFormError(null);
  }, [station, existingOverride]);

  if (!station) {
    return (
      <ModalDialog isOpen={false} onClose={onClose} title="Détails de la borne">
        <div />
      </ModalDialog>
    );
  }

  const { resolvedPrice } = station;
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
  const hourlyInfo =
    resolvedPrice.timeSlots && resolvedPrice.timeSlots.length > 1
      ? findActiveAndNextSlot(resolvedPrice.timeSlots, resolvedPrice.pricePerKwh)
      : null;
  const dailyCheapestSlot =
    resolvedPrice.timeSlots && resolvedPrice.timeSlots.length > 1
      ? [...resolvedPrice.timeSlots].sort((a, b) => a.pricePerKwh - b.pricePerKwh)[0]
      : null;
  const sim = estimateChargeSession(
    resolvedPrice.pricePerKwh,
    station.maxPowerKw,
    vehicle
  );
  const detourEst = estimateTotalCostWithDetour(station, vehicle);

  const avgDelta =
    resolvedPrice.pricePerKwh !== null && areaAveragePrice !== null
      ? Math.round((resolvedPrice.pricePerKwh - areaAveragePrice) * sim.energyKwh * 100) / 100
      : null;

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lon}`;
  const wazeUrl = `https://waze.com/ul?ll=${station.lat},${station.lon}&navigate=yes`;
  const isStaleAvailability = Boolean(
    station.availability &&
      station.availability.knownCount === 0 &&
      station.availability.staleCount > 0
  );
  const isOutOfService = station.availability?.status === 'out_of_service';
  const isOccupiedFull = station.availability?.status === 'occupied';

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseFloat(priceInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 3) {
      setFormError('Indiquez un tarif entre 0,00 et 3,00 €/kWh.');
      return;
    }
    setFormError(null);
    onSaveOverride(station, Math.round(parsed * 1000) / 1000, noteInput.trim());
  };

  return (
    <ModalDialog
      isOpen={Boolean(station)}
      onClose={onClose}
      title={station.name}
      subtitle={`${station.brand}${
        station.operator && station.operator !== station.brand
          ? ` · Opérateur ${station.operator}`
          : ''
      } · ${formatFrenchNumber(station.roadDistanceKm ?? station.distanceKm, 1, 1)}\u00A0km${
        station.roadDurationMin !== undefined
          ? ` (${formatDuration(station.roadDurationMin)})`
          : ''
      }`}
    >
      {/* Hero Price Box */}
      <div
        className={`detail-price-hero tier-${heroTier}${
          isStaleAvailability ? ' is-avail-stale' : ''
        }${isOutOfService ? ' is-avail-hs' : ''}${
          isOccupiedFull ? ' is-avail-full' : ''
        }`}
      >
        <div>
          <span className="detail-price-eyebrow">
            {isUnknownPrice ? 'Prix inconnu' : resolvedPrice.sourceLabel}
          </span>
          <div className="detail-price-big">
            {isUnknownPrice
              ? 'Prix inconnu'
              : resolvedPrice.pricePerKwh === 0
              ? 'Gratuit (0,00\u00A0€/kWh)'
              : formatPriceKwh(resolvedPrice.pricePerKwh, true, isConfirmedFree)}
          </div>
          {resolvedPrice.detailNote && (
            <p className="detail-price-note">{resolvedPrice.detailNote}</p>
          )}
          {!isUnknownPrice && resolvedPrice.source === 'network' && (
            <p className="detail-verified-line">
              {resolvedPrice.verifiedAt && formatVerifiedDateFr(resolvedPrice.verifiedAt)
                ? `Grille réseau vérifiée le ${formatVerifiedDateFr(resolvedPrice.verifiedAt)}`
                : 'Grille indicative (non datée)'}
            </p>
          )}
        </div>
        {station.maxPowerKw > 0 && (
          <div className="detail-power-pill">
            <Zap size={16} aria-hidden="true" />
            <span>{Math.round(station.maxPowerKw)} kW max</span>
          </div>
        )}
      </div>

      {resolvedPrice.timeSlots && resolvedPrice.timeSlots.length > 1 && (
        <section className="detail-card-box hourly-schedule-card">
          <h2 className="detail-subhead">
            <Clock size={15} aria-hidden="true" />{' '}
            {resolvedPrice.source === 'ocpi'
              ? 'Tarifs horaires en direct (OCPI)'
              : 'Tarifs horaires (réf. réseau)'}
          </h2>
          <div className="hourly-slots-list">
            {resolvedPrice.timeSlots.map((slot) => {
              const isNow =
                hourlyInfo?.activeSlot?.startMin === slot.startMin &&
                hourlyInfo?.activeSlot?.endMin === slot.endMin;
              const slotTier = getPriceTier(slot.pricePerKwh, false);
              return (
                <div
                  key={`${slot.startMin}_${slot.endMin}`}
                  className={`hourly-slot-row${isNow ? ' is-now' : ''}`}
                >
                  <span className="hourly-slot-range">
                    <span>
                      {slot.startLabel} – {slot.endLabel}
                    </span>
                    {isNow && <span className="hourly-now-badge">En cours</span>}
                  </span>
                  <strong className={`hourly-slot-price tier-${slotTier}`}>
                    {formatPriceKwh(slot.pricePerKwh, true)}
                  </strong>
                </div>
              );
            })}
          </div>
          {dailyCheapestSlot &&
            resolvedPrice.pricePerKwh !== null &&
            dailyCheapestSlot.pricePerKwh < resolvedPrice.pricePerKwh - 0.004 && (
              <p className="hourly-next-tip">
                Tarif le plus bas :{' '}
                <strong>
                  {formatPriceKwh(dailyCheapestSlot.pricePerKwh, true)}
                </strong>{' '}
                dès {dailyCheapestSlot.startLabel}
              </p>
            )}
        </section>
      )}

      {/* Live Availability Card */}
      <section className="detail-avail-card">
        <div className="detail-avail-top">
          <div>
            <span className="detail-avail-eyebrow">Disponibilité en direct (IRVE dynamique)</span>
            <div className="detail-avail-headline">
              {station.availability && station.availability.knownCount > 0 ? (
                <span className={`avail-pill avail-${station.availability.status}`}>
                  <span className="avail-pill-dot" aria-hidden="true" />
                  {station.availability.status === 'available'
                    ? `${formatCount(station.availability.availableCount, 'borne libre', 'bornes libres')} sur ${
                        station.availability.totalCount
                      }`
                    : station.availability.status === 'occupied'
                    ? `Toutes les bornes occupées (0/${station.availability.totalCount})`
                    : 'Station signalée hors service'}
                </span>
              ) : station.availability && station.availability.staleCount > 0 ? (
                <span className="avail-pill avail-stale">
                  <span className="avail-pill-dot" aria-hidden="true" />
                  État temps réel indisponible
                </span>
              ) : (
                <span className="tier-meta">Statut temps réel non publié par cet opérateur</span>
              )}
            </div>
          </div>

          {onRefreshAvailability && station.pdcIds.length > 0 && (
            <button
              type="button"
              className="secondary-btn"
              style={{ padding: '0.35rem 0.65rem' }}
              disabled={isRefreshingAvail}
              onClick={async () => {
                setIsRefreshingAvail(true);
                setJustRefreshed(false);
                const ok = await onRefreshAvailability(station);
                setNowMs(Date.now());
                setIsRefreshingAvail(false);
                if (ok) {
                  setJustRefreshed(true);
                  if (refreshTimerRef.current !== null) {
                    window.clearTimeout(refreshTimerRef.current);
                  }
                  refreshTimerRef.current = window.setTimeout(() => {
                    setJustRefreshed(false);
                    refreshTimerRef.current = null;
                  }, 2200);
                }
              }}
            >
              <RefreshCw
                size={13}
                className={isRefreshingAvail ? 'spin' : ''}
                aria-hidden="true"
              />
              <span>
                {isRefreshingAvail
                  ? 'Actualisation…'
                  : justRefreshed
                  ? 'Actualisé ✓'
                  : 'Actualiser'}
              </span>
            </button>
          )}
        </div>

        {station.availability && station.availability.knownCount > 0 && (() => {
          const av = station.availability;
          const unaccountedCount = Math.max(
            0,
            av.totalCount - av.availableCount - av.occupiedCount - av.outOfServiceCount - av.staleCount
          );
          return (
            <div className="detail-avail-meta">
              <span>
                {av.availableCount} libre{av.availableCount > 1 ? 's' : ''} · {av.occupiedCount} occupée{av.occupiedCount > 1 ? 's' : ''} · {av.outOfServiceCount} HS
                {av.staleCount > 0 ? ` · ${av.staleCount} non fiable${av.staleCount > 1 ? 's' : ''}` : ''}
                {unaccountedCount > 0 ? ` · ${unaccountedCount} inconnu${unaccountedCount > 1 ? 's' : ''}` : ''}
              </span>
              <span className="detail-avail-timestamps">
                <span>
                  MÀJ opérateur : {formatRelativeTimestamp(av.latestTimestamp, nowMs)}
                </span>
              </span>
            </div>
          );
        })()}

        {station.availability &&
          station.availability.knownCount === 0 &&
          station.availability.staleCount > 0 && (
            <div className="detail-avail-meta">
              <span>
                Disponibilité non remontée par l’opérateur (dernière donnée :{' '}
                {formatRelativeTimestamp(station.availability.latestTimestamp, nowMs)}) — vérifiez
                directement chez {station.brand || station.operator}.
              </span>
            </div>
          )}
      </section>

      {/* Quick Specs */}
      <div className="detail-specs-grid">
        <div className="detail-spec-tile">
          <span>Points de charge</span>
          <strong>{formatCount(station.pointCount, 'borne', 'bornes')}</strong>
        </div>
        <div className="detail-spec-tile">
          <span>Connecteurs</span>
          <strong>{station.connectors.join(', ') || 'Non précisé'}</strong>
        </div>
        <div className="detail-spec-tile">
          <span>Paiement CB</span>
          <strong>
            <CreditCard size={13} aria-hidden="true" />{' '}
            {station.paymentCb ? 'Oui (TPE)' : station.paymentActe ? 'À l’acte / Appli' : 'Badge / Appli'}
          </strong>
        </div>
        <div className="detail-spec-tile">
          <span>Horaires</span>
          <strong>
            <Clock size={13} aria-hidden="true" /> {station.horaires || '24/7'}
          </strong>
        </div>
      </div>

      <p className="detail-address-line">
        📍 {station.address || station.city || 'Adresse non renseignée'}
      </p>

      {/* Simulation Card */}
      <section className="detail-card-box">
        <h2 className="detail-subhead">
          Simulation pour {vehicle.name} ({vehicle.startSoc}% → {vehicle.targetSoc}%)
        </h2>
        <div className="detail-sim-metrics">
          <div>
            <span>Énergie ajoutée</span>
            <strong>{formatFrenchNumber(sim.energyKwh)}&nbsp;kWh</strong>
          </div>
          <div>
            <span>Coût estimé</span>
            <strong className="accent-emerald-txt">
              {sim.estimatedCostEur !== null ? formatEur(sim.estimatedCostEur) : '—'}
            </strong>
          </div>
          <div>
            <span>Temps estimé</span>
            <strong>~{formatDuration(sim.estimatedMinutes)}</strong>
          </div>
          <div>
            <span>Autonomie gagnée</span>
            <strong>+{sim.estimatedRangeKm}&nbsp;km</strong>
          </div>
        </div>
        {detourEst.totalEffectiveEur !== null && detourEst.detourRoundTripKm > 0 && (
          <p className="detail-compare-line">
            Détour A/R ({formatFrenchNumber(detourEst.detourRoundTripKm, 1, 1)}&nbsp;km · +
            {formatDuration(detourEst.detourMinutes)}) :{' '}
            <strong>
              +{detourEst.detourEnergyCostEur !== null ? formatEur(detourEst.detourEnergyCostEur) : '—'}
            </strong>{' '}
            → Total réel{' '}
            <strong className="accent-emerald-txt">
              {formatEur(detourEst.totalEffectiveEur)}
            </strong>
            {detourEst.effectivePricePerKwh !== null && (
              <> · soit {formatPriceKwh(detourEst.effectivePricePerKwh, true)}</>
            )}
          </p>
        )}
        {sim.deltaVsHomeEur !== null && (
          <p className="detail-compare-line">
            Vs domicile ({formatPriceKwh(round2(vehicle.homeTariffPerKwh), true)}) :{' '}
            <strong>
              {sim.deltaVsHomeEur >= 0 ? '+' : ''}
              {formatEur(sim.deltaVsHomeEur)}
            </strong>
            {avgDelta !== null && (
              <>
                {' · '}Vs moyenne du secteur :{' '}
                <strong className={avgDelta <= 0 ? 'accent-emerald-txt' : 'accent-rose-txt'}>
                  {avgDelta <= 0 ? '' : '+'}
                  {formatEur(avgDelta)}
                </strong>
              </>
            )}
          </p>
        )}
      </section>

      {/* Subscription & Break-Even Analysis */}
      {(() => {
        const availablePlans = findAvailableSubscriptionsForStation(
          station.brand,
          station.operator
        );
        if (availablePlans.length === 0) return null;
        const publicBase =
          resolvedPrice.source === 'subscription'
            ? resolvedPrice.publicPricePerKwh ?? null
            : resolvedPrice.pricePerKwh;
        return (
          <section className="detail-card-box sub-breakeven-card">
            <h2 className="detail-subhead">
              <Ticket size={15} aria-hidden="true" /> Abonnement &amp; seuil de rentabilité
            </h2>
            <div className="sub-detail-list">
              {availablePlans.map((plan) => {
                const isActive = activeSubscriptions.includes(plan.id);
                const be = computeSubscriptionBreakeven(plan, publicBase, vehicle);
                const subVerifiedFr = formatVerifiedDateFr(plan.verifiedAt);
                const isDynamicSub = Boolean(plan.discountPercent || plan.discountEurPerKwh);
                return (
                  <div key={plan.id} className="sub-detail-row">
                    <div className="sub-detail-head">
                      <div>
                        <strong>{plan.name}</strong>
                        <span className="sub-monthly-tag">
                          {' · Abo '}
                          {plan.monthlyLabel}
                          {subVerifiedFr ? ` · vérifié le ${subVerifiedFr}` : ' · non daté'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`sub-detail-toggle${isActive ? ' active' : ''}`}
                        aria-pressed={isActive}
                        onClick={() => onToggleSubscription(plan.id)}
                      >
                        {isActive ? 'Actif ✓' : 'Activer'}
                      </button>
                    </div>
                    <div className="sub-detail-rates">
                      <strong>
                        {isDynamicSub ? '~' : ''}
                        {formatPriceKwh(be.effectiveSubPricePerKwh, true)}
                        {plan.discountPercent
                          ? ` (-${plan.discountPercent} %)`
                          : plan.discountEurPerKwh
                          ? ` (-${formatPriceKwh(plan.discountEurPerKwh, true)})`
                          : ''}
                      </strong>{' '}
                      avec abo vs{' '}
                      <span>{formatPriceKwh(be.baselinePublicPerKwh, true)}</span> sans abo
                      {be.isProfitable && (
                        <strong className="accent-emerald-txt">
                          {' '}
                          (-{formatEur(be.savingsPerChargeEur)}/recharge)
                        </strong>
                      )}
                    </div>
                    <div className="sub-detail-breakeven">
                      {be.isProfitable ? (
                        <>
                          <div>
                            Rentable dès <strong>{be.breakEvenKwh}&nbsp;kWh/mois</strong> (~
                            {formatFrenchNumber(be.breakEvenCharges ?? 0)}&nbsp;recharge
                            {(be.breakEvenCharges ?? 0) >= 2 ? 's' : ''}
                            {be.breakEvenKm ? ` · ~${be.breakEvenKm}\u00A0km` : ''})
                          </div>
                          <small className="breakeven-formula">
                            Calcul : {formatEur(plan.monthlyPriceEur)}&nbsp;÷&nbsp;
                            {formatPriceKwh(be.savingsPerKwh, true)} économisés
                          </small>
                        </>
                      ) : (
                        <span>Déjà moins cher sans abonnement sur ce tarif.</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Technical specs, multi-power tiers & raw IRVE disclosure */}
      {(station.tiers.length > 1 ||
        station.rawTariff ||
        station.tariffUrl ||
        station.dateMaj) && (
        <details className="irve-raw-details">
          <summary>Détails techniques, puissances &amp; données IRVE</summary>
          <div className="irve-raw-body">
            {station.tiers.length > 1 && (
              <ul className="tiers-list" style={{ marginBottom: '0.65rem' }}>
                {station.tiers.map((tier, idx) => (
                  <li key={`${tier.powerKw}_${idx}`} className="tier-row">
                    <div>
                      <strong>{tier.powerKw > 0 ? `${tier.powerKw} kW` : 'Puissance NC'}</strong>
                      <span className="tier-meta">
                        {' '}
                        · {tier.pointCount} PDC · {tier.connectors.join('/') || 'Prise'}
                      </span>
                    </div>
                    <span className={`tier-price-pill tier-${tier.resolvedPrice.tier}`}>
                      {formatPriceKwh(
                        tier.resolvedPrice.pricePerKwh,
                        true,
                        tier.resolvedPrice.tier === 'free'
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {station.rawTariff && (
              <p>
                <strong>Champ tarification :</strong> <code>{station.rawTariff}</code>
              </p>
            )}
            {station.conditionAcces && (
              <p>
                <strong>Accès :</strong> {station.conditionAcces}
              </p>
            )}
            {station.dateMaj && (
              <p>
                <strong>Dernière MÀJ IRVE :</strong> {station.dateMaj}
              </p>
            )}
            {station.tariffUrl && (
              <a
                href={station.tariffUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="open-sheet-link"
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Voir la grille tarifaire opérateur</span>
              </a>
            )}
          </div>
        </details>
      )}

      {/* Local User Price Override Form */}
      <form className="detail-card-box override-form" onSubmit={handleSaveSubmit} noValidate>
        <div className="override-header">
          <h2 className="detail-subhead">
            <CheckCircle2 size={15} aria-hidden="true" /> Corriger / Noter le prix réel
          </h2>
          {existingOverride && (
            <button
              type="button"
              className="discard-draft-btn"
              onClick={() => onDeleteOverride(station.id)}
            >
              <RotateCcw size={12} aria-hidden="true" /> Réinitialiser
            </button>
          )}
        </div>
        <div className="override-inputs-row">
          <div className="field-group">
            <label htmlFor="override-price-input">Prix relevé (€/kWh)</label>
            <input
              id="override-price-input"
              type="text"
              inputMode="decimal"
              placeholder="ex. 0.39"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="override-note-input">Note (optionnel)</label>
            <input
              id="override-note-input"
              type="text"
              placeholder="ex. Vu sur borne CB / appli"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
            />
          </div>
        </div>
        {formError && <p className="field-error-text">{formError}</p>}
        <button type="submit" className="primary-btn-sm" style={{ width: '100%', justifyContent: 'center' }}>
          <Save size={15} aria-hidden="true" />
          <span>Enregistrer mon tarif pour cette borne</span>
        </button>
      </form>

      {/* Primary Action Buttons */}
      <div className="detail-actions-footer">
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="secondary-btn"
          style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}
        >
          <Navigation size={15} aria-hidden="true" />
          <span>Google Maps</span>
        </a>
        <a
          href={wazeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="secondary-btn"
          style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}
        >
          <Navigation size={15} aria-hidden="true" />
          <span>Waze</span>
        </a>
        <button
          type="button"
          className={`secondary-btn${isFavorite ? ' active-fav-btn' : ''}`}
          onClick={() => onToggleFavorite(station)}
          aria-pressed={isFavorite}
        >
          <Heart
            size={15}
            fill={isFavorite ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          <span>{isFavorite ? 'Favori' : 'Sauver'}</span>
        </button>
      </div>

      <button
        type="button"
        className="primary-validate-btn"
        style={{ marginTop: '0.65rem' }}
        onClick={() => {
          onClose();
          onLogChargeHere(station);
        }}
      >
        <Plus size={18} aria-hidden="true" />
        <span>Enregistrer une recharge ici</span>
      </button>
    </ModalDialog>
  );
};
