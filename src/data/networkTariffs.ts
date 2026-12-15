import { OcpiTimeSlot, VehicleProfile } from '../types/charging';

export interface NetworkTariffRule {
  id: string;
  displayName: string;
  /** Keywords checked against normalized brand (nom_enseigne) and operator (nom_operateur) */
  patterns: string[];
  acPerKwh?: number;
  dcFastPerKwh?: number;
  hpcPerKwh?: number;
  dcTimeSlots?: OcpiTimeSlot[];
  verifiedAt: string | null;
  note: string;
}

export const PRIORITY_NETWORK_IDS = [
  'iecharge',
  'lidl',
  'izivia-fast',
  'tesla',
  'carrefour',
  'electra',
  'powerdot',
  'driveco',
  'leclerc',
  'aldi',
  'engie-vianeo',
  'totalenergies',
  'ionity',
  'fastned',
  'mobilize',
  'izivia',
] as const;

export const NETWORK_TARIFFS: NetworkTariffRule[] = [
  {
    id: 'iecharge',
    displayName: 'IECharge',
    patterns: ['iecharge', 'nw iecharge', 'nw groupe'],
    dcFastPerKwh: 0.25,
    hpcPerKwh: 0.25,
    verifiedAt: '2026-12-15',
    note: 'Réf. publique sans abonnement (0,25 €/kWh TTC en direct/appli)',
  },
  {
    id: 'lidl',
    displayName: 'Lidl',
    patterns: ['lidl'],
    acPerKwh: 0.29,
    dcFastPerKwh: 0.39,
    hpcPerKwh: 0.39,
    verifiedAt: '2026-12-15',
    note: 'Tarif CB/sans appli (AC 0,29 € · DC 0,39 €/kWh · 0,18 €/0,29 € via appli gratuite Lidl Plus)',
  },
  {
    id: 'izivia-fast',
    displayName: 'Izivia Fast',
    patterns: ['izivia fast'],
    acPerKwh: 0.30,
    dcFastPerKwh: 0.35,
    hpcPerKwh: 0.35,
    dcTimeSlots: [
      { startMin: 0, endMin: 540, startLabel: '00h', endLabel: '09h', pricePerKwh: 0.35 },
      { startMin: 540, endMin: 660, startLabel: '09h', endLabel: '11h', pricePerKwh: 0.30 },
      { startMin: 660, endMin: 900, startLabel: '11h', endLabel: '15h', pricePerKwh: 0.35 },
      { startMin: 900, endMin: 1020, startLabel: '15h', endLabel: '17h', pricePerKwh: 0.30 },
      { startMin: 1020, endMin: 1440, startLabel: '17h', endLabel: '00h', pricePerKwh: 0.35 },
    ],
    verifiedAt: '2026-12-13',
    note: 'IZIVIA Fast (McDonald’s) · 0,35 €/kWh sans abo (0,30 € en Happy Hours 9h–11h & 15h–17h)',
  },
  {
    id: 'tesla',
    displayName: 'Tesla Supercharger',
    patterns: ['tesla supercharger', 'tesla france', 'tesla'],
    dcFastPerKwh: 0.45,
    hpcPerKwh: 0.45,
    verifiedAt: '2026-12-15',
    note: 'Repli sans abo (~0,45–0,67 € selon heure/station · tarif horaire OCPI prioritaire)',
  },
  {
    id: 'carrefour',
    displayName: 'Carrefour Énergies',
    patterns: ['carrefour energies', 'carrefour'],
    acPerKwh: 0.30,
    dcFastPerKwh: 0.49,
    hpcPerKwh: 0.54,
    verifiedAt: '2026-12-15',
    note: 'Réf. Carrefour Énergies sans abo (AC ~0,23–0,39 € · DC 0,49–0,54 €/kWh)',
  },
  {
    id: 'electra',
    displayName: 'Electra',
    patterns: ['electra'],
    dcFastPerKwh: 0.54,
    hpcPerKwh: 0.54,
    verifiedAt: '2026-12-15',
    note: 'Tarif dynamique appli Electra (~0,39–0,64 € · -0,20 €/kWh avec Electra+ Smart)',
  },
  {
    id: 'powerdot',
    displayName: 'Powerdot',
    patterns: ['power dot', 'powerdot'],
    acPerKwh: 0.39,
    dcFastPerKwh: 0.49,
    hpcPerKwh: 0.54,
    verifiedAt: '2026-12-15',
    note: 'Réf. Powerdot sans abonnement (~0,38–0,54 €/kWh selon station)',
  },
  {
    id: 'driveco',
    displayName: 'Driveco',
    patterns: ['driveco'],
    acPerKwh: 0.35,
    dcFastPerKwh: 0.50,
    hpcPerKwh: 0.53,
    verifiedAt: '2026-12-15',
    note: 'Réf. appli Driveco sans abo (AC 0,35 € · DC 0,50 € · HPC 0,53 €/kWh · ~+10 % en CB directe)',
  },
  {
    id: 'leclerc',
    displayName: 'E.Leclerc',
    patterns: ['e.leclerc', 'leclerc'],
    acPerKwh: 0.17,
    dcFastPerKwh: 0.45,
    hpcPerKwh: 0.45,
    verifiedAt: '2026-12-15',
    note: 'Réf. Charge E-Lec (AC 22 kW 0,17 € · DC ~0,45 €/kWh variable selon magasin)',
  },
  {
    id: 'aldi',
    displayName: 'Aldi',
    patterns: ['aldi'],
    acPerKwh: 0.29,
    dcFastPerKwh: 0.42,
    hpcPerKwh: 0.42,
    verifiedAt: '2026-12-15',
    note: 'Réf. indicative Aldi (varie selon exploitant local · CB directe dès ~0,28–0,42 €)',
  },
  {
    id: 'engie-vianeo',
    displayName: 'ENGIE Vianeo',
    patterns: ['engie vianeo', 'vianeo', 'engie'],
    acPerKwh: 0.40,
    dcFastPerKwh: 0.54,
    hpcPerKwh: 0.60,
    verifiedAt: '2026-12-15',
    note: 'Réf. ENGIE Vianeo sans abo (~0,54 € appli · ~0,60 € CB autoroute · 0,33 € avec abo Max)',
  },
  {
    id: 'totalenergies',
    displayName: 'TotalEnergies',
    patterns: ['totalenergies', 'total ev', 'total marketing'],
    acPerKwh: 0.38,
    dcFastPerKwh: 0.52,
    hpcPerKwh: 0.62,
    verifiedAt: '2026-12-15',
    note: 'Réf. TotalEnergies (≤ 50 kW 0,52 € · > 50 kW 0,62 €/kWh)',
  },
  {
    id: 'ionity',
    displayName: 'IONITY',
    patterns: ['ionity'],
    dcFastPerKwh: 0.59,
    hpcPerKwh: 0.59,
    verifiedAt: '2026-12-15',
    note: 'Tarif direct IONITY 0,59 €/kWh (0,33 €/kWh avec Passport Power)',
  },
  {
    id: 'fastned',
    displayName: 'Fastned',
    patterns: ['fastned'],
    dcFastPerKwh: 0.61,
    hpcPerKwh: 0.61,
    verifiedAt: '2026-12-15',
    note: 'Tarif direct Fastned ~0,61 €/kWh (~0,43 €/kWh avec abo Gold -30 %)',
  },
  {
    id: 'r3',
    displayName: 'R3',
    patterns: ['r3', 'norauto'],
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. publique R3 sans abonnement (~0,55 €/kWh)',
  },
  {
    id: 'atlante',
    displayName: 'Atlante',
    patterns: ['atlante'],
    dcFastPerKwh: 0.59,
    hpcPerKwh: 0.59,
    verifiedAt: null,
    note: 'Réf. publique Atlante (~0,59 €/kWh)',
  },
  {
    id: 'bp-pulse',
    displayName: 'bp pulse',
    patterns: ['bp pulse', 'bp france'],
    dcFastPerKwh: 0.59,
    hpcPerKwh: 0.59,
    verifiedAt: null,
    note: 'Réf. publique bp pulse (~0,59 €/kWh)',
  },
  {
    id: 'mobilize',
    displayName: 'Mobilize Fast Charge',
    patterns: ['mobilize'],
    acPerKwh: 0.39,
    dcFastPerKwh: 0.59,
    hpcPerKwh: 0.59,
    verifiedAt: '2026-12-15',
    note: 'Réf. Mobilize / Plug Inn (0,59 € CB · 0,46 € passe gratuit Renault · 0,39 € abo Intense)',
  },
  {
    id: 'evzen',
    displayName: 'EVzen',
    patterns: ['evzen'],
    acPerKwh: 0.39,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. EVzen sans abonnement (~0,55 €/kWh DC)',
  },
  {
    id: 'zunder',
    displayName: 'Zunder',
    patterns: ['zunder', 'easycharger'],
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. Zunder sans abonnement (~0,55 €/kWh)',
  },
  {
    id: 'allego',
    displayName: 'Allego',
    patterns: ['allego'],
    acPerKwh: 0.45,
    dcFastPerKwh: 0.59,
    hpcPerKwh: 0.65,
    verifiedAt: null,
    note: 'Réf. Allego tarif public (~0,59–0,65 €/kWh en DC)',
  },
  {
    id: 'izivia',
    displayName: 'Izivia',
    patterns: ['izivia'],
    acPerKwh: 0.35,
    dcFastPerKwh: 0.45,
    hpcPerKwh: 0.45,
    verifiedAt: '2026-12-15',
    note: 'Réf. IZIVIA Express / réseau local (AC ~0,35 € · DC ~0,35–0,55 €, moy. ~0,45 €/kWh)',
  },
  {
    id: 'freshmile',
    displayName: 'Freshmile',
    patterns: ['freshmile'],
    acPerKwh: 0.35,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. moyenne Freshmile (varie selon syndicat/site)',
  },
  {
    id: 'etotem',
    displayName: 'e-Totem',
    patterns: ['e-totem', 'etotem'],
    acPerKwh: 0.38,
    dcFastPerKwh: 0.52,
    hpcPerKwh: 0.52,
    verifiedAt: null,
    note: 'Réf. e-Totem (~0,38 € AC · ~0,52 € DC)',
  },
  {
    id: 'eborn',
    displayName: 'eborn',
    patterns: ['eborn'],
    acPerKwh: 0.39,
    dcFastPerKwh: 0.52,
    hpcPerKwh: 0.52,
    verifiedAt: null,
    note: 'Réf. réseau eborn sans abonnement (~0,39 € AC · ~0,52 € DC)',
  },
  {
    id: 'reveo',
    displayName: 'Révéo',
    patterns: ['reveo'],
    acPerKwh: 0.38,
    dcFastPerKwh: 0.52,
    hpcPerKwh: 0.52,
    verifiedAt: null,
    note: 'Réf. Révéo sans abonnement (~0,38 € AC · ~0,52 € DC)',
  },
  {
    id: 'belib',
    displayName: "Belib'",
    patterns: ['belib'],
    acPerKwh: 0.42,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: "Réf. Belib' Paris (~0,42 € AC · ~0,55 € DC)",
  },
  {
    id: 'ouest-charge',
    displayName: 'Ouest Charge',
    patterns: ['ouest charge', 'ouestcharge', 'sde35', 'sdef', 'sde22', 'morbihan energies'],
    acPerKwh: 0.40,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. Ouest Charge (AC ~0,40 € · DC rapide ~0,55 €/kWh · +1 € frais session sans badge)',
  },
  {
    id: 'bump',
    displayName: 'Bump',
    patterns: ['bump'],
    acPerKwh: 0.39,
    dcFastPerKwh: 0.54,
    hpcPerKwh: 0.54,
    verifiedAt: null,
    note: 'Réf. Bump (~0,39 € AC · ~0,54 €/kWh DC)',
  },
  {
    id: 'mobive',
    displayName: 'Mobive',
    patterns: ['mobive'],
    acPerKwh: 0.38,
    dcFastPerKwh: 0.50,
    hpcPerKwh: 0.50,
    verifiedAt: null,
    note: 'Réf. Mobive sans abonnement (~0,38 € AC · ~0,50 € DC)',
  },
  {
    id: 'metropolis',
    displayName: 'Metropolis',
    patterns: ['metropolis'],
    acPerKwh: 0.42,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. Metropolis Grand Paris (~0,42 € AC · ~0,55 € DC)',
  },
  {
    id: 'qovoltis',
    displayName: 'Qovoltis',
    patterns: ['qovoltis'],
    acPerKwh: 0.39,
    dcFastPerKwh: 0.54,
    hpcPerKwh: 0.54,
    verifiedAt: null,
    note: 'Réf. Qovoltis sans abonnement (~0,39 € AC · ~0,54 € DC)',
  },
  {
    id: 'stations-e',
    displayName: 'Stations-e',
    patterns: ['stations-e', 'station-e'],
    acPerKwh: 0.42,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. Stations-e sans abonnement (~0,42 € AC · ~0,55 € DC)',
  },
  {
    id: 'greenspot',
    displayName: 'Greenspot',
    patterns: ['greenspot'],
    acPerKwh: 0.42,
    dcFastPerKwh: 0.55,
    hpcPerKwh: 0.55,
    verifiedAt: null,
    note: 'Réf. Greenspot (~0,42 € AC · ~0,55 € DC)',
  },
];

