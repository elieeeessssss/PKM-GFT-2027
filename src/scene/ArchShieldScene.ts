import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  type CameraPresetId,
  type LayerState,
  type ModuleId,
  type SystemMode,
  type ViewMode,
} from '../data/archShieldData';
import type { MapOverlayState } from '../data/indonesiaNodes';
import { buildArchitecture, type BuiltArchitecture } from './builders';
import { buildSubseaComms, type SubseaCommsRig } from './comms';
import { buildVolumetricFx, type VolumetricFxRig } from './fx';
import { buildIndonesiaMap, type IndonesiaMapRig } from './indonesiaMap';
import { buildMarineEnvironment, type EnvironmentRig } from './terrain';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

export interface ProjectedLabel {
  id: ModuleId;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedMapPin {
  nodeId: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ArchShieldSceneCallbacks {
  onSelectModule: (id: ModuleId | null) => void;
  onSelectMapNode: (nodeId: string) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
  onMapPinsUpdate: (pins: ProjectedMapPin[]) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface SceneStateSnapshot {
  viewMode: ViewMode;
  activeNodeId: string;
  mapOverlays: MapOverlayState;
  mode: SystemMode;
  layers: LayerState;
  cableCut: boolean;
  explodeAmount: number;
  isOverCapacity: boolean;
  showAirTransfer: boolean;
  selectedModule: ModuleId | null;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ArchShieldScene {
  private container: HTMLElement;
  private callbacks: ArchShieldSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;

  private textures: ProceduralTextureSet;
  private nodeSceneRoot = new THREE.Group();
  private environment: EnvironmentRig;
  private fx: VolumetricFxRig;
  private architecture: BuiltArchitecture;
  private comms: SubseaCommsRig;
  private indonesiaMap: IndonesiaMapRig;

  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private downPos = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private hoveredModule: ModuleId | null = null;

  private state: SceneStateSnapshot;
  private lockdownFactor = 0;
  private recoveryFactor = 0;
  private explodeFactor = 0;

  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsedTotal = 0;

  private _projVec = new THREE.Vector3();
  private _labelBuf: ProjectedLabel[] = [];
  private _mapPinBuf: ProjectedMapPin[] = [];
  private _resizeObserver: ResizeObserver | null = null;

  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;
  private boundControlsStart: () => void;

  constructor(
    container: HTMLElement,
    initialState: SceneStateSnapshot,
    callbacks: ArchShieldSceneCallbacks,
  ) {
    this.container = container;
    this.state = {
      ...initialState,
      layers: { ...initialState.layers },
      mapOverlays: { ...initialState.mapOverlays },
    };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x040b15, 1);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040b15);
    this.scene.fog = new THREE.FogExp2(0x051120, 0.0068);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.4, 320);
    const startPreset =
      CAMERA_PRESETS.find((p) => p.id === (initialState.viewMode === 'map' ? 'map' : 'overview')) ||
      CAMERA_PRESETS[0];
    this.camera.position.set(...startPreset.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.screenSpacePanning = true;
    this.controls.rotateSpeed = 0.85;
    this.controls.panSpeed = 0.85;
    this.controls.zoomSpeed = 0.95;
    this.controls.autoRotateSpeed = 1.1;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 108;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.minPolarAngle = 0.08;
    this.controls.target.set(...startPreset.target);
    this.controls.update();
    this.renderer.domElement.style.touchAction = 'none';

    // Shared warm/cool studio ocean lighting rig
    const hemi = new THREE.HemisphereLight(0x88d4f5, 0x0d1f32, 0.98);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d8, 1.95);
    keyLight.position.set(-28, 44, 24);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 6;
      keyLight.shadow.camera.far = 128;
      keyLight.shadow.camera.left = -50;
      keyLight.shadow.camera.right = 50;
      keyLight.shadow.camera.top = 44;
      keyLight.shadow.camera.bottom = -44;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(36, 14, -32);
    this.scene.add(rimLight);

    const vaultFill = new THREE.PointLight(0x22d3ee, 24, 48, 1.35);
    vaultFill.position.set(20, -9.5, 11);
    this.nodeSceneRoot.add(vaultFill);

    const interiorLight = new THREE.PointLight(0x7dd3fc, 16, 26, 1.5);
    interiorLight.position.set(20, -13.2, 2);
    this.nodeSceneRoot.add(interiorLight);

    // Build Dual-Node Scene under nodeSceneRoot
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.environment = buildMarineEnvironment(this.textures);
    this.nodeSceneRoot.add(this.environment.group);

    this.fx = buildVolumetricFx();
    this.nodeSceneRoot.add(this.fx.group);

    this.architecture = buildArchitecture(this.textures, this.isSoftwareGl);
    this.nodeSceneRoot.add(this.architecture.shallowGroup);
    this.nodeSceneRoot.add(this.architecture.helipadGroup);
    this.nodeSceneRoot.add(this.architecture.vaultGroup);

    this.comms = buildSubseaComms(this.architecture.interactiveTargets);
    this.nodeSceneRoot.add(this.comms.group);
    this.nodeSceneRoot.add(this.comms.leoBuoyGroup);

    this.scene.add(this.nodeSceneRoot);

    // Build Interactive Indonesia Archipelago Map
    this.indonesiaMap = buildIndonesiaMap();
    this.scene.add(this.indonesiaMap.group);

    this.applyVisibility();

    this._labelBuf = this.architecture.interactiveTargets.map((t) => ({
      id: t.moduleId,
      x: 0,
      y: 0,
      visible: false,
    }));
    this._mapPinBuf = this.indonesiaMap.pinAnchors.map((p) => ({
      nodeId: p.node.id,
      x: 0,
      y: 0,
      visible: false,
    }));

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundContextLost = this.handleContextLost.bind(this);
    this.boundContextRestored = this.handleContextRestored.bind(this);
    this.boundControlsStart = this.cancelCameraTransition.bind(this);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.boundPointerDown);
    dom.addEventListener('pointerup', this.boundPointerUp);
    dom.addEventListener('pointermove', this.boundPointerMove);
    dom.addEventListener('webglcontextlost', this.boundContextLost);
    dom.addEventListener('webglcontextrestored', this.boundContextRestored);
    this.controls.addEventListener('start', this.boundControlsStart);

    this._resizeObserver = new ResizeObserver(() => this.handleResize());
    this._resizeObserver.observe(this.container);

    this.clock.start();
    this.tick();
  }

