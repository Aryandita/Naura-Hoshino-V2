/**
 * cameraRig.js - PerspectiveCamera, OrbitControls, idle auto-orbit, and smooth GSAP fly-to.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import gsap from "gsap";
import { REGION_3D_LAYOUT } from "./mapCatalog.js";

const OVERVIEW_POS = { x: 0, y: 31, z: 42 };
const OVERVIEW_TARGET = { x: 0, y: 0.5, z: 1.0 };
const IDLE_RESUME_MS = 15000;

export function createCameraRig(canvas, { onCameraChange } = {}) {
  const rect = canvas.getBoundingClientRect();
  const aspect = Math.max(0.5, (rect.width || 800) / (rect.height || 540));
  const camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 220);
  camera.position.set(OVERVIEW_POS.x, OVERVIEW_POS.y, OVERVIEW_POS.z);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(OVERVIEW_TARGET.x, OVERVIEW_TARGET.y, OVERVIEW_TARGET.z);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.minDistance = 7.2;
  controls.maxDistance = 66;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = 1.24;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.38;

  let userAutoOrbitEnabled = true;
  let inOverviewMode = true;
  let idleTimer = null;
  let activeTweens = [];

  function stopTweens() {
    for (const tw of activeTweens) tw.kill();
    activeTweens = [];
  }

  function scheduleIdleResume() {
    if (idleTimer) clearTimeout(idleTimer);
    if (!userAutoOrbitEnabled || !inOverviewMode) {
      controls.autoRotate = false;
      return;
    }
    controls.autoRotate = false;
    idleTimer = setTimeout(() => {
      if (userAutoOrbitEnabled && inOverviewMode) {
        controls.autoRotate = true;
      }
    }, IDLE_RESUME_MS);
  }

  function handleUserStart() {
    stopTweens();
    scheduleIdleResume();
  }

  controls.addEventListener("start", handleUserStart);
  if (typeof onCameraChange === "function") {
    controls.addEventListener("change", onCameraChange);
  }

  function tweenCamera(targetPos, lookAtPos, duration = 0.9) {
    stopTweens();
    controls.autoRotate = false;
    activeTweens.push(
      gsap.to(camera.position, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration,
        ease: "power3.inOut",
        onUpdate: () => controls.update(),
      }),
      gsap.to(controls.target, {
        x: lookAtPos.x,
        y: lookAtPos.y,
        z: lookAtPos.z,
        duration,
        ease: "power3.inOut",
      }),
    );
  }

  function flyToOverview(duration = 0.9) {
    inOverviewMode = true;
    tweenCamera(OVERVIEW_POS, OVERVIEW_TARGET, duration);
    if (userAutoOrbitEnabled) {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (userAutoOrbitEnabled && inOverviewMode) {
          controls.autoRotate = true;
        }
      }, 1200);
    }
  }

  function flyToRegion(regionId, duration = 0.9) {
    const layout = REGION_3D_LAYOUT[regionId];
    if (!layout) {
      flyToOverview(duration);
      return;
    }
    inOverviewMode = false;
    if (idleTimer) clearTimeout(idleTimer);
    const [cx, cz] = layout.center;
    const [ox, oy, oz] = layout.cameraOffset;
    tweenCamera(
      { x: cx + ox, y: layout.height + oy, z: cz + oz },
      { x: cx, y: layout.height + 0.3, z: cz },
      duration,
    );
  }

  function flyToPoint(x, y, z, distance = 9.0, duration = 0.85) {
    inOverviewMode = false;
    if (idleTimer) clearTimeout(idleTimer);
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 0.01) dir.set(0.4, 0.75, 1);
    dir.normalize();
    dir.y = Math.max(0.55, Math.min(0.85, dir.y));
    dir.normalize();
    tweenCamera(
      {
        x: x + dir.x * distance,
        y: Math.max(4.5, y + dir.y * distance),
        z: z + dir.z * distance,
      },
      { x, y: y + 0.2, z },
      duration,
    );
  }

  function zoomByFactor(factor) {
    stopTweens();
    scheduleIdleResume();
    const offset = camera.position.clone().sub(controls.target);
    const nextLen = Math.min(
      controls.maxDistance,
      Math.max(controls.minDistance, offset.length() * factor),
    );
    offset.normalize().multiplyScalar(nextLen);
    gsap.to(camera.position, {
      x: controls.target.x + offset.x,
      y: controls.target.y + offset.y,
      z: controls.target.z + offset.z,
      duration: 0.35,
      ease: "power2.out",
    });
  }

  function setAutoOrbit(enabled) {
    userAutoOrbitEnabled = Boolean(enabled);
    if (!userAutoOrbitEnabled) {
      if (idleTimer) clearTimeout(idleTimer);
      controls.autoRotate = false;
    } else if (inOverviewMode) {
      controls.autoRotate = true;
    }
  }

  function update() {
    // Softly clamp pan target inside continent envelope
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -22, 22);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -18, 20);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0, 4);
    controls.update();
  }

  function getDistance() {
    return camera.position.distanceTo(controls.target);
  }

  function resize(width, height) {
    camera.aspect = Math.max(0.5, width / Math.max(1, height));
    camera.updateProjectionMatrix();
  }

  function dispose() {
    stopTweens();
    if (idleTimer) clearTimeout(idleTimer);
    controls.removeEventListener("start", handleUserStart);
    if (typeof onCameraChange === "function") {
      controls.removeEventListener("change", onCameraChange);
    }
    controls.dispose();
  }

  return {
    camera,
    controls,
    flyToOverview,
    flyToRegion,
    flyToPoint,
    zoomByFactor,
    setAutoOrbit,
    isAutoOrbitEnabled: () => userAutoOrbitEnabled,
    getDistance,
    update,
    resize,
    dispose,
  };
}