export interface SubscriptionPlan {
  id: string;
  name: string;
  monthlyPriceEur: number;
  monthlyLabel: string;
  pricePerKwh: number;
  discountPercent?: number;
  discountEurPerKwh?: number;
  referencePublicPerKwh: number;
  patterns: string[];
  verifiedAt: string | null;
  note: string;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'electra',
    name: 'Electra+ Smart',
    monthlyPriceEur: 4.99,
    monthlyLabel: '4,99 €/mois',
    pricePerKwh: 0.34,
    discountEurPerKwh: 0.20,
    referencePublicPerKwh: 0.54,
    patterns: ['electra'],
    verifiedAt: '2026-12-15',
    note: 'Remplace Electra+ Boost · -0,20 €/kWh sur tarif appli (~0,34 € sur base 0,54 €) · abo 4,99 €/mois',
  },
  {
    id: 'tesla',
    name: 'Tesla Supercharging',
    monthlyPriceEur: 9.99,
    monthlyLabel: '9,99 €/mois',
    pricePerKwh: 0.34,
    discountPercent: 25,
    referencePublicPerKwh: 0.45,
    patterns: ['tesla'],
    verifiedAt: '2026-12-15',
    note: 'Tarif membre Tesla (~-25 % sur chaque créneau · abo 9,99 €/mois)',
  },
  {
    id: 'ionity',
    name: 'IONITY Passport Power',
    monthlyPriceEur: 11.99,
    monthlyLabel: '11,99 €/mois',
    pricePerKwh: 0.33,
    referencePublicPerKwh: 0.59,
    patterns: ['ionity'],
    verifiedAt: '2026-12-15',
    note: 'Tarif abonné IONITY Passport Power (0,33 €/kWh · abo 11,99 €/mois)',
  },
  {
    id: 'engie',
    name: 'ENGIE Vianeo Max',
    monthlyPriceEur: 9.99,
    monthlyLabel: '9,99 €/mois',
    pricePerKwh: 0.33,
    referencePublicPerKwh: 0.60,
    patterns: ['engie', 'vianeo'],
    verifiedAt: '2026-12-15',
    note: 'Tarif unique abonné ENGIE Vianeo Max (0,33 €/kWh · abo 9,99 €/mois)',
  },
  {
    id: 'mobilize',
    name: 'Mobilize Pass Intense',
    monthlyPriceEur: 5.99,
    monthlyLabel: '5,99 €/mois',
    pricePerKwh: 0.39,
    referencePublicPerKwh: 0.59,
    patterns: ['mobilize', 'ionity'],
    verifiedAt: '2026-12-15',
    note: 'Mobilize / Plug Inn Intense (0,39 €/kWh Mobilize · ~0,44–0,45 € IONITY · abo 5,99 €/mois)',
  },
  {
    id: 'fastned',
    name: 'Fastned Gold',
    monthlyPriceEur: 11.99,
    monthlyLabel: '11,99 €/mois',
    pricePerKwh: 0.43,
    discountPercent: 30,
    referencePublicPerKwh: 0.61,
    patterns: ['fastned'],
    verifiedAt: '2026-12-15',
    note: 'Tarif abonné Fastned Gold (-30 % sur le kWh · abo 11,99 €/mois)',
  },
];

