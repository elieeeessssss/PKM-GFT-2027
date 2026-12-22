import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hand,
  Minus,
  Move,
  Plus,
  RotateCcw,
  RotateCw,
} from 'lucide-react';

export type DragMode = 'rotate' | 'pan';

interface CameraNavPadProps {
  dragMode: DragMode;
  onChangeDragMode: (mode: DragMode) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  onOrbit: (deltaAzimuthDeg: number, deltaPolarDeg: number) => void;
  onZoom: (scale: number) => void;
  onReset: () => void;
}

export function CameraNavPad({
  dragMode,
  onChangeDragMode,
  autoRotate,
  onToggleAutoRotate,
  onOrbit,
  onZoom,
  onReset,
}: CameraNavPadProps) {
  return (
    <aside
      aria-label="Navigasi kamera 3D"
      className="pointer-events-auto fixed top-20 right-4 z-20 flex w-[166px] flex-col gap-2 rounded-xl border border-sky-500/25 bg-[#050e1c]/95 p-2.5 shadow-xl shadow-black/50 sm:right-5"
    >
      {/* Mode toggle for trackpad/mouse/touch users */}
      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Mode seret layar">
        <button
          type="button"
          onClick={() => onChangeDragMode('rotate')}
          aria-pressed={dragMode === 'rotate'}
          className={`inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
            dragMode === 'rotate'
              ? 'border-sky-400/80 bg-sky-500/20 text-sky-100'
              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-600 hover:text-slate-100'
          }`}
        >
          <RotateCw className="h-3 w-3" />
          <span>Putar</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeDragMode('pan')}
          aria-pressed={dragMode === 'pan'}
          className={`inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
            dragMode === 'pan'
              ? 'border-sky-400/80 bg-sky-500/20 text-sky-100'
              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-600 hover:text-slate-100'
          }`}
        >
          <Move className="h-3 w-3" />
          <span>Geser</span>
        </button>
      </div>

      {/* Directional orbit cross + reset */}
      <div className="grid grid-cols-3 gap-1">
        <div />
        <button
          type="button"
          onClick={() => onOrbit(0, -14)}
          title="Lihat dari atas (Panah Atas)"
          aria-label="Putar ke atas"
          className="flex h-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/75 text-slate-200 transition-colors hover:border-sky-400 hover:bg-sky-500/15 hover:text-white"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <div />

        <button
          type="button"
          onClick={() => onOrbit(22, 0)}
          title="Putar ke kiri (Panah Kiri)"
          aria-label="Putar ke kiri"
          className="flex h-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/75 text-slate-200 transition-colors hover:border-sky-400 hover:bg-sky-500/15 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onReset}
          title="Reset sudut pandang (R)"
          aria-label="Reset sudut pandang"
          className="flex h-7 items-center justify-center rounded-md border border-sky-500/45 bg-sky-500/12 text-sky-200 transition-colors hover:border-sky-400 hover:bg-sky-500/25 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onOrbit(-22, 0)}
          title="Putar ke kanan (Panah Kanan)"
          aria-label="Putar ke kanan"
          className="flex h-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/75 text-slate-200 transition-colors hover:border-sky-400 hover:bg-sky-500/15 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        <div />
        <button
          type="button"
          onClick={() => onOrbit(0, 14)}
          title="Lihat lebih mendatar (Panah Bawah)"
          aria-label="Putar ke bawah"
          className="flex h-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/75 text-slate-200 transition-colors hover:border-sky-400 hover:bg-sky-500/15 hover:text-white"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
        <div />
      </div>

      {/* Zoom + Auto-rotate row */}
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => onZoom(0.78)}
          title="Perbesar"
          aria-label="Perbesar"
          className="flex h-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/75 text-slate-200 transition-colors hover:border-sky-400 hover:bg-sky-500/15 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoom(1.28)}
          title="Perkecil"
          aria-label="Perkecil"
          className="flex h-7 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/75 text-slate-200 transition-colors hover:border-sky-400 hover:bg-sky-500/15 hover:text-white"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleAutoRotate}
          aria-pressed={autoRotate}
          title="Putar otomatis 360°"
          aria-label="Putar otomatis 360 derajat"
          className={`flex h-7 items-center justify-center rounded-md border text-[10px] font-semibold transition-colors ${
            autoRotate
              ? 'border-teal-400/80 bg-teal-500/20 text-teal-200'
              : 'border-slate-700/80 bg-slate-900/75 text-slate-400 hover:border-sky-400 hover:text-white'
          }`}
        >
          360°
        </button>
      </div>

      {/* Clear Indonesian gesture tip */}
      <div className="border-t border-slate-800/90 pt-1.5 text-[9.5px] leading-snug text-slate-400">
        <div className="flex items-start gap-1">
          <Hand className="mt-0.5 h-3 w-3 shrink-0 text-sky-400/80" aria-hidden="true" />
          <span>
            Seret 1 jari/klik kiri untuk{' '}
            <strong className="font-medium text-slate-200">
              {dragMode === 'rotate' ? 'memutar' : 'menggeser'}
            </strong>
            . Klik kanan untuk geser. Tombol panah / <strong className="font-medium text-slate-200">R</strong> reset.
          </span>
        </div>
      </div>
    </aside>
  );
}
