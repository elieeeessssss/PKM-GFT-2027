import type { ScenarioId } from './archShieldData';

export interface SimInputs {
  occupancyN: number;        // 10..1000 orang
  lockdownDaysY: number;     // 7..365 hari
  depthM: number;            // 100..6000 m
  designCapacity: number;    // node baseline capacity (before expansion warning)
  scenario: ScenarioId;
}

export interface SimOutputs {
  // Space & Modules
  areaM2: number;
  areaPerPerson: number;
  expansionModules: number;
  densityStatus: 'Optimal' | 'Padat' | 'Kelebihan Kapasitas';
  // Water & SWRO
  waterLPerDay: number;
  swroPowerKw: number;
  brineLPerDay: number;
  // Energy
  energyKw: number;
  energyModeNote: string;
  lockdownBatteryMwh: number;
  autonomyMarginPct: number; // % reserve remaining after Y days
  // Food & Microalgae
  algaeMinL: number;
  algaeMaxL: number;
  freezeDriedKg: number;
  // Waste (NO medical B3 waste)
  greywaterLPerDay: number;
  blackwaterLPerDay: number;
  co2KgPerDay: number;
  // Hydrostatic & EM Physics
  pressureMpa: number;
  pressureBar: number;
  hullThicknessMm: number;
  hullFeasibility: 'Tervalidasi Konseptual' | 'Perlu Baja/Ti Khusus' | 'Belum Tervalidasi (>4.000 m)';
  emSkinDepthM: number;
  // Over-capacity / bottlenecks
  isOverCapacity: boolean;
  bottlenecks: string[];
}

export const SEAWATER_DENSITY = 1025; // kg/m³
export const GRAVITY = 9.81; // m/s²

/**
 * Computes transparent, formula-backed conceptual estimates for ARCH-SHIELD.
 * Every output is clearly marked as simulation data pending parameter lock.
 */
export function computeSimulation(input: SimInputs): SimOutputs {
  const N = Math.max(10, Math.round(input.occupancyN));
  const Y = Math.max(1, Math.round(input.lockdownDaysY));
  const h = Math.max(50, input.depthM);

  // Space & modular expansion (baseline ~10.5 m² net floor per person in living/support)
  const areaPerPerson = N <= input.designCapacity ? 11.2 : Math.max(4.5, (input.designCapacity * 11.2) / N);
  const areaM2 = Math.round(N * 11.2);
  const expansionModules = Math.max(0, Math.ceil((N - input.designCapacity) / 80));
  const densityRatio = N / Math.max(1, input.designCapacity);
  const densityStatus =
    densityRatio <= 0.85 ? 'Optimal' : densityRatio <= 1.05 ? 'Padat' : 'Kelebihan Kapasitas';

  // Water & SWRO (45 L/person/day domestic + lab/hydroponic makeup)
  const waterLPerDay = N * 45;
  const swroPowerKw = Math.round((waterLPerDay / 1000) * 3.8 * 10) / 10; // ~3.8 kWh/m³ SWRO
  const brineLPerDay = Math.round(waterLPerDay * 1.35); // ~42-45% recovery ratio

  // Energy (baseline hotel/life-support load ~2.6 kW/person + shared vault overhead ~110 kW)
  const isLockdown = input.scenario === 'lockdown' || input.scenario === 'sabotage';
  const loadFactor = isLockdown ? 0.78 : input.scenario === 'tsunami' ? 1.08 : 1.0;
  const energyKw = Math.round((110 + N * 2.6 + swroPowerKw) * loadFactor);
  const energyModeNote = isLockdown
    ? 'Baterai / Fuel Cell terisolasi (mode hemat)'
    : 'OTEC / Trunk kabel pantai aktif (dual-use)';

  // Autonomy reserve burn-down (reference bank scales conceptually with baseline capacity * 65 days)
  const energyNeedMwh = (energyKw * 24 * Y) / 1000;
  const referenceReserveMwh = Math.max(120, input.designCapacity * 2.4 * 0.75 * 1.85);
  const lockdownBatteryMwh = Math.round(energyNeedMwh);
  const autonomyMarginPct = Math.max(0, Math.min(100, Math.round(((referenceReserveMwh - energyNeedMwh * 0.14) / referenceReserveMwh) * 100)));

  // Food & Microalgae (reference ±80–442 L culture per person)
  const algaeMinL = N * 80;
  const algaeMaxL = N * 442;
  const freezeDriedKg = Math.round(N * Y * 0.45); // supplementary sprouting + freeze-dried

  // Closed-loop waste streams (zero medical B3 waste)
  const greywaterLPerDay = Math.round(N * 33);
  const blackwaterLPerDay = Math.round(N * 7);
  const co2KgPerDay = Math.round(N * 1.02 * 10) / 10;

  // Hydrostatic pressure P = rho * g * h
  const pressurePa = SEAWATER_DENSITY * GRAVITY * h;
  const pressureMpa = Math.round((pressurePa / 1e6) * 100) / 100;
  const pressureBar = Math.round((pressurePa / 1e5) * 10) / 10;

  // Illustrative pressure-hull thickness estimate (scaled from depth, not certified engineering)
  const hullThicknessMm = Math.round(18 + h * 0.032);
  const hullFeasibility =
    h > 4000
      ? 'Belum Tervalidasi (>4.000 m)'
      : h > 2000
        ? 'Perlu Baja/Ti Khusus'
        : 'Tervalidasi Konseptual';

  // EM skin depth reference in seawater (sigma ≈ 4 S/m, f = 1 MHz => ~0.25-0.27 m)
  const emSkinDepthM = 0.27;

  const isOverCapacity = N > input.designCapacity;
  const bottlenecks: string[] = [];
  if (N > input.designCapacity) {
    bottlenecks.push(`Hunian Unit 2 melampaui desain (${N}/${input.designCapacity} orang)`);
    bottlenecks.push(`Antrean Airlock & docking pod meningkat ~${Math.round(densityRatio * 100)}%`);
  }
  if (N > input.designCapacity * 1.25) {
    bottlenecks.push('Margin O₂/CO₂ scrubber & ketersediaan fotobioreaktor menipis');
  }
  if (Y > 180) {
    bottlenecks.push(`Durasi lockdown ${Y} hari menekan cadangan baterai/fuel cell`);
  }
  if (h > 4000) {
    bottlenecks.push('Kedalaman >4.000 m memerlukan validasi metalurgi & segel khusus');
  }

  return {
    areaM2,
    areaPerPerson: Math.round(areaPerPerson * 10) / 10,
    expansionModules,
    densityStatus,
    waterLPerDay,
    swroPowerKw,
    brineLPerDay,
    energyKw,
    energyModeNote,
    lockdownBatteryMwh,
    autonomyMarginPct,
    algaeMinL,
    algaeMaxL,
    freezeDriedKg,
    greywaterLPerDay,
    blackwaterLPerDay,
    co2KgPerDay,
    pressureMpa,
    pressureBar,
    hullThicknessMm,
    hullFeasibility,
    emSkinDepthM,
    isOverCapacity,
    bottlenecks,
  };
}
