import { AlertTriangle, SlidersHorizontal, X } from 'lucide-react';
import {
  SCENARIO_PRESETS,
  type ScenarioId,
} from '../data/archShieldData';
import type { IndonesiaNode } from '../data/indonesiaNodes';
import { computeSimulation } from '../data/simulator';

interface SimulatorPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  activeNode: IndonesiaNode;
  scenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  occupancyN: number;
  onChangeN: (n: number) => void;
  lockdownDaysY: number;
  onChangeY: (y: number) => void;
  depthM: number;
  onChangeDepth: (h: number) => void;
  onGoToMap: () => void;
}

export function SimulatorPanel({
  open,
  onToggleOpen,
  activeNode,
  scenario,
  onSelectScenario,
  occupancyN,
  onChangeN,
  lockdownDaysY,
  onChangeY,
  depthM,
  onChangeDepth,
  onGoToMap,
}: SimulatorPanelProps) {
  const sim = computeSimulation({
    occupancyN,
    lockdownDaysY,
    depthM,
    designCapacity: activeNode.designCapacity,
    scenario,
  });

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        className="pointer-events-auto fixed top-20 left-4 z-20 inline-flex items-center gap-2 rounded-lg border border-sky-500/35 bg-[#050e1c]/95 px-3 py-2 text-xs font-medium text-sky-200 shadow-lg transition-colors hover:border-sky-400 hover:bg-[#0a1d35] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:left-5"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
        <span>Simulator N·X·Y</span>
        {sim.isOverCapacity && (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-label="Kelebihan kapasitas" />
        )}
      </button>
    );
  }

  return (
    <aside
      aria-label="Simulator Skenario & Kapasitas"
      className="pointer-events-auto arch-scroll fixed top-16 bottom-28 left-4 z-30 flex w-[min(365px,calc(100vw-2rem))] flex-col overflow-y-auto rounded-xl border border-sky-500/30 bg-[#050e1c]/96 p-4 shadow-2xl shadow-black/65 sm:left-5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="text-[10px] font-medium text-sky-400">
            Belum Dikunci (Mode Simulasi) · {activeNode.name}
          </div>
          <h2 className="mt-0.5 text-sm font-semibold text-white">
            Simulator Skenario &amp; Kapasitas
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Tutup simulator"
          className="rounded-md border border-slate-700/70 p-1 text-slate-400 transition-colors hover:border-slate-500 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 6 Stress-Test Scenario Presets */}
      <div className="mt-3">
        <div className="text-[11px] font-semibold text-slate-200">Uji Stres Skenario</div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {SCENARIO_PRESETS.map((p) => {
            const active = scenario === p.id;
            const alertTone = p.id === 'overcapacity' || p.id === 'sabotage';
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectScenario(p.id)}
                title={p.summary}
                className={`rounded-md border px-2 py-1.5 text-left text-[10px] font-medium leading-tight transition-colors ${
                  active
                    ? alertTone
                      ? 'border-amber-400/80 bg-amber-500/15 text-amber-100'
                      : 'border-sky-400/80 bg-sky-500/15 text-sky-100'
                    : 'border-slate-800 bg-slate-900/55 text-slate-400 hover:border-slate-600 hover:text-slate-100'
                }`}
              >
                {p.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders: N, Y, X */}
      <div className="mt-4 space-y-3 border-t border-slate-800 pt-3">
        <label className="block">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">Evakuasi &amp; Okupansi (N)</span>
            <span className="font-mono tabular-nums text-sky-300">{occupancyN} orang</span>
          </div>
          <input
            type="range"
            min={10}
            max={1000}
            step={10}
            value={occupancyN}
            onChange={(e) => onChangeN(Number(e.target.value))}
            className="mt-1 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
          />
          <div className="mt-0.5 flex justify-between text-[9px] text-slate-500">
            <span>10 org</span>
            <span>Desain simpul: {activeNode.designCapacity} org</span>
            <span>1.000 org</span>
          </div>
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">Durasi Lockdown (Y)</span>
            <span className="font-mono tabular-nums text-sky-300">
              {lockdownDaysY} hari ({(lockdownDaysY / 30).toFixed(1)} bln)
            </span>
          </div>
          <input
            type="range"
            min={7}
            max={365}
            step={1}
            value={lockdownDaysY}
            onChange={(e) => onChangeY(Number(e.target.value))}
            className="mt-1 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">Target Kedalaman (X)</span>
            <span className="font-mono tabular-nums text-sky-300">{depthM.toLocaleString('id-ID')} m</span>
          </div>
          <input
            type="range"
            min={100}
            max={6000}
            step={50}
            value={depthM}
            onChange={(e) => onChangeDepth(Number(e.target.value))}
            className="mt-1 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
          />
        </label>
      </div>

      {/* Over-Capacity Bottleneck Alert */}
      {sim.bottlenecks.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Peringatan Bottleneck &amp; Validasi</span>
          </div>
          <ul className="mt-1 space-y-0.5 text-[10px] leading-snug text-amber-100/90">
            {sim.bottlenecks.map((b, i) => (
              <li key={i}>• {b}</li>
            ))}
          </ul>
          {sim.isOverCapacity && (
            <button
              type="button"
              onClick={onGoToMap}
              className="mt-2 w-full rounded border border-amber-400/70 bg-amber-500/20 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/30"
            >
              Re-alokasi Antar-Simpul di Peta Indonesia
            </button>
          )}
        </div>
      )}

      {/* Autonomy burn-down bar */}
      <div className="mt-3 border-t border-slate-800 pt-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-300">Margin Cadangan Otonomi ({lockdownDaysY}h)</span>
          <span className="font-mono tabular-nums text-sky-300">{sim.autonomyMarginPct}%</span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-200 ${
              sim.autonomyMarginPct > 45
                ? 'bg-emerald-400'
                : sim.autonomyMarginPct > 20
                  ? 'bg-amber-400'
                  : 'bg-red-500'
            }`}
            style={{ width: `${sim.autonomyMarginPct}%` }}
          />
        </div>
      </div>

      {/* Live Formula-Backed Output Rows */}
      <dl className="mt-3 divide-y divide-slate-800/80 border-t border-slate-800 text-[11px]">
        <div
          className="py-2"
          title="Asumsi dasar ±11,2 m² ruang bersih/orang; modul ekspansi dihitung per +80 orang di atas kapasitas simpul."
        >
          <dt className="flex justify-between text-slate-400">
            <span>Ruang Bersih &amp; Modul</span>
            <span className={sim.isOverCapacity ? 'text-amber-300' : 'text-emerald-300'}>
              {sim.densityStatus}
            </span>
          </dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
            {sim.areaM2.toLocaleString('id-ID')} m² · {sim.areaPerPerson} m²/org
            {sim.expansionModules > 0 ? ` · +${sim.expansionModules} modul` : ''}
          </dd>
        </div>

        <div
          className="py-2"
          title="Asumsi kebutuhan air bersih 45 L/orang/hari; SWRO ≈ 3,8 kWh/m³ dengan rasio pemulihan ~42–45%."
        >
          <dt className="text-slate-400">Air Bersih &amp; SWRO</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
            {sim.waterLPerDay.toLocaleString('id-ID')} L/hari · {sim.swroPowerKw} kW
          </dd>
          <dd className="text-[10px] text-slate-500">
            Beban dispersi brine: {sim.brineLPerDay.toLocaleString('id-ID')} L/hari · kontrol biofouling aktif
          </dd>
        </div>

        <div
          className="py-2"
          title="Estimasi beban hidup ±2,6 kW/org + overhead vault 110 kW + SWRO; mode lockdown menurunkan beban ke ~78%."
        >
          <dt className="text-slate-400">Energi &amp; Cadangan</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
            {sim.energyKw >= 1000
              ? `${(sim.energyKw / 1000).toFixed(2)} MW`
              : `${sim.energyKw} kW`}{' '}
            · {sim.lockdownBatteryMwh.toLocaleString('id-ID')} MWh ({lockdownDaysY}h)
          </dd>
          <dd className="text-[10px] text-slate-500">{sim.energyModeNote}</dd>
        </div>

        <div
          className="py-2"
          title="Referensi literatur kultur mikroalga ±80–442 L/orang ditambah stok kecambah & freeze-dried 0,45 kg/org/hari."
        >
          <dt className="text-slate-400">Pangan &amp; Mikroalga</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
            {(sim.algaeMinL / 1000).toFixed(1)}–{(sim.algaeMaxL / 1000).toFixed(1)} m³ kultur
          </dd>
          <dd className="text-[10px] text-slate-500">
            Stok freeze-dried/kecambah: {sim.freezeDriedKg.toLocaleString('id-ID')} kg
          </dd>
        </div>

        <div
          className="py-2"
          title="Aliran terpisah greywater/blackwater, nitrifikasi N–P, biogas, penangkapan CO₂. Tanpa limbah B3 medis."
        >
          <dt className="text-slate-400">Limbah Tertutup (Non-B3 Medis)</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
            GW {sim.greywaterLPerDay.toLocaleString('id-ID')} · BW {sim.blackwaterLPerDay.toLocaleString('id-ID')} L/h · CO₂ {sim.co2KgPerDay} kg/h
          </dd>
        </div>

        <div
          className="py-2"
          title="Rumus hidrostatis: P = ρ × g × h (ρ = 1.025 kg/m³, g = 9,81 m/s²). Kedalaman kulit EM air laut δ ≈ 0,27 m pada 1 MHz."
        >
          <dt className="flex justify-between text-slate-400">
            <span>Tekanan Hidrostatis &amp; EM</span>
            <span className={depthM > 4000 ? 'text-amber-300' : 'text-sky-300'}>
              {sim.hullFeasibility}
            </span>
          </dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-100">
            {sim.pressureMpa} MPa ({sim.pressureBar} bar) · Tebal ~{sim.hullThicknessMm} mm
          </dd>
          <dd className="text-[10px] text-slate-500">
            Skin depth EM (1 MHz air laut): ~{sim.emSkinDepthM} m (peredaman sinyal tinggi)
          </dd>
        </div>
      </dl>
    </aside>
  );
}
