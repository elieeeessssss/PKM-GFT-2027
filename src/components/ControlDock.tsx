import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  Globe,
  Layers,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  SCENARIO_PRESETS,
  type CameraPresetId,
  type LayerState,
  type ScenarioId,
  type ViewMode,
} from '../data/archShieldData';
import type { MapOverlayState } from '../data/indonesiaNodes';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  viewMode: ViewMode;
  onSelectPreset: (id: CameraPresetId) => void;
  activePreset: CameraPresetId;
  // Map overlay controls
  mapOverlays: MapOverlayState;
  onToggleMapOverlay: (key: keyof MapOverlayState) => void;
  // Dual-node controls
  layers: LayerState;
  onToggleLayer: (key: keyof LayerState) => void;
  explodeAmount: number;
  onChangeExplode: (value: number) => void;
  cableCut: boolean;
  onToggleCableCut: () => void;
  scenario: ScenarioId;
}

const MAP_OVERLAY_ITEMS: Array<{ key: keyof MapOverlayState; label: string }> = [
  { key: 'alki', label: 'Jalur ALKI I–III' },
  { key: 'faults', label: 'Zona Sesar/Megathrust' },
  { key: 'population', label: 'Kepadatan Penduduk' },
  { key: 'cables', label: 'Kabel Laut & Reroute AI' },
  { key: 'showCandidates', label: 'Pin Kandidat' },
];

const NODE_LAYER_ITEMS: Array<{ key: keyof LayerState; label: string }> = [
  { key: 'bathymetry', label: 'Batimetri & Thermocline' },
  { key: 'volumetrics', label: 'Volumetrik & Caustics' },
  { key: 'helipad', label: 'Floating Helipad' },
  { key: 'labels', label: 'Label 1 HUB + 4 Unit' },
  { key: 'comms', label: 'Kabel & AI Routing' },
  { key: 'uwoc', label: 'UWOC 450–520 nm' },
  { key: 'acoustic', label: 'Akustik' },
  { key: 'miVlf', label: 'MI/VLF-ELF' },
  { key: 'leoBuoy', label: 'Buoy LEO' },
];

export function ControlDock({
  collapsed,
  onToggleCollapse,
  viewMode,
  onSelectPreset,
  activePreset,
  mapOverlays,
  onToggleMapOverlay,
  layers,
  onToggleLayer,
  explodeAmount,
  onChangeExplode,
  cableCut,
  onToggleCableCut,
  scenario,
}: ControlDockProps) {
  const scenarioMeta = SCENARIO_PRESETS.find((s) => s.id === scenario)!;
  const explodePct = Math.round(explodeAmount * 100);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3.5 z-20 flex flex-col items-center px-3">
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-[#050e1c]/95 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-400 hover:text-white"
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Tampilkan Kontrol (H)' : 'Sembunyikan Kontrol (H)'}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full max-w-[1080px] rounded-xl border border-sky-500/25 bg-[#050e1c]/95 p-3 shadow-2xl shadow-black/65">
          {/* Row 1: Camera Presets + Cable Cut Simulator */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 pb-2.5">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Preset kamera">
              <Eye className="mr-0.5 hidden h-3.5 w-3.5 text-slate-500 sm:block" aria-hidden="true" />
              {CAMERA_PRESETS.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset.id)}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-sky-400/80 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-900/55 text-slate-400 hover:border-slate-600 hover:text-slate-100'
                    }`}
                  >
                    {preset.id === 'map' && <Globe className="h-3 w-3" />}
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleCableCut}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                cableCut
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-red-500/60 bg-red-500/10 text-red-200 hover:bg-red-500/20'
              }`}
            >
              {cableCut ? <Activity className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
              <span>{cableCut ? 'Pulihkan Kabel Utama' : 'Sabotase / Kabel Putus'}</span>
            </button>
          </div>

          {/* Row 2: Contextual controls (Map Overlays OR Deep Vault Cutaway + Layer Toggles) */}
          {viewMode === 'map' ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Overlay peta">
                <Layers className="mr-0.5 hidden h-3.5 w-3.5 text-slate-500 sm:block" aria-hidden="true" />
                {MAP_OVERLAY_ITEMS.map(({ key, label }) => {
                  const enabled = mapOverlays[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onToggleMapOverlay(key)}
                      aria-pressed={enabled}
                      className={`whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        enabled
                          ? 'border-teal-400/55 bg-teal-500/12 text-teal-100'
                          : 'border-slate-800 bg-transparent text-slate-500 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[10px] text-slate-400">
                Klik pin simpul di peta untuk masuk ke adegan 3D batimetri &amp; Deep Vault
              </span>
            </div>
          ) : (
            <>
              <div className="mt-2.5 flex flex-wrap items-center gap-3 border-b border-slate-800/80 pb-2">
                <label className="flex min-w-[240px] flex-1 items-center gap-2.5 text-[11px] text-slate-300">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
                  <span className="whitespace-nowrap font-medium">Cutaway / X-Ray Deep Vault</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={explodePct}
                    onChange={(e) => onChangeExplode(Number(e.target.value) / 100)}
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
                  />
                  <span className="w-10 text-right font-mono tabular-nums text-sky-300">
                    {explodePct}%
                  </span>
                </label>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Lapisan & komunikasi">
                <Layers className="mr-0.5 hidden h-3.5 w-3.5 text-slate-500 sm:block" aria-hidden="true" />
                {NODE_LAYER_ITEMS.map(({ key, label }) => {
                  const enabled = layers[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onToggleLayer(key)}
                      aria-pressed={enabled}
                      className={`whitespace-nowrap rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors ${
                        enabled
                          ? 'border-sky-500/45 bg-sky-500/12 text-slate-100'
                          : 'border-slate-800 bg-transparent text-slate-500 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Compact scenario status strip */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400">
            <span className="truncate">
              Skenario aktif: <strong className="font-medium text-slate-200">{scenarioMeta.label}</strong> — {scenarioMeta.summary}
            </span>
            {cableCut && (
              <span className="font-mono text-[10px] text-emerald-300">
                AI Self-Healing Reroute Aktif
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