  public updateState(next: SceneStateSnapshot): void {
    this.state = {
      ...next,
      layers: { ...next.layers },
      mapOverlays: { ...next.mapOverlays },
    };
    this.applyVisibility();
  }

  public flyToPreset(presetId: CameraPresetId): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.camGoalPos = new THREE.Vector3(...preset.position);
    this.camGoalTarget = new THREE.Vector3(...preset.target);
  }

  public focusModule(moduleId: ModuleId): void {
    const targetObj = this.architecture.interactiveTargets.find((t) => t.moduleId === moduleId);
    if (!targetObj) return;
    const worldCenter = new THREE.Vector3();
    targetObj.root.getWorldPosition(worldCenter);
    const offset =
      moduleId === 'shallow-hub' || moduleId === 'helipad' || moduleId === 'leo-buoy'
        ? new THREE.Vector3(-12, 8, 16)
        : new THREE.Vector3(7.5, 6.5, 13.5);
    this.camGoalTarget = worldCenter.clone();
    this.camGoalPos = worldCenter.clone().add(offset);
  }

  public setDragMode(mode: 'rotate' | 'pan'): void {
    this.controls.mouseButtons.LEFT =
      mode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    this.controls.touches.ONE =
      mode === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  }

  public setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  public orbitBy(deltaAzimuthRad: number, deltaPolarRad: number): void {
    const target = this.camGoalTarget ? this.camGoalTarget.clone() : this.controls.target.clone();
    const basePos = this.camGoalPos ? this.camGoalPos.clone() : this.camera.position.clone();
    const offset = basePos.sub(target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += deltaAzimuthRad;
    spherical.phi = THREE.MathUtils.clamp(
      spherical.phi + deltaPolarRad,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle,
    );
    offset.setFromSpherical(spherical);
    this.camGoalTarget = target;
    this.camGoalPos = target.clone().add(offset);
  }

  public zoomBy(scale: number): void {
    const target = this.camGoalTarget ? this.camGoalTarget.clone() : this.controls.target.clone();
    const basePos = this.camGoalPos ? this.camGoalPos.clone() : this.camera.position.clone();
    const offset = basePos.sub(target);
    const nextLen = THREE.MathUtils.clamp(
      offset.length() * scale,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    offset.setLength(nextLen);
    this.camGoalTarget = target;
    this.camGoalPos = target.clone().add(offset);
  }

  private cancelCameraTransition(): void {
    this.camGoalPos = null;
    this.camGoalTarget = null;
  }

  private applyVisibility(): void {
    const isMap = this.state.viewMode === 'map';
    this.indonesiaMap.group.visible = isMap;
    this.nodeSceneRoot.visible = !isMap;

    // Softer atmospheric fog in macro map mode so archipelago reads crystal clear
    (this.scene.fog as THREE.FogExp2).density = isMap ? 0.0032 : 0.0078;

    this.environment.bathymetryGroup.visible = this.state.layers.bathymetry;
    this.comms.group.visible = this.state.layers.comms;
    this.architecture.helipadGroup.visible = this.state.layers.helipad;
    this.comms.leoBuoyGroup.visible = this.state.layers.leoBuoy;
    this.fx.group.visible = this.state.layers.volumetrics;
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickObject(): { type: 'module'; id: ModuleId } | { type: 'pin'; id: string } | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.state.viewMode === 'map') {
      this.raycaster.layers.set(2);
      const pinColliders = this.indonesiaMap.pinAnchors
        .filter((p) => p.node.category !== 'candidate' || this.state.mapOverlays.showCandidates)
        .map((p) => p.collider);
      const hits = this.raycaster.intersectObjects(pinColliders, false);
      if (hits.length > 0 && hits[0].object.userData.nodeId) {
        return { type: 'pin', id: hits[0].object.userData.nodeId as string };
      }
      return null;
    }

    this.raycaster.layers.set(1);
    const colliders = this.architecture.interactiveTargets
      .filter((t) => {
        if (t.moduleId === 'helipad' && !this.state.layers.helipad) return false;
        if (t.moduleId === 'leo-buoy' && !this.state.layers.leoBuoy) return false;
        return true;
      })
      .map((t) => t.collider);
    const hits = this.raycaster.intersectObjects(colliders, false);
    if (hits.length > 0 && hits[0].object.userData.moduleId) {
      return { type: 'module', id: hits[0].object.userData.moduleId as ModuleId };
    }
    return null;
  }

  private handlePointerDown(e: PointerEvent): void {
    this.downPos.set(e.clientX, e.clientY);
  }

  private handlePointerUp(e: PointerEvent): void {
    const dx = e.clientX - this.downPos.x;
    const dy = e.clientY - this.downPos.y;
    if (dx * dx + dy * dy > 36) return;
    this.updatePointerNDC(e);
    const picked = this.pickObject();
    if (!picked) {
      if (this.state.viewMode === 'node') this.callbacks.onSelectModule(null);
      return;
    }
    if (picked.type === 'pin') {
      this.callbacks.onSelectMapNode(picked.id);
    } else {
      this.callbacks.onSelectModule(picked.id);
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 65) return;
    this.lastHoverRaycast = now;
    this.updatePointerNDC(e);
    const picked = this.pickObject();
    this.hoveredModule = picked?.type === 'module' ? picked.id : null;
    this.renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.cancelLoop();
    this.callbacks.onContextLost?.();
  }

  private handleContextRestored(): void {
    this.callbacks.onContextRestored?.();
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private projectOverlays(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    if (this.state.viewMode === 'map') {
      const pins = this.indonesiaMap.pinAnchors;
      for (let i = 0; i < pins.length; i++) {
        const p = pins[i];
        const slot = this._mapPinBuf[i];
        if (p.node.category === 'candidate' && !this.state.mapOverlays.showCandidates) {
          slot.visible = false;
          continue;
        }
        this._projVec.copy(p.labelAnchor);
        p.root.localToWorld(this._projVec);
        this._projVec.project(this.camera);
        const inFront = this._projVec.z >= -1 && this._projVec.z <= 1;
        const sx = (this._projVec.x * 0.5 + 0.5) * width;
        const sy = (-this._projVec.y * 0.5 + 0.5) * height;
        slot.x = sx;
        slot.y = sy;
        slot.visible = inFront && sx > -50 && sx < width + 50 && sy > -50 && sy < height + 50;
      }
      this.callbacks.onMapPinsUpdate(this._mapPinBuf);
      return;
    }

    if (!this.state.layers.labels) return;
    const targets = this.architecture.interactiveTargets;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const slot = this._labelBuf[i];
      if (
        (t.moduleId === 'helipad' && !this.state.layers.helipad) ||
        (t.moduleId === 'leo-buoy' && !this.state.layers.leoBuoy)
      ) {
        slot.visible = false;
        continue;
      }
      this._projVec.copy(t.labelAnchor);
      t.root.localToWorld(this._projVec);
      this._projVec.project(this.camera);
      const inFront = this._projVec.z >= -1 && this._projVec.z <= 1;
      const sx = (this._projVec.x * 0.5 + 0.5) * width;
      const sy = (-this._projVec.y * 0.5 + 0.5) * height;
      slot.x = sx;
      slot.y = sy;
      slot.visible = inFront && sx > -40 && sx < width + 40 && sy > -40 && sy < height + 40;
    }
    this.callbacks.onLabelsUpdate(this._labelBuf);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private cancelLoop(): void {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.1);
    this.elapsedTotal += delta;

    const lockGoal = this.state.mode === 'lockdown' ? 1 : 0;
    const recGoal = this.state.mode === 'pemulihan' ? 1 : 0;
    this.lockdownFactor = THREE.MathUtils.damp(this.lockdownFactor, lockGoal, 3.2, delta);
    this.recoveryFactor = THREE.MathUtils.damp(this.recoveryFactor, recGoal, 3.2, delta);
    this.explodeFactor = THREE.MathUtils.damp(this.explodeFactor, this.state.explodeAmount, 4.6, delta);

    if (this.camGoalPos && this.camGoalTarget) {
      this.camera.position.lerp(this.camGoalPos, 1 - Math.exp(-4.2 * delta));
      this.controls.target.lerp(this.camGoalTarget, 1 - Math.exp(-4.2 * delta));
      if (
        this.camera.position.distanceToSquared(this.camGoalPos) < 0.04 &&
        this.controls.target.distanceToSquared(this.camGoalTarget) < 0.04
      ) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.cancelCameraTransition();
      }
    }

    this.controls.update();

    if (this.state.viewMode === 'map') {
      this.indonesiaMap.update(
        this.elapsedTotal,
        this.state.mapOverlays,
        this.state.activeNodeId,
        this.state.cableCut,
        this.state.isOverCapacity,
      );
    } else {
      this.environment.update(this.elapsedTotal, this.lockdownFactor);
      if (this.state.layers.volumetrics) {
        this.fx.update(this.elapsedTotal, delta, this.lockdownFactor, this.recoveryFactor);
      }
      this.architecture.update(
        this.elapsedTotal,
        delta,
        this.lockdownFactor,
        this.recoveryFactor,
        this.explodeFactor,
        this.state.isOverCapacity,
        this.state.showAirTransfer,
        this.state.selectedModule,
        this.hoveredModule,
      );
      this.comms.update(
        this.elapsedTotal,
        delta,
        this.state.cableCut,
        this.lockdownFactor,
        this.state.layers.leoBuoy,
        this.state.layers.uwoc,
        this.state.layers.acoustic,
        this.state.layers.miVlf,
        this.architecture.getPatrolAuvPosition(),
        this.architecture.getMicroRovPosition(),
      );
    }

    this.renderer.render(this.scene, this.camera);
    this.projectOverlays();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.cancelLoop();
    this._resizeObserver?.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.boundPointerDown);
    dom.removeEventListener('pointerup', this.boundPointerUp);
    dom.removeEventListener('pointermove', this.boundPointerMove);
    dom.removeEventListener('webglcontextlost', this.boundContextLost);
    dom.removeEventListener('webglcontextrestored', this.boundContextRestored);
    this.controls.removeEventListener('start', this.boundControlsStart);

    this.controls.dispose();
    this.environment.dispose();
    this.fx.dispose();
    this.architecture.dispose();
    this.comms.dispose();
    this.indonesiaMap.dispose();
    this.textures.dispose();
    this.renderer.dispose();

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
