import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Globe } from 'lucide-react';
import {
  DEFAULT_MASTER_PARAMS,
  DISCLAIMER_TEXT,
  SCENARIO_PRESETS,
  type CameraPresetId,
  type LayerState,
  type MasterParameters,
  type ModuleId,
  type ScenarioId,
  type SystemMode,
  type ViewMode,
} from './data/archShieldData';
import { INDONESIA_NODES, type MapOverlayState } from './data/indonesiaNodes';
import {
  ArchShieldScene,
  type ProjectedLabel,
  type ProjectedMapPin,
} from './scene/ArchShieldScene';
import { CameraNavPad, type DragMode } from './components/CameraNavPad';
import { ControlDock } from './components/ControlDock';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LabelOverlay, type LabelOverlayHandle } from './components/LabelOverlay';
import { MapPinsOverlay, type MapPinsOverlayHandle } from './components/MapPinsOverlay';
import { ModuleInspector } from './components/ModuleInspector';
import { SimulatorPanel } from './components/SimulatorPanel';

const PARAMS_STORAGE_KEY = 'arch-shield-master-params-v2';

function loadSavedParams(): MasterParameters {
  try {
    const raw = window.localStorage.getItem(PARAMS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MASTER_PARAMS };
    const parsed = JSON.parse(raw) as Partial<MasterParameters>;
    return {
      capacity: parsed.capacity || DEFAULT_MASTER_PARAMS.capacity,
      optimumDepth: parsed.optimumDepth || DEFAULT_MASTER_PARAMS.optimumDepth,
      isolationDuration: parsed.isolationDuration || DEFAULT_MASTER_PARAMS.isolationDuration,
    };
  } catch {
    return { ...DEFAULT_MASTER_PARAMS };
  }
}