export function computeEffectiveSubscriptionPrice(
  plan: SubscriptionPlan,
  publicPricePerKwh: number | null
): number {
  if (plan.discountEurPerKwh && plan.discountEurPerKwh > 0) {
    const base = publicPricePerKwh ?? plan.referencePublicPerKwh;
    return Math.max(0.01, Math.round((base - plan.discountEurPerKwh) * 100) / 100);
  }
  if (plan.discountPercent && plan.discountPercent > 0) {
    const base = publicPricePerKwh ?? plan.referencePublicPerKwh;
    return Math.round(base * (1 - plan.discountPercent / 100) * 100) / 100;
  }
  return plan.pricePerKwh;
}

function normSubText(text: string | null | undefined): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function findAvailableSubscriptionsForStation(
  brand: string | null | undefined,
  operator: string | null | undefined
): SubscriptionPlan[] {
  const hay = `${normSubText(brand)} ${normSubText(operator)}`;
  return SUBSCRIPTION_PLANS.filter((plan) =>
    plan.patterns.some((p) => hay.includes(p))
  ).sort((a, b) => a.pricePerKwh - b.pricePerKwh);
}

export function matchActiveSubscription(
  brand: string | null | undefined,
  operator: string | null | undefined,
  activeSubscriptionIds: string[]
): SubscriptionPlan | null {
  if (!activeSubscriptionIds.length) return null;
  const activeSet = new Set(activeSubscriptionIds);
  const matches = findAvailableSubscriptionsForStation(brand, operator).filter((plan) =>
    activeSet.has(plan.id)
  );
  return matches[0] || null;
}

