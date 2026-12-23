/**
 * index.js - Reusable AdishaMap3D component controller.
 * Shared across /adisha-map (full roam exploration) and /survival-map (tactical vitals & multiplayer).
 */

import * as THREE from "three";
import { buildContinentScene } from "./biomeBuilder.js";
import { loadHybridLandmarks } from "./landmarkLoader.js";
import { createAtmosphere, resolveTimePresetFromHour } from "./atmosphere.js";
import { createCameraRig } from "./cameraRig.js";
import { createMarkersSystem } from "./markers.js";
import { createNpcSystem } from "./npcSystem.js";
import {
  buildUnifiedAdishaCatalog,
  normalizeRegionKey,
  REGION_3D_LAYOUT,
} from "./mapCatalog.js";

export function isWebGLSupported() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch (_) {
    return false;
  }
}

export class AdishaMap3D {
  constructor(mountEl, options = {}) {
    this.mountEl = mountEl;
    this.options = {
      compact: Boolean(options.compact),
      onSelectRegion: options.onSelectRegion || null,
      onSelectLocation: options.onSelectLocation || null,
      onToggle2D: options.onToggle2D || null,
      onBalanceChange: options.onBalanceChange || null,
    };

    this.isMobile =
      window.innerWidth < 768 ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    this.paused = false;
    this.disposed = false;
    this.rafId = null;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.timeOverride = "auto";
    this.apiHour = new Date().getHours();
    this.focusedRegionId = null;

    this.pointer = new THREE.Vector2(-99, -99);
    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = { x: 0, y: 0 };

    this._initDom();
    this._initScene();
    this._bindEvents();
    this._startLoop();
  }

  _initDom() {
    this.rootEl = document.createElement("div");
    this.rootEl.className = "adisha3d-root";

    this.canvas = document.createElement("canvas");
    this.canvas.className = "adisha3d-canvas";
    this.rootEl.appendChild(this.canvas);

    this.overlayEl = document.createElement("div");
    this.overlayEl.className = "adisha3d-overlay";
    this.rootEl.appendChild(this.overlayEl);

    // Floating glass HUD controls (zero radar / clean typography)
    this.hudEl = document.createElement("div");
    this.hudEl.className = "adisha3d-hud";
    this.hudEl.innerHTML = `
      <div class="adisha3d-hud-group" role="group" aria-label="Suasana waktu 3D">
        <button type="button" class="adisha3d-hud-btn is-active" data-time="auto">Auto</button>
        <button type="button" class="adisha3d-hud-btn" data-time="pagi">Pagi</button>
        <button type="button" class="adisha3d-hud-btn" data-time="siang">Siang</button>
        <button type="button" class="adisha3d-hud-btn" data-time="sore">Sore</button>
        <button type="button" class="adisha3d-hud-btn" data-time="malam">Malam</button>
      </div>
      <div class="adisha3d-hud-group" role="group" aria-label="Kontrol kamera 3D">
        <button type="button" class="adisha3d-hud-btn is-active" data-action="orbit" title="Putar otomatis saat idle">
          <i class="fa-solid fa-rotate"></i> Orbit
        </button>
        <button type="button" class="adisha3d-hud-btn" data-action="reset" title="Reset pandangan benua">
          <i class="fa-solid fa-expand"></i> Reset
        </button>
        <button type="button" class="adisha3d-hud-btn" data-action="to2d" title="Beralih ke peta 2.5D ringan">
          <i class="fa-solid fa-image"></i> Mode Ringan (2.5D)
        </button>
      </div>
    `;
    this.rootEl.appendChild(this.hudEl);

    this.bottomBarEl = document.createElement("div");
    this.bottomBarEl.className = "adisha3d-bottom-bar";
    this.bottomBarEl.innerHTML =
      '<i class="fa-solid fa-cube" style="color:#7dd3fc;"></i> <span>Drag untuk putar · Scroll untuk zoom · Klik wilayah atau pin</span>';
    this.rootEl.appendChild(this.bottomBarEl);

    this.mountEl.replaceChildren(this.rootEl);
  }

