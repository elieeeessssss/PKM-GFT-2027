import { forwardRef, useImperativeHandle, useRef } from 'react';
import { MODULE_SPECS, type ModuleId } from '../data/archShieldData';
import type { ProjectedLabel } from '../scene/ArchShieldScene';

export interface LabelOverlayHandle {
  updatePositions: (labels: ProjectedLabel[]) => void;
}

interface LabelOverlayProps {
  visible: boolean;
  selectedModule: ModuleId | null;
  onSelect: (id: ModuleId) => void;
}

const ORDERED_IDS: ModuleId[] = [
  'shallow-hub',
  'helipad',
  'leo-buoy',
  'hub',
  'unit-1',
  'unit-2',
  'unit-3',
  'unit-4',
];

export const LabelOverlay = forwardRef<LabelOverlayHandle, LabelOverlayProps>(
  function LabelOverlay({ visible, selectedModule, onSelect }, ref) {
    const elRefs = useRef<Partial<Record<ModuleId, HTMLButtonElement | null>>>({});

    useImperativeHandle(ref, () => ({
      updatePositions(labels: ProjectedLabel[]) {
        for (let i = 0; i < labels.length; i++) {
          const l = labels[i];
          const el = elRefs.current[l.id];
          if (!el) continue;
          if (!l.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${l.x}px, ${l.y}px, 0) translate(-50%, -100%)`;
          }
        }
      },
    }));

    if (!visible) return null;

    return (
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-label="Label modul 3D">
        {ORDERED_IDS.map((id) => {
          const spec = MODULE_SPECS[id];
          const isSelected = selectedModule === id;
          return (
            <button
              key={id}
              ref={(node) => {
                elRefs.current[id] = node;
              }}
              type="button"
              onClick={() => onSelect(id)}
              style={{ opacity: 0, pointerEvents: 'none' }}
              className={`absolute top-0 left-0 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isSelected
                  ? 'border-sky-400 bg-[#0d2238] text-sky-200'
                  : 'border-slate-500/40 bg-[#081322]/90 text-slate-200 hover:border-sky-400/70 hover:text-white'
              }`}
            >
              <span className="mr-1.5 font-mono text-[10px] text-sky-400">{spec.code}</span>
              <span>{spec.shortLabel}</span>
            </button>
          );
        })}
      </div>
    );
  },
);
