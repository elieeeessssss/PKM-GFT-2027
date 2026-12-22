import { RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_MASTER_PARAMS,
  DEFAULT_PARAMETER_TEXT,
  MODULE_SPECS,
  type MasterParameters,
  type ModuleId,
} from '../data/archShieldData';

interface ModuleInspectorProps {
  moduleId: ModuleId | null;
  params: MasterParameters;
  onChangeParams: (next: MasterParameters) => void;
  onClose: () => void;
  onFocus: (id: ModuleId) => void;
}

export function ModuleInspector({
  moduleId,
  params,
  onChangeParams,
  onClose,
  onFocus,
}: ModuleInspectorProps) {
  if (!moduleId) return null;

  const spec = MODULE_SPECS[moduleId];
  const isDefault =
    params.capacity === DEFAULT_MASTER_PARAMS.capacity &&
    params.optimumDepth === DEFAULT_MASTER_PARAMS.optimumDepth &&
    params.isolationDuration === DEFAULT_MASTER_PARAMS.isolationDuration;

  return (
    <aside
      aria-label={`Detail ${spec.shortLabel}`}
      className="pointer-events-auto arch-scroll fixed top-16 right-4 bottom-24 z-30 flex w-[min(360px,calc(100vw-2rem))] flex-col overflow-y-auto rounded-xl border border-slate-700/80 bg-[#081322]/96 p-4 shadow-2xl shadow-black/55"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className="font-mono text-sky-400">{spec.code}</span>
            <span aria-hidden="true">·</span>
            <span>{spec.zone}</span>
          </div>
          <h2 className="mt-1 text-base font-semibold leading-snug text-slate-100">
            {spec.title}
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">{spec.hullType}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel detail"
          className="shrink-0 rounded-md border border-slate-700/70 p-1.5 text-slate-400 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Role */}
      <div className="mt-3.5">
        <p className="text-xs leading-relaxed text-slate-300">{spec.role}</p>
        <ul className="mt-2.5 space-y-1.5 text-[11px] leading-snug text-slate-400">
          {spec.highlights.map((item, idx) => (
            <li key={idx} className="flex gap-2">
              <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-sky-400/80" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 border-t border-slate-800/80 pt-2.5">
          <h3 className="text-[11px] font-semibold text-sky-300/90">
            Subsistem Interior (Irisan Cangkang)
          </h3>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-snug text-slate-400">
            {spec.internalSubsystems.map((sub, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-emerald-400/80" aria-hidden="true" />
                <span>{sub}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onFocus(moduleId)}
        className="mt-3 w-full rounded-md border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-[11px] font-medium text-sky-300 transition-colors hover:border-sky-500/60 hover:bg-sky-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        Fokuskan Kamera ke Modul
      </button>

      {/* Closed-loop I/O summary */}
      <div className="mt-4 border-t border-slate-800 pt-3.5">
        <h3 className="text-xs font-semibold text-slate-200">
          Ringkasan I/O Lingkar Tertutup
        </h3>
        <dl className="mt-2 divide-y divide-slate-800/80 text-[11px]">
          <div className="grid grid-cols-[72px_1fr] gap-2 py-2">
            <dt className="font-medium text-slate-400">Energi</dt>
            <dd className="text-slate-200">{spec.closedLoop.energi}</dd>
          </div>
          <div className="grid grid-cols-[72px_1fr] gap-2 py-2">
            <dt className="font-medium text-slate-400">Air</dt>
            <dd className="text-slate-200">{spec.closedLoop.air}</dd>
          </div>
          <div className="grid grid-cols-[72px_1fr] gap-2 py-2">
            <dt className="font-medium text-slate-400">Pangan</dt>
            <dd className="text-slate-200">{spec.closedLoop.pangan}</dd>
          </div>
          <div className="grid grid-cols-[72px_1fr] gap-2 py-2">
            <dt className="font-medium text-slate-400">Limbah</dt>
            <dd className="text-slate-200">{spec.closedLoop.limbah}</dd>
          </div>
        </dl>
      </div>

      {/* Editable Master Parameters */}
      <div className="mt-4 border-t border-slate-800 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-200">
            Parameter Utama (Dapat Diedit)
          </h3>
          {!isDefault && (
            <button
              type="button"
              onClick={() => onChangeParams({ ...DEFAULT_MASTER_PARAMS })}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 transition-colors hover:text-sky-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
        <p className="mt-1 text-[10px] leading-snug text-slate-500">
          Nilai bersama tersimpan lokal di peramban hingga dikunci pasca-konsultasi.
        </p>

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[11px] font-medium text-slate-300">
              Kapasitas (N orang)
            </span>
            <input
              type="text"
              value={params.capacity}
              placeholder={DEFAULT_PARAMETER_TEXT}
              onChange={(e) => onChangeParams({ ...params, capacity: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-700/80 bg-[#0d1c30] px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-slate-300">
              Kedalaman Optimum (X m)
            </span>
            <input
              type="text"
              value={params.optimumDepth}
              placeholder={DEFAULT_PARAMETER_TEXT}
              onChange={(e) => onChangeParams({ ...params, optimumDepth: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-700/80 bg-[#0d1c30] px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-slate-300">
              Durasi Isolasi (Y hari/bulan)
            </span>
            <input
              type="text"
              value={params.isolationDuration}
              placeholder={DEFAULT_PARAMETER_TEXT}
              onChange={(e) => onChangeParams({ ...params, isolationDuration: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-700/80 bg-[#0d1c30] px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </label>
        </div>
      </div>
    </aside>
  );
}