function ArchShieldWorkspace() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArchShieldScene | null>(null);
  const labelsRef = useRef<LabelOverlayHandle | null>(null);
  const mapPinsRef = useRef<MapPinsOverlayHandle | null>(null);

  // Start on interactive Indonesia Archipelago Map so user sees node distribution first
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [activeNodeId, setActiveNodeId] = useState<string>('selat-makassar');
  const [mapOverlays, setMapOverlays] = useState<MapOverlayState>({
    alki: true,
    faults: true,
    population: true,
    cables: true,
    showCandidates: true,
  });

  const activeNode = INDONESIA_NODES.find((n) => n.id === activeNodeId) || INDONESIA_NODES[0];

  const [scenario, setScenario] = useState<ScenarioId>('damai');
  const [mode, setMode] = useState<SystemMode>('damai');
  const [occupancyN, setOccupancyN] = useState<number>(180);
  const [lockdownDaysY, setLockdownDaysY] = useState<number>(60);
  const [depthM, setDepthM] = useState<number>(activeNode.defaultDepthM);

  const [layers, setLayers] = useState<LayerState>({
    bathymetry: true,
    comms: true,
    helipad: true,
    labels: true,
    leoBuoy: true,
    volumetrics: true,
    uwoc: true,
    acoustic: true,
    miVlf: true,
  });
  const [cableCut, setCableCut] = useState(false);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('map');
  const [selectedModule, setSelectedModule] = useState<ModuleId | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [simOpen, setSimOpen] = useState(false);
  const [dragMode, setDragMode] = useState<DragMode>('rotate');
  const [autoRotate, setAutoRotate] = useState(false);
  const [masterParams, setMasterParams] = useState<MasterParameters>(loadSavedParams);
  const [contextLost, setContextLost] = useState(false);

  const isOverCapacity = occupancyN > activeNode.designCapacity;
  const showAirTransfer = scenario === 'tsunami' || scenario === 'flood';

  const stateRef = useRef({
    viewMode,
    activeNodeId,
    mapOverlays,
    mode,
    layers,
    cableCut,
    explodeAmount,
    isOverCapacity,
    showAirTransfer,
    selectedModule,
  });
  stateRef.current = {
    viewMode,
    activeNodeId,
    mapOverlays,
    mode,
    layers,
    cableCut,
    explodeAmount,
    isOverCapacity,
    showAirTransfer,
    selectedModule,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new ArchShieldScene(container, stateRef.current, {
      onSelectModule: (id) => setSelectedModule(id),
      onSelectMapNode: (nodeId) => {
        const picked = INDONESIA_NODES.find((n) => n.id === nodeId);
        setActiveNodeId(nodeId);
        if (picked) setDepthM(picked.defaultDepthM);
        setSelectedModule(null);
        setViewMode('node');
        setActivePreset('overview');
        controller.flyToPreset('overview');
      },
      onLabelsUpdate: (labels: ProjectedLabel[]) => {
        labelsRef.current?.updatePositions(labels);
      },
      onMapPinsUpdate: (pins: ProjectedMapPin[]) => {
        mapPinsRef.current?.updatePositions(pins);
      },
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    sceneRef.current = controller;
    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateState({
      viewMode,
      activeNodeId,
      mapOverlays,
      mode,
      layers,
      cableCut,
      explodeAmount,
      isOverCapacity,
      showAirTransfer,
      selectedModule,
    });
  }, [
    viewMode,
    activeNodeId,
    mapOverlays,
    mode,
    layers,
    cableCut,
    explodeAmount,
    isOverCapacity,
    showAirTransfer,
    selectedModule,
  ]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PARAMS_STORAGE_KEY, JSON.stringify(masterParams));
    } catch {
      // Ignore storage error
    }
  }, [masterParams]);

  useEffect(() => {
    sceneRef.current?.setDragMode(dragMode);
  }, [dragMode]);

  useEffect(() => {
    sceneRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isInput) return;

      const deg = Math.PI / 180;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSelectedModule(null);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        sceneRef.current?.orbitBy(18 * deg, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        sceneRef.current?.orbitBy(-18 * deg, 0);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        sceneRef.current?.orbitBy(0, -12 * deg);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        sceneRef.current?.orbitBy(0, 12 * deg);
      } else if (e.key === 'r' || e.key === 'R') {
        sceneRef.current?.flyToPreset(activePreset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePreset]);

  const handleToggleLayer = useCallback((key: keyof LayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleToggleMapOverlay = useCallback((key: keyof MapOverlayState) => {
    setMapOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSelectScenario = useCallback((id: ScenarioId) => {
    const preset = SCENARIO_PRESETS.find((s) => s.id === id);
    if (!preset) return;
    setScenario(id);
    setMode(preset.systemMode);
    setCableCut(preset.cableCut);
    setLayers((prev) => ({
      ...prev,
      helipad: preset.helipadOn,
      leoBuoy: preset.leoOn,
    }));
    if (preset.targetN !== undefined) {
      setOccupancyN(preset.targetN);
    } else if (id === 'damai') {
      setOccupancyN(180);
    }
  }, []);

  const handleSelectPreset = useCallback((id: CameraPresetId) => {
    setActivePreset(id);
    if (id === 'map') {
      setSelectedModule(null);
      setViewMode('map');
      sceneRef.current?.flyToPreset('map');
      return;
    }
    setViewMode('node');
    sceneRef.current?.flyToPreset(id);
  }, []);

  const handleSelectMapNode = useCallback((nodeId: string) => {
    const picked = INDONESIA_NODES.find((n) => n.id === nodeId);
    setActiveNodeId(nodeId);
    if (picked) setDepthM(picked.defaultDepthM);
    setSelectedModule(null);
    setViewMode('node');
    setActivePreset('overview');
    sceneRef.current?.flyToPreset('overview');
  }, []);

  const handleOrbit = useCallback((azDeg: number, polDeg: number) => {
    const deg = Math.PI / 180;
    sceneRef.current?.orbitBy(azDeg * deg, polDeg * deg);
  }, []);

  const handleZoom = useCallback((scale: number) => {
    sceneRef.current?.zoomBy(scale);
  }, []);

  const handleResetView = useCallback(() => {
    sceneRef.current?.flyToPreset(activePreset);
  }, [activePreset]);

  const handleToggleCableCut = useCallback(() => {
    setCableCut((prev) => {
      const next = !prev;
      setScenario(next ? 'sabotage' : 'damai');
      if (next) setMode('pemulihan');
      return next;
    });
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#040b15] text-[#e6eef8]">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* CAD corner brackets */}
      <div className="pointer-events-none fixed inset-2.5 z-10 hidden sm:block" aria-hidden="true">
        <span className="absolute top-0 left-0 h-4 w-4 border-t border-l border-sky-400/35" />
        <span className="absolute top-0 right-0 h-4 w-4 border-t border-r border-sky-400/35" />
        <span className="absolute bottom-0 left-0 h-4 w-4 border-b border-l border-sky-400/35" />
        <span className="absolute bottom-0 right-0 h-4 w-4 border-b border-r border-sky-400/35" />
      </div>

      {contextLost && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[#040b15]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-slate-700 bg-[#0b192c] p-6">
            <h2 className="text-base font-semibold text-white">Konteks Grafis 3D Terhenti</h2>
            <p className="mt-2 text-xs text-slate-400">
              Muat ulang halaman jika tampilan 3D tidak pulih otomatis.
            </p>
          </div>
        </div>
      )}

      {/* Map pins overlay */}
      <MapPinsOverlay
        ref={mapPinsRef}
        visible={viewMode === 'map'}
        activeNodeId={activeNodeId}
        showCandidates={mapOverlays.showCandidates}
        onSelectNode={handleSelectMapNode}
      />

      {/* Dual-Node 3D module labels */}
      <LabelOverlay
        ref={labelsRef}
        visible={viewMode === 'node' && layers.labels}
        selectedModule={selectedModule}
        onSelect={(id) => setSelectedModule(id)}
      />

      {/* Top Header with Breadcrumb + Persistent Disclaimer */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 px-4 pt-3.5 sm:px-5">
        <div className="pointer-events-auto">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
              ARCH-SHIELD
            </h1>
            <span className="text-slate-600">/</span>
            <button
              type="button"
              onClick={() => handleSelectPreset('map')}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'map'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>Peta Indonesia</span>
            </button>
            {viewMode === 'node' && (
              <>
                <ChevronRight className="h-3 w-3 text-slate-600" />
                <span className="text-[11px] font-semibold text-teal-300">
                  {activeNode.name}
                </span>
              </>
            )}
          </div>
          <p className="mt-0.5 text-[10.5px] text-slate-400">
            PKM-GFT <span aria-hidden="true">·</span> Universitas Hasanuddin
            {viewMode === 'node' && (
              <>
                {' '}
                <span aria-hidden="true">·</span> {activeNode.badgeText}
              </>
            )}
          </p>
        </div>

        <p className="pointer-events-auto max-w-[380px] rounded-md border border-sky-500/25 bg-[#050e1c]/92 px-2.5 py-1 text-[10px] leading-snug text-slate-300 lg:max-w-[520px]">
          {DISCLAIMER_TEXT}
        </p>
      </header>

      {/* Collapsible Left-Side Simulator Drawer (N, X, Y & 6 Stress Tests) */}
      <SimulatorPanel
        open={simOpen}
        onToggleOpen={() => setSimOpen((prev) => !prev)}
        activeNode={activeNode}
        scenario={scenario}
        onSelectScenario={handleSelectScenario}
        occupancyN={occupancyN}
        onChangeN={setOccupancyN}
        lockdownDaysY={lockdownDaysY}
        onChangeY={setLockdownDaysY}
        depthM={depthM}
        onChangeDepth={setDepthM}
        onGoToMap={() => handleSelectPreset('map')}
      />

      {/* On-screen Camera Navigation Pad (hidden when right-side inspector is open) */}
      {!(viewMode === 'node' && selectedModule) && (
        <CameraNavPad
          dragMode={dragMode}
          onChangeDragMode={setDragMode}
          autoRotate={autoRotate}
          onToggleAutoRotate={() => setAutoRotate((prev) => !prev)}
          onOrbit={handleOrbit}
          onZoom={handleZoom}
          onReset={handleResetView}
        />
      )}

      {/* Right-Side Contextual Module Inspector (only in node view when module clicked) */}
      {viewMode === 'node' && (
        <ModuleInspector
          moduleId={selectedModule}
          params={masterParams}
          onChangeParams={setMasterParams}
          onClose={() => setSelectedModule(null)}
          onFocus={(id) => sceneRef.current?.focusModule(id)}
        />
      )}

      {/* Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        viewMode={viewMode}
        onSelectPreset={handleSelectPreset}
        activePreset={activePreset}
        mapOverlays={mapOverlays}
        onToggleMapOverlay={handleToggleMapOverlay}
        layers={layers}
        onToggleLayer={handleToggleLayer}
        explodeAmount={explodeAmount}
        onChangeExplode={setExplodeAmount}
        cableCut={cableCut}
        onToggleCableCut={handleToggleCableCut}
        scenario={scenario}
      />
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ArchShieldWorkspace />
    </ErrorBoundary>
  );
}
