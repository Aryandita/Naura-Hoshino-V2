/**
 * atmosphere.js - Dynamic time-of-day lighting & lightweight per-biome particles.
 * Syncs with survival inGameHour / weather with optional HUD preview override.
 */

import * as THREE from "three";
import { REGION_3D_LAYOUT } from "./mapCatalog.js";

const TIME_PRESETS = Object.freeze({
  pagi: {
    label: "Pagi",
    skyHex: 0x6ea8d9,
    fogHex: 0x9ac6ea,
    fogDensity: 0.0085,
    sunHex: 0xfff0d4,
    sunIntensity: 1.55,
    sunPos: [-22, 18, 16],
    hemiSky: 0xdff2ff,
    hemiGround: 0x45604d,
    hemiIntensity: 0.85,
    oceanHex: 0x1c75a6,
    nightEmissive: 0.15,
  },
  siang: {
    label: "Siang",
    skyHex: 0x5ca9e6,
    fogHex: 0x8bc9f5,
    fogDensity: 0.007,
    sunHex: 0xffffff,
    sunIntensity: 1.85,
    sunPos: [16, 30, 18],
    hemiSky: 0xe6f4ff,
    hemiGround: 0x496950,
    hemiIntensity: 0.95,
    oceanHex: 0x1778b5,
    nightEmissive: 0.0,
  },
  sore: {
    label: "Sore",
    skyHex: 0xd87b5a,
    fogHex: 0xc97b68,
    fogDensity: 0.01,
    sunHex: 0xffb27a,
    sunIntensity: 1.45,
    sunPos: [26, 11, 14],
    hemiSky: 0xffd1b3,
    hemiGround: 0x3b2f45,
    hemiIntensity: 0.72,
    oceanHex: 0x1a4d78,
    nightEmissive: 0.55,
  },
  malam: {
    label: "Malam",
    skyHex: 0x0b162a,
    fogHex: 0x0f1f3a,
    fogDensity: 0.012,
    sunHex: 0x9ec5fe,
    sunIntensity: 0.75,
    sunPos: [-16, 22, -14],
    hemiSky: 0x2a4570,
    hemiGround: 0x0b1526,
    hemiIntensity: 0.58,
    oceanHex: 0x0c2e4f,
    nightEmissive: 1.25,
  },
});

export function resolveTimePresetFromHour(inGameHour) {
  const hour = Number.isFinite(Number(inGameHour))
    ? Number(inGameHour)
    : new Date().getHours();
  if (hour >= 5 && hour <= 10) return "pagi";
  if (hour >= 11 && hour <= 15) return "siang";
  if (hour >= 16 && hour <= 18) return "sore";
  return "malam";
}

function createSoftParticleTexture() {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    1,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.65)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeBiomeParticles({
  center,
  radius,
  count,
  color,
  size,
  minY,
  maxY,
  texture,
}) {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * radius;
    positions[i * 3] = center[0] + Math.cos(angle) * dist;
    positions[i * 3 + 1] = minY + Math.random() * (maxY - minY);
    positions[i * 3 + 2] = center[1] + Math.sin(angle) * dist;
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: texture || undefined,
    alphaTest: texture ? 0.02 : 0,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  return { points, geo, mat, phases, minY, maxY, baseCenter: center, radius };
}