export interface EvPreset {
  id: string;
  name: string;
  batteryKwh: number;
  maxDcKw: number;
  consumptionKwhPer100: number;
}

export const EV_PRESETS: EvPreset[] = [
  {
    id: 'megane',
    name: 'Renault Mégane E-Tech (60 kWh)',
    batteryKwh: 60,
    maxDcKw: 130,
    consumptionKwhPer100: 16.5,
  },
  {
    id: 'model3-prop',
    name: 'Tesla Model 3 / Y Prop (60 kWh)',
    batteryKwh: 60,
    maxDcKw: 170,
    consumptionKwhPer100: 15.0,
  },
  {
    id: 'modely-lr',
    name: 'Tesla Model Y Grande Autonomie (75 kWh)',
    batteryKwh: 75,
    maxDcKw: 250,
    consumptionKwhPer100: 16.5,
  },
  {
    id: 'e208',
    name: 'Peugeot e-208 / Corsa-e (50 kWh)',
    batteryKwh: 50,
    maxDcKw: 100,
    consumptionKwhPer100: 16.0,
  },
  {
    id: 'r5',
    name: 'Renault 5 E-Tech (52 kWh)',
    batteryKwh: 52,
    maxDcKw: 100,
    consumptionKwhPer100: 15.5,
  },
  {
    id: 'mg4-51',
    name: 'MG4 Standard (51 kWh)',
    batteryKwh: 51,
    maxDcKw: 88,
    consumptionKwhPer100: 16.5,
  },
  {
    id: 'mg4-64',
    name: 'MG4 Comfort / Luxury (64 kWh)',
    batteryKwh: 64,
    maxDcKw: 140,
    consumptionKwhPer100: 16.5,
  },
  {
    id: 'scenic',
    name: 'Renault Scénic E-Tech (87 kWh)',
    batteryKwh: 87,
    maxDcKw: 150,
    consumptionKwhPer100: 17.5,
  },
  {
    id: 'ioniq5',
    name: 'Hyundai Ioniq 5 / Kia EV6 (77 kWh)',
    batteryKwh: 77,
    maxDcKw: 235,
    consumptionKwhPer100: 17.5,
  },
  {
    id: 'spring',
    name: 'Dacia Spring (27 kWh)',
    batteryKwh: 27,
    maxDcKw: 30,
    consumptionKwhPer100: 13.5,
  },
];

export const DEFAULT_VEHICLE_PROFILE: VehicleProfile = {
  name: EV_PRESETS[0].name,
  batteryKwh: EV_PRESETS[0].batteryKwh,
  maxDcKw: EV_PRESETS[0].maxDcKw,
  consumptionKwhPer100: EV_PRESETS[0].consumptionKwhPer100,
  startSoc: 20,
  targetSoc: 80,
  homeTariffPerKwh: 0.20,
};