  _initScene() {
    this.scene = new THREE.Scene();

    const width = this.mountEl.clientWidth || 800;
    const height =
      this.mountEl.clientHeight || (this.options.compact ? 540 : 600);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      alpha: false,
      powerPreference: this.isMobile ? "low-power" : "high-performance",
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 2),
    );
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    if (!this.isMobile) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.continent = buildContinentScene(this.scene);
    this.atmosphere = createAtmosphere(
      this.scene,
      this.continent.oceanMaterial,
      this.isMobile,
      (emissive) => this.continent.setNightEmissive(emissive),
    );
    this.landmarks = loadHybridLandmarks({
      continent: this.continent,
      isMobile: this.isMobile,
    });
    this.cameraRig = createCameraRig(this.canvas);
    this.cameraRig.resize(width, height);

    this.markers = createMarkersSystem({
      scene: this.scene,
      overlayEl: this.overlayEl,
      getSurfaceHeight: (rid) => this.continent.getSurfaceHeight(rid),
      onSelectRegion: (rid) => {
        this.focusRegion(rid);
        if (typeof this.options.onSelectRegion === "function") {
          this.options.onSelectRegion(rid);
        }
      },
      onSelectLocation: (entry) => {
        const y = this.continent.getSurfaceHeight(entry.regionId);
        this.cameraRig.flyToPoint(entry.position.x, y, entry.position.z, 9.2);
        this.continent.setHighlightedRegion(entry.regionId);
        if (typeof this.options.onSelectLocation === "function") {
          this.options.onSelectLocation(entry);
        }
      },
    });

    this.npcs = createNpcSystem({
      scene: this.scene,
      overlayEl: this.overlayEl,
      continent: this.continent,
      onFocusPoint: (x, y, z, dist) => {
        this.cameraRig.flyToPoint(x, y, z, dist || 7.2);
      },
      onBalanceChange: (payload) => {
        if (typeof this.options.onBalanceChange === "function") {
          this.options.onBalanceChange(payload);
        }
      },
    });
  }

  _bindEvents() {
    this._onHudClick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.dataset.time) {
        this.setTimeOverride(btn.dataset.time);
      } else if (btn.dataset.action === "orbit") {
        const next = !this.cameraRig.isAutoOrbitEnabled();
        this.cameraRig.setAutoOrbit(next);
        btn.classList.toggle("is-active", next);
      } else if (btn.dataset.action === "reset") {
        this.resetView();
        if (typeof this.options.onSelectRegion === "function") {
          this.options.onSelectRegion("all");
        }
      } else if (btn.dataset.action === "to2d") {
        if (typeof this.options.onToggle2D === "function") {
          this.options.onToggle2D();
        }
      }
    };
    this.hudEl.addEventListener("click", this._onHudClick);

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this._onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x =
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointer.y =
        -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.cameraRig.camera);
      const npcHits = this.raycaster.intersectObjects(
        this.npcs ? this.npcs.getRaycastTargets() : [],
        false,
      );
      if (npcHits.length > 0) {
        this.markers.setHoveredPin(null);
        this.canvas.style.cursor = "pointer";
        return;
      }
      const pinHits = this.raycaster.intersectObjects(
        this.markers.getRaycastTargets(),
        false,
      );
      if (pinHits.length > 0) {
        this.markers.setHoveredPin(pinHits[0].object.userData.uid);
        this.canvas.style.cursor = "pointer";
      } else {
        this.markers.setHoveredPin(null);
        this.canvas.style.cursor = "grab";
      }
    };
    this._onPointerUp = (e) => {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y,
      );
      if (dist > 6) return;
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x =
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointer.y =
        -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.cameraRig.camera);
      const npcHits = this.raycaster.intersectObjects(
        this.npcs ? this.npcs.getRaycastTargets() : [],
        false,
      );
      if (npcHits.length > 0) {
        this.npcs.selectNpc(
          npcHits[0].object.userData.npcId,
          this.cameraRig.camera,
        );
        return;
      }
      const pinHits = this.raycaster.intersectObjects(
        this.markers.getRaycastTargets(),
        false,
      );
      if (pinHits.length > 0) {
        this.markers.selectPin(pinHits[0].object.userData.uid, true);
        return;
      }

      const regionHits = this.raycaster.intersectObjects(
        this.continent.regionMeshes,
        false,
      );
      if (regionHits.length > 0) {
        const rid = regionHits[0].object.userData.regionId;
        if (rid && REGION_3D_LAYOUT[rid]) {
          this.focusRegion(rid);
          if (typeof this.options.onSelectRegion === "function") {
            this.options.onSelectRegion(rid);
          }
        }
      }
    };

    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    this.canvas.addEventListener("pointermove", this._onPointerMove);
    this.canvas.addEventListener("pointerup", this._onPointerUp);

    this._onVisibility = () => {
      this._tabHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", this._onVisibility);

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(this.mountEl);
  }

  _startLoop() {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.paused || this._tabHidden) return;

      const delta = Math.min(0.05, this.clock.getDelta());
      this.elapsed += delta;

      this.continent.update(this.elapsed);
      this.atmosphere.update(delta, this.elapsed);
      this.npcs?.update(delta, this.cameraRig.camera);
      this.cameraRig.update();

      const w = this.mountEl.clientWidth || 800;
      const h = this.mountEl.clientHeight || 540;
      this.renderer.render(this.scene, this.cameraRig.camera);
      this.markers.updateProjections(
        this.cameraRig.camera,
        w,
        h,
        this.elapsed,
        this.cameraRig.getDistance(),
      );
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setData({ regions, worldPois, inGameHour, mapNpcs } = {}) {
    if (Number.isFinite(Number(inGameHour))) {
      this.apiHour = Number(inGameHour);
    }
    this.catalog = buildUnifiedAdishaCatalog({ regions, worldPois });
    this.markers.setCatalog(this.catalog);
    if (this.timeOverride === "auto") {
      const preset = resolveTimePresetFromHour(this.apiHour);
      this.atmosphere.setTimePreset(preset, true);
      this.npcs?.setTimePreset(preset);
    }
    if (Array.isArray(mapNpcs)) {
      this.npcs?.setNpcs(mapNpcs);
    }
    return this.catalog;
  }

  focusRegion(regionId) {
    if (!regionId || regionId === "all") {
      this.resetView();
      return;
    }
    const canonical = normalizeRegionKey(regionId);
    this.focusedRegionId = canonical;
    this.continent.setHighlightedRegion(canonical);
    this.markers.setFocusedRegion(canonical);
    this.cameraRig.flyToRegion(canonical);
  }

  focusLocation(regionId, locationId) {
    const canonical = normalizeRegionKey(regionId);
    this.focusedRegionId = canonical;
    this.continent.setHighlightedRegion(canonical);
    this.markers.setFocusedRegion(canonical);
    const entry = this.markers.findEntryByLocation(canonical, locationId);
    if (entry) {
      this.markers.selectPin(entry.uid, false);
      const y = this.continent.getSurfaceHeight(entry.regionId);
      this.cameraRig.flyToPoint(entry.position.x, y, entry.position.z, 9.2);
    } else {
      this.cameraRig.flyToRegion(canonical);
    }
  }

  resetView() {
    this.focusedRegionId = null;
    this.continent.setHighlightedRegion(null);
    this.markers.setFocusedRegion(null);
    this.cameraRig.flyToOverview();
  }

  zoomIn() {
    this.cameraRig.zoomByFactor(0.76);
  }

  zoomOut() {
    this.cameraRig.zoomByFactor(1.28);
  }

  setCategoryFilter(cat) {
    this.markers.setCategoryFilter(cat || "all");
  }

  setTimeOverride(mode) {
    this.timeOverride = mode || "auto";
    this.hudEl.querySelectorAll("[data-time]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.time === this.timeOverride);
    });
    const preset =
      this.timeOverride === "auto"
        ? resolveTimePresetFromHour(this.apiHour)
        : this.timeOverride;
    this.atmosphere.setTimePreset(preset, false);
    this.npcs?.setTimePreset(preset);
  }

  setPlayerLocation(regionId, locationId) {
    this.markers.setPlayerLocation(regionId, locationId);
  }

  setMultiplayerAvatars(list) {
    this.markers.setMultiplayerAvatars(list);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.paused) this.clock.getDelta();
  }

  resize() {
    if (this.disposed) return;
    const width = this.mountEl.clientWidth;
    const height = this.mountEl.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.cameraRig.resize(width, height);
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this._resizeObserver?.disconnect();
    document.removeEventListener("visibilitychange", this._onVisibility);
    this.hudEl.removeEventListener("click", this._onHudClick);
    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
    this.canvas.removeEventListener("pointermove", this._onPointerMove);
    this.canvas.removeEventListener("pointerup", this._onPointerUp);
    this.markers.dispose();
    this.npcs?.dispose();
    this.landmarks?.dispose();
    this.atmosphere.dispose();
    this.continent.dispose();
    this.cameraRig.dispose();
    this.renderer.dispose();
    this.rootEl.remove();
  }
}