export function createAtmosphere(
  scene,
  oceanMaterial,
  isMobile,
  onEmissiveChange,
) {
  const hemiLight = new THREE.HemisphereLight(0xe6f4ff, 0x496950, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 1.85);
  sunLight.position.set(16, 30, 18);
  if (!isMobile) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 90;
    const d = 28;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
  }
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.42);
  rimLight.position.set(-24, 14, -22);
  scene.add(rimLight);

  scene.background = new THREE.Color(TIME_PRESETS.siang.skyHex);
  scene.fog = new THREE.FogExp2(
    TIME_PRESETS.siang.fogHex,
    TIME_PRESETS.siang.fogDensity,
  );

  const particleGroup = new THREE.Group();
  scene.add(particleGroup);

  const softParticleTex = createSoftParticleTexture();
  const scale = isMobile ? 0.45 : 1.0;
  const snowSystem = makeBiomeParticles({
    center: REGION_3D_LAYOUT.desa_khulkhas.center,
    radius: 5.2,
    count: Math.max(24, Math.round(90 * scale)),
    color: 0xffffff,
    size: 0.28,
    minY: 1.6,
    maxY: 8.5,
    texture: softParticleTex,
  });
  const fireflySystem = makeBiomeParticles({
    center: REGION_3D_LAYOUT.hutan_dha_mhai.center,
    radius: 5.0,
    count: Math.max(16, Math.round(45 * scale)),
    color: 0x5eead4,
    size: 0.3,
    minY: 1.3,
    maxY: 4.8,
    texture: softParticleTex,
  });
  const crystalDustSystem = makeBiomeParticles({
    center: REGION_3D_LAYOUT.tambang_raksasa.center,
    radius: 4.6,
    count: Math.max(14, Math.round(36 * scale)),
    color: 0xfbbf24,
    size: 0.26,
    minY: 1.4,
    maxY: 5.4,
    texture: softParticleTex,
  });
  const coastalMistSystem = makeBiomeParticles({
    center: REGION_3D_LAYOUT.desa_lauh_than.center,
    radius: 5.4,
    count: Math.max(14, Math.round(30 * scale)),
    color: 0xdbeafe,
    size: 0.42,
    minY: 0.45,
    maxY: 2.0,
    texture: softParticleTex,
  });

  const systems = [
    { kind: "snow", ...snowSystem },
    { kind: "firefly", ...fireflySystem },
    { kind: "crystal", ...crystalDustSystem },
    { kind: "mist", ...coastalMistSystem },
  ];
  for (const sys of systems) particleGroup.add(sys.points);

  let currentPreset = "siang";
  let targetConfig = TIME_PRESETS.siang;
  const tempColor = new THREE.Color();

  function applyPresetImmediate(presetKey) {
    const key = TIME_PRESETS[presetKey] ? presetKey : "siang";
    currentPreset = key;
    targetConfig = TIME_PRESETS[key];
    scene.background.setHex(targetConfig.skyHex);
    scene.fog.color.setHex(targetConfig.fogHex);
    scene.fog.density = targetConfig.fogDensity;
    sunLight.color.setHex(targetConfig.sunHex);
    sunLight.intensity = targetConfig.sunIntensity;
    sunLight.position.set(...targetConfig.sunPos);
    hemiLight.color.setHex(targetConfig.hemiSky);
    hemiLight.groundColor.setHex(targetConfig.hemiGround);
    hemiLight.intensity = targetConfig.hemiIntensity;
    if (oceanMaterial?.color) oceanMaterial.color.setHex(targetConfig.oceanHex);
    fireflySystem.mat.opacity = key === "malam" || key === "sore" ? 0.95 : 0.45;
    crystalDustSystem.mat.opacity = key === "malam" ? 0.95 : 0.65;
    if (typeof onEmissiveChange === "function") {
      onEmissiveChange(targetConfig.nightEmissive);
    }
  }

  function setTimePreset(presetKey, immediate = false) {
    if (immediate) {
      applyPresetImmediate(presetKey);
      return;
    }
    const key = TIME_PRESETS[presetKey] ? presetKey : "siang";
    currentPreset = key;
    targetConfig = TIME_PRESETS[key];
    if (typeof onEmissiveChange === "function") {
      onEmissiveChange(targetConfig.nightEmissive);
    }
  }

  applyPresetImmediate("siang");

  function update(delta, elapsed) {
    const lerpAlpha = Math.min(1, delta * 2.5);
    tempColor.setHex(targetConfig.skyHex);
    scene.background.lerp(tempColor, lerpAlpha);
    tempColor.setHex(targetConfig.fogHex);
    scene.fog.color.lerp(tempColor, lerpAlpha);
    scene.fog.density +=
      (targetConfig.fogDensity - scene.fog.density) * lerpAlpha;
    tempColor.setHex(targetConfig.sunHex);
    sunLight.color.lerp(tempColor, lerpAlpha);
    sunLight.intensity +=
      (targetConfig.sunIntensity - sunLight.intensity) * lerpAlpha;
    sunLight.position.x +=
      (targetConfig.sunPos[0] - sunLight.position.x) * lerpAlpha;
    sunLight.position.y +=
      (targetConfig.sunPos[1] - sunLight.position.y) * lerpAlpha;
    sunLight.position.z +=
      (targetConfig.sunPos[2] - sunLight.position.z) * lerpAlpha;
    tempColor.setHex(targetConfig.hemiSky);
    hemiLight.color.lerp(tempColor, lerpAlpha);
    tempColor.setHex(targetConfig.hemiGround);
    hemiLight.groundColor.lerp(tempColor, lerpAlpha);
    hemiLight.intensity +=
      (targetConfig.hemiIntensity - hemiLight.intensity) * lerpAlpha;
    if (oceanMaterial?.color) {
      tempColor.setHex(targetConfig.oceanHex);
      oceanMaterial.color.lerp(tempColor, lerpAlpha);
    }

    // Update lightweight per-biome particles
    for (const sys of systems) {
      const attr = sys.geo.getAttribute("position");
      const arr = attr.array;
      const count = sys.phases.length;
      if (sys.kind === "snow") {
        for (let i = 0; i < count; i++) {
          let y = arr[i * 3 + 1] - delta * 1.15;
          if (y < sys.minY) y = sys.maxY;
          arr[i * 3 + 1] = y;
          arr[i * 3] += Math.sin(elapsed * 0.9 + sys.phases[i]) * delta * 0.25;
        }
      } else if (sys.kind === "firefly") {
        sys.mat.opacity =
          (currentPreset === "malam" || currentPreset === "sore"
            ? 0.92
            : 0.42) *
          (0.7 + 0.3 * Math.sin(elapsed * 2.1));
        for (let i = 0; i < count; i++) {
          arr[i * 3 + 1] +=
            Math.sin(elapsed * 1.8 + sys.phases[i]) * delta * 0.3;
          arr[i * 3] += Math.cos(elapsed * 0.7 + sys.phases[i]) * delta * 0.16;
        }
      } else if (sys.kind === "crystal") {
        for (let i = 0; i < count; i++) {
          let y = arr[i * 3 + 1] + delta * 0.35;
          if (y > sys.maxY) y = sys.minY;
          arr[i * 3 + 1] = y;
        }
      } else if (sys.kind === "mist") {
        for (let i = 0; i < count; i++) {
          arr[i * 3] += Math.sin(elapsed * 0.4 + sys.phases[i]) * delta * 0.22;
        }
      }
      attr.needsUpdate = true;
    }
  }

  function dispose() {
    for (const sys of systems) {
      sys.geo.dispose();
      sys.mat.dispose();
    }
    softParticleTex?.dispose();
    scene.remove(particleGroup);
    scene.remove(hemiLight);
    scene.remove(sunLight);
    scene.remove(rimLight);
  }

  return {
    setTimePreset,
    getPreset: () => currentPreset,
    update,
    dispose,
  };
}
