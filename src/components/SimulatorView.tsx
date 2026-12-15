import React, { useEffect, useMemo, useState } from 'react';
import { BatteryCharging, Car, Coins, Gauge, Plus, Sparkles, Ticket, TrendingDown, X } from 'lucide-react';
import { EV_PRESETS, EvPreset, SUBSCRIPTION_PLANS } from '../data/networkTariffs';
import { ChargingStation, VehicleProfile } from '../types/charging';
import {
  computeSubscriptionBreakeven,
  estimateChargeSession,
  formatPriceKwh,
  formatVerifiedDateFr,
} from '../utils/tariffParser';
import {
  formatDuration,
  formatEur,
  formatFrenchNumber,
  round2,
} from '../utils/textFormat';

interface SimulatorViewProps {
  vehicle: VehicleProfile;
  customVehicles: EvPreset[];
  stations: ChargingStation[];
  locationLabel: string;
  activeSubscriptions: string[];
  onUpdateVehicle: (next: VehicleProfile) => void;
  onAddCustomVehicle: (preset: EvPreset) => void;
  onDeleteCustomVehicle: (id: string) => void;
  onSelectStation: (station: ChargingStation) => void;
  onToggleSubscription: (planId: string) => void;
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  vehicle,
  customVehicles,
  stations,
  locationLabel,
  activeSubscriptions,
  onUpdateVehicle,
  onAddCustomVehicle,
  onDeleteCustomVehicle,
  onSelectStation,
  onToggleSubscription,
}) => {
  const [customTariff, setCustomTariff] = useState<string>('0.45');
  const [homeTariffInput, setHomeTariffInput] = useState<string>(() =>
    round2(vehicle.homeTariffPerKwh).toFixed(2)
  );
  const [isAddingVehicle, setIsAddingVehicle] = useState<boolean>(false);

  useEffect(() => {
    setHomeTariffInput(round2(vehicle.homeTariffPerKwh).toFixed(2));
  }, [vehicle.homeTariffPerKwh]);
  const [newVehName, setNewVehName] = useState<string>('');
  const [newVehBattery, setNewVehBattery] = useState<string>('60');
  const [newVehMaxDc, setNewVehMaxDc] = useState<string>('130');
  const [newVehConso, setNewVehConso] = useState<string>('16.5');
  const [vehFormError, setVehFormError] = useState<string | null>(null);

  const startProgress = `${vehicle.startSoc}%`;
  const targetProgress = `${vehicle.targetSoc}%`;

  const parsedCustom = Number.parseFloat(customTariff.replace(',', '.'));
  const hasValidCustomTariff =
    customTariff.trim().length > 0 && Number.isFinite(parsedCustom) && parsedCustom >= 0;
  const baseEst = estimateChargeSession(
    hasValidCustomTariff ? parsedCustom : null,
    vehicle.maxDcKw,
    vehicle
  );

  const sectorLadder = useMemo(() => {
    const priced = stations
      .filter((s) => {
        const p = s.resolvedPrice.pricePerKwh;
        if (p === null || !Number.isFinite(p) || p < 0) return false;
        if (p === 0) {
          return s.isFree || s.resolvedPrice.tier === 'free' || s.resolvedPrice.source === 'user';
        }
        return true;
      })
      .sort(
        (a, b) =>
          (a.resolvedPrice.pricePerKwh ?? 999) - (b.resolvedPrice.pricePerKwh ?? 999)
      );

    if (priced.length === 0) return null;

    const cheapest = priced[0];
    const priciest = priced[priced.length - 1];
    const medianStation = priced[Math.floor(priced.length / 2)];

    const cheapestPrice = cheapest.resolvedPrice.pricePerKwh!;
    const medianPrice = medianStation.resolvedPrice.pricePerKwh!;
    const priciestPrice = priciest.resolvedPrice.pricePerKwh!;

    const cheapestEst = estimateChargeSession(cheapestPrice, cheapest.maxPowerKw, vehicle);
    const medianEst = estimateChargeSession(medianPrice, medianStation.maxPowerKw, vehicle);
    const priciestEst = estimateChargeSession(priciestPrice, priciest.maxPowerKw, vehicle);

    const maxSavingsEur =
      priciestEst.estimatedCostEur !== null && cheapestEst.estimatedCostEur !== null
        ? Math.max(
            0,
            Math.round((priciestEst.estimatedCostEur - cheapestEst.estimatedCostEur) * 100) / 100
          )
        : 0;

    return {
      count: priced.length,
      topCheap: priced.slice(0, 4),
      cheapest,
      medianStation,
      priciest,
      cheapestEst,
      medianEst,
      priciestEst,
      maxSavingsEur,
    };
  }, [stations, vehicle]);

  const handleSelectPreset = (presetId: string) => {
    const preset =
      EV_PRESETS.find((p) => p.id === presetId) ??
      customVehicles.find((p) => p.id === presetId);
    if (!preset) return;
    setIsAddingVehicle(false);
    setVehFormError(null);
    onUpdateVehicle({
      ...vehicle,
      name: preset.name,
      batteryKwh: preset.batteryKwh,
      maxDcKw: preset.maxDcKw,
      consumptionKwhPer100: preset.consumptionKwhPer100,
    });
  };

  const handleSaveNewVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newVehName.trim();
    const battery = Number.parseFloat(newVehBattery.replace(',', '.'));
    const maxDc = Number.parseFloat(newVehMaxDc.replace(',', '.'));
    const conso = Number.parseFloat(newVehConso.replace(',', '.'));
    if (!trimmedName) {
      setVehFormError('Indiquez le nom du véhicule.');
      return;
    }
    if (!Number.isFinite(battery) || battery < 10 || battery > 200) {
      setVehFormError('Capacité batterie attendue entre 10 et 200 kWh.');
      return;
    }
    if (!Number.isFinite(maxDc) || maxDc < 7 || maxDc > 400) {
      setVehFormError('Puissance DC max attendue entre 7 et 400 kW.');
      return;
    }
    if (!Number.isFinite(conso) || conso < 8 || conso > 40) {
      setVehFormError('Consommation attendue entre 8 et 40 kWh/100.');
      return;
    }

    onAddCustomVehicle({
      id: `veh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${trimmedName} (${Math.round(battery)} kWh)`,
      batteryKwh: Math.round(battery * 10) / 10,
      maxDcKw: Math.round(maxDc),
      consumptionKwhPer100: Math.round(conso * 10) / 10,
    });
    setNewVehName('');
    setVehFormError(null);
    setIsAddingVehicle(false);
  };

  return (
    <div className="simulator-view">
      {/* Live SoC & Energy Hero */}
      <section className="sim-hero-card">
        <div className="section-heading">
          <BatteryCharging size={18} className="accent-icon" aria-hidden="true" />
          <h2>Simulation de recharge</h2>
        </div>

        <div className="soc-readout-row">
          <div className="soc-pill">
            <span>Départ</span>
            <strong>{vehicle.startSoc}%</strong>
          </div>
          <div className="soc-arrow">→</div>
          <div className="soc-pill target">
            <span>Cible</span>
            <strong>{vehicle.targetSoc}%</strong>
          </div>
          <div className="soc-energy-pill">
            <strong>+{formatFrenchNumber(baseEst.energyKwh)} kWh</strong>
            <span>~+{baseEst.estimatedRangeKm}&nbsp;km</span>
          </div>
        </div>

        <div className="slider-stack">
          <div className="slider-row">
            <label htmlFor="sim-start-soc">
              Niveau à l’arrivée : <strong>{vehicle.startSoc}%</strong>
            </label>
            <input
              id="sim-start-soc"
              type="range"
              min={0}
              max={90}
              step={5}
              value={vehicle.startSoc}
              style={{ '--progress': startProgress } as React.CSSProperties}
              onChange={(e) => {
                const nextStart = Number(e.target.value);
                onUpdateVehicle({
                  ...vehicle,
                  startSoc: nextStart,
                  targetSoc: Math.max(vehicle.targetSoc, Math.min(100, nextStart + 5)),
                });
              }}
            />
          </div>

          <div className="slider-row">
            <label htmlFor="sim-target-soc">
              Objectif fin de charge : <strong>{vehicle.targetSoc}%</strong>
            </label>
            <input
              id="sim-target-soc"
              type="range"
              min={10}
              max={100}
              step={5}
              value={vehicle.targetSoc}
              style={{ '--progress': targetProgress } as React.CSSProperties}
              onChange={(e) => {
                const nextTarget = Number(e.target.value);
                onUpdateVehicle({
                  ...vehicle,
                  targetSoc: nextTarget,
                  startSoc: Math.min(vehicle.startSoc, Math.max(0, nextTarget - 5)),
                });
              }}
            />
          </div>
        </div>

        <div className="custom-calc-strip">
          <div className="custom-calc-input-wrap">
            <label htmlFor="custom-tariff-input">Tester un tarif (€/kWh)</label>
            <input
              id="custom-tariff-input"
              type="text"
              inputMode="decimal"
              value={customTariff}
              onChange={(e) => setCustomTariff(e.target.value)}
            />
          </div>
          <div className="custom-calc-result">
            <span>Coût du plein partiel</span>
            <strong className="accent-emerald-txt">
              {baseEst.estimatedCostEur !== null
                ? formatEur(baseEst.estimatedCostEur)
                : 'Coût non calculable'}
            </strong>
            <small>
              Domicile ({formatPriceKwh(round2(vehicle.homeTariffPerKwh), true)}) :{' '}
              {formatEur(baseEst.homeCostEur)}
            </small>
          </div>
        </div>
      </section>

      {/* Sector Cost Comparison Ladder */}
      <section className="sim-section-card">
        <div className="section-heading">
          <TrendingDown size={18} style={{ color: 'var(--accent-emerald)' }} aria-hidden="true" />
          <h2>Comparatif autour de {locationLabel}</h2>
        </div>

        {sectorLadder ? (
          <>
            <div className="savings-callout">
              <Sparkles size={16} aria-hidden="true" />
              <span>
                Jusqu’à{' '}
                <strong>{formatEur(sectorLadder.maxSavingsEur)} économisés</strong>{' '}
                sur cette recharge ({formatFrenchNumber(baseEst.energyKwh)}&nbsp;kWh) parmi les{' '}
                {sectorLadder.count}&nbsp;stations tarifées !
              </span>
            </div>

            <div className="ladder-grid">
              <div className="ladder-tile cheap">
                <span className="ladder-label">Moins chère</span>
                <strong>
                  {formatPriceKwh(sectorLadder.cheapest.resolvedPrice.pricePerKwh, true)}
                </strong>
                <div className="ladder-cost">
                  {sectorLadder.cheapestEst.estimatedCostEur !== null
                    ? formatEur(sectorLadder.cheapestEst.estimatedCostEur)
                    : '—'}
                </div>
                <span className="ladder-brand">{sectorLadder.cheapest.brand}</span>
              </div>

              <div className="ladder-tile mid">
                <span className="ladder-label">Médiane zone</span>
                <strong>
                  {formatPriceKwh(sectorLadder.medianStation.resolvedPrice.pricePerKwh, true)}
                </strong>
                <div className="ladder-cost">
                  {sectorLadder.medianEst.estimatedCostEur !== null
                    ? formatEur(sectorLadder.medianEst.estimatedCostEur)
                    : '—'}
                </div>
                <span className="ladder-brand">{sectorLadder.medianStation.brand}</span>
              </div>

              <div className="ladder-tile pricey">
                <span className="ladder-label">Plus chère</span>
                <strong>
                  {formatPriceKwh(sectorLadder.priciest.resolvedPrice.pricePerKwh, true)}
                </strong>
                <div className="ladder-cost">
                  {sectorLadder.priciestEst.estimatedCostEur !== null
                    ? formatEur(sectorLadder.priciestEst.estimatedCostEur)
                    : '—'}
                </div>
                <span className="ladder-brand">{sectorLadder.priciest.brand}</span>
              </div>
            </div>

            <div className="top-cheap-list">
              <h3>Meilleurs prix €/kWh à proximité</h3>
              {sectorLadder.topCheap.map((st) => {
                const est = estimateChargeSession(
                  st.resolvedPrice.pricePerKwh,
                  st.maxPowerKw,
                  vehicle
                );
                const distVal = st.roadDistanceKm ?? st.distanceKm;
                return (
                  <button
                    key={st.id}
                    type="button"
                    className="top-cheap-row"
                    onClick={() => onSelectStation(st)}
                  >
                    <div className="top-cheap-info">
                      <strong>{st.name}</strong>
                      <span>
                        {st.brand} · {Math.round(st.maxPowerKw)}&nbsp;kW ·{' '}
                        {formatFrenchNumber(distVal, 1, 1)}&nbsp;km
                      </span>
                    </div>
                    <div className="top-cheap-prices">
                      <span className={`tier-price-pill tier-${st.resolvedPrice.tier}`}>
                        {formatPriceKwh(st.resolvedPrice.pricePerKwh, true)}
                      </span>
                      <small>
                        {est.estimatedCostEur !== null
                          ? `~${formatEur(est.estimatedCostEur)}`
                          : '—'}{' '}
                        · {formatDuration(est.estimatedMinutes)}
                      </small>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="empty-hint">
            Chargez des stations dans l’onglet Bornes pour comparer les coûts du secteur.
          </p>
        )}
      </section>

      {/* Vehicle Configuration */}
      <section className="sim-section-card">
        <div className="section-heading">
          <Car size={18} style={{ color: 'var(--accent-cyan)' }} aria-hidden="true" />
          <h2>Mon véhicule</h2>
        </div>

        <div className="preset-chips-wrap">
          {EV_PRESETS.map((preset) => {
            const active = vehicle.name === preset.name;
            return (
              <button
                key={preset.id}
                type="button"
                className={`swap-chip-btn${active ? ' active' : ''}`}
                onClick={() => handleSelectPreset(preset.id)}
              >
                {preset.name.split(' (')[0]}
              </button>
            );
          })}
          {customVehicles.map((preset) => {
            const active = vehicle.name === preset.name;
            return (
              <span
                key={preset.id}
                className={`custom-vehicle-chip-wrap${active ? ' active' : ''}`}
              >
                <button
                  type="button"
                  className="swap-chip-btn"
                  onClick={() => handleSelectPreset(preset.id)}
                >
                  {preset.name.split(' (')[0]}
                </button>
                <button
                  type="button"
                  className="custom-vehicle-del-btn"
                  aria-label={`Supprimer ${preset.name}`}
                  onClick={() => onDeleteCustomVehicle(preset.id)}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </span>
            );
          })}
          <button
            type="button"
            className="swap-chip-btn add-vehicle-chip"
            aria-expanded={isAddingVehicle}
            onClick={() => {
              setIsAddingVehicle((prev) => !prev);
              setVehFormError(null);
            }}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Ajouter un véhicule</span>
          </button>
        </div>

        {isAddingVehicle ? (
          <form className="add-vehicle-form" onSubmit={handleSaveNewVehicle} noValidate>
            <div className="field-group">
              <label htmlFor="new-veh-name">Nom du modèle</label>
              <input
                id="new-veh-name"
                type="text"
                placeholder="Ex. BYD Dolphin, Volvo EX30…"
                value={newVehName}
                onChange={(e) => setNewVehName(e.target.value)}
              />
            </div>
            <div className="vehicle-fields-grid">
              <div className="field-group">
                <label htmlFor="new-veh-bat">Batterie (kWh)</label>
                <input
                  id="new-veh-bat"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={newVehBattery}
                  onChange={(e) => setNewVehBattery(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="new-veh-dc">Pic DC (kW)</label>
                <input
                  id="new-veh-dc"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  value={newVehMaxDc}
                  onChange={(e) => setNewVehMaxDc(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="new-veh-conso">Conso (kWh/100)</label>
                <input
                  id="new-veh-conso"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={newVehConso}
                  onChange={(e) => setNewVehConso(e.target.value)}
                />
              </div>
            </div>
            {vehFormError && <p className="field-error-text">{vehFormError}</p>}
            <div className="add-vehicle-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setIsAddingVehicle(false);
                  setVehFormError(null);
                }}
              >
                Annuler
              </button>
              <button type="submit" className="primary-btn-sm">
                Enregistrer
              </button>
            </div>
          </form>
        ) : (
          <div className="vehicle-fields-grid" key={vehicle.name}>
            <div className="field-group">
              <label htmlFor="veh-battery">Batterie utile (kWh)</label>
              <input
                id="veh-battery"
                type="number"
                min={10}
                max={200}
                step={0.5}
                value={vehicle.batteryKwh}
                onChange={(e) =>
                  onUpdateVehicle({
                    ...vehicle,
                    batteryKwh: Math.max(10, Number(e.target.value) || 60),
                  })
                }
              />
            </div>
            <div className="field-group">
              <label htmlFor="veh-max-kw">
                <Gauge size={13} aria-hidden="true" /> Pic DC (kW)
              </label>
              <input
                id="veh-max-kw"
                type="number"
                min={7}
                max={400}
                step={1}
                value={vehicle.maxDcKw}
                onChange={(e) =>
                  onUpdateVehicle({
                    ...vehicle,
                    maxDcKw: Math.max(7, Number(e.target.value) || 100),
                  })
                }
              />
            </div>
            <div className="field-group">
              <label htmlFor="veh-conso">Conso (kWh/100)</label>
              <input
                id="veh-conso"
                type="number"
                min={8}
                max={40}
                step={0.1}
                value={vehicle.consumptionKwhPer100}
                onChange={(e) =>
                  onUpdateVehicle({
                    ...vehicle,
                    consumptionKwhPer100: Math.max(8, Number(e.target.value) || 16),
                  })
                }
              />
            </div>
            <div className="field-group">
              <label htmlFor="veh-home">
                <Coins size={13} aria-hidden="true" /> Tarif maison (€/kWh)
              </label>
              <input
                id="veh-home"
                type="text"
                inputMode="decimal"
                placeholder="0.20"
                value={homeTariffInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setHomeTariffInput(raw);
                  const parsed = Number.parseFloat(raw.replace(',', '.'));
                  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 2) {
                    onUpdateVehicle({
                      ...vehicle,
                      homeTariffPerKwh: round2(parsed),
                    });
                  }
                }}
                onBlur={() => {
                  const parsed = Number.parseFloat(homeTariffInput.replace(',', '.'));
                  const clean =
                    Number.isFinite(parsed) && parsed >= 0 && parsed <= 2
                      ? round2(parsed)
                      : round2(vehicle.homeTariffPerKwh);
                  setHomeTariffInput(clean.toFixed(2));
                  onUpdateVehicle({ ...vehicle, homeTariffPerKwh: clean });
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Subscription Break-Even Comparison */}
      <section className="sim-section-card">
        <div className="section-heading">
          <Ticket size={18} style={{ color: 'var(--accent-purple)' }} aria-hidden="true" />
          <h2>Rentabilité des abonnements</h2>
        </div>
        <p className="tier-meta" style={{ margin: '0 0 0.7rem' }}>
          Pour des recharges de <strong>+{baseEst.energyKwh} kWh</strong> ({vehicle.startSoc}% →{' '}
          {vehicle.targetSoc}%), seuil mensuel pour amortir l’abo :
        </p>

        <div className="sim-subs-list">
          {SUBSCRIPTION_PLANS.map((plan) => ({
            plan,
            be: computeSubscriptionBreakeven(plan, null, vehicle),
          }))
            .sort((a, b) => (a.be.breakEvenKwh ?? 9999) - (b.be.breakEvenKwh ?? 9999))
            .map(({ plan, be }) => {
              const isActive = activeSubscriptions.includes(plan.id);
              const verifiedFr = formatVerifiedDateFr(plan.verifiedAt);
              const isDynamicSub = Boolean(plan.discountPercent || plan.discountEurPerKwh);
              return (
                <div
                  key={plan.id}
                  className={`sub-detail-row${isActive ? ' is-active' : ''}`}
                >
                  <div className="sub-detail-head">
                    <div>
                      <strong>{plan.name}</strong>
                      <span className="sub-monthly-tag">
                        {' · '}
                        {plan.monthlyLabel}
                        {verifiedFr ? ` · vérifié le ${verifiedFr}` : ''}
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
                    vs <span>{formatPriceKwh(be.baselinePublicPerKwh, true)}</span> sans abo
                    {be.isProfitable && (
                      <strong className="accent-emerald-txt">
                        {' '}
                        (-{formatEur(be.savingsPerChargeEur)}/rech.)
                      </strong>
                    )}
                  </div>
                  {be.isProfitable && (
                    <div className="sub-detail-breakeven">
                      <div>
                        Rentable dès <strong>{be.breakEvenKwh}&nbsp;kWh/mois</strong> (~
                        {formatFrenchNumber(be.breakEvenCharges ?? 0)}&nbsp;rech.
                        {be.breakEvenKm ? ` · ~${be.breakEvenKm}\u00A0km` : ''})
                      </div>
                      <small className="breakeven-formula">
                        Calcul : {formatEur(plan.monthlyPriceEur)}&nbsp;÷&nbsp;
                        {formatPriceKwh(be.savingsPerKwh, true)} économisés
                      </small>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </section>
    </div>
  );
};
