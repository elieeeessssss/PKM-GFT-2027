import { forwardRef, useImperativeHandle, useRef } from 'react';
import { INDONESIA_NODES } from '../data/indonesiaNodes';
import type { ProjectedMapPin } from '../scene/ArchShieldScene';

export interface MapPinsOverlayHandle {
  updatePositions: (pins: ProjectedMapPin[]) => void;
}

interface MapPinsOverlayProps {
  visible: boolean;
  activeNodeId: string;
  showCandidates: boolean;
  onSelectNode: (nodeId: string) => void;
}

export const MapPinsOverlay = forwardRef<MapPinsOverlayHandle, MapPinsOverlayProps>(
  function MapPinsOverlay({ visible, activeNodeId, showCandidates, onSelectNode }, ref) {
    const elRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});

    useImperativeHandle(ref, () => ({
      updatePositions(pins: ProjectedMapPin[]) {
        for (let i = 0; i < pins.length; i++) {
          const p = pins[i];
          const el = elRefs.current[p.nodeId];
          if (!el) continue;
          if (!p.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -100%)`;
          }
        }
      },
    }));

    if (!visible) return null;

    return (
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-label="Pin simpul Indonesia">
        {INDONESIA_NODES.map((node) => {
          if (node.category === 'candidate' && !showCandidates) return null;
          const isActive = node.id === activeNodeId;
          const borderClass =
            node.category === 'primary'
              ? 'border-teal-400/90 bg-[#051a24]/95 text-teal-100'
              : node.category === 'java-cluster'
                ? 'border-sky-400/75 bg-[#061426]/95 text-sky-100'
                : 'border-slate-500/70 bg-[#081322]/92 text-slate-300';

          return (
            <button
              key={node.id}
              ref={(n) => {
                elRefs.current[node.id] = n;
              }}
              type="button"
              onClick={() => onSelectNode(node.id)}
              style={{ opacity: 0, pointerEvents: 'none' }}
              className={`absolute top-0 left-0 whitespace-nowrap rounded border px-2 py-0.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${borderClass} ${
                isActive ? 'ring-1 ring-sky-300/70' : 'hover:border-sky-300'
              }`}
            >
              <div className="text-[11px] font-semibold leading-tight">{node.name}</div>
              <div className="text-[9px] leading-tight opacity-80">{node.regionLabel}</div>
            </button>
          );
        })}
      </div>
    );
  },
);
