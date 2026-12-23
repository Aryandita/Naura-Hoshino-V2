/**
 * landmarkLoader.js - Full-island Blender 4.2 .glb diorama loader for AdishaMap3D.
 * Mounts all 7 uniform sculpted islands at exact 1:1 scale and origin (0, 0, 0)
 * so Blender shore roads align pixel-perfectly with Three.js shore-to-shore bridges.
 * Wires emissive Glow_* materials and live node animations (windmill, boat, cars, lighthouse beam).
 */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import gsap from "gsap";

const ISLAND_FILES = Object.freeze({
  desa_sukamaju: "/assets/maps/adisha_3d/island_desa_sukamaju.glb",
  hutan_dha_mhai: "/assets/maps/adisha_3d/island_hutan_dha_mhai.glb",
  kota_pratama: "/assets/maps/adisha_3d/island_kota_pratama.glb",
  desa_lauh_than: "/assets/maps/adisha_3d/island_desa_lauh_than.glb",
  desa_khulkhas: "/assets/maps/adisha_3d/island_desa_khulkhas.glb",
  kampus_draken: "/assets/maps/adisha_3d/island_kampus_draken.glb",
  tambang_raksasa: "/assets/maps/adisha_3d/island_tambang_raksasa.glb",
});

export function loadHybridLandmarks({ continent, isMobile = false } = {}) {
  const loader = new GLTFLoader();
  const loadedWrappers = [];
  const activeMixers = [];
  const extraDisposables = [];
  let cancelled = false;

  const entries = Object.entries(ISLAND_FILES);
  const promises = entries.map(async ([regionId, url]) => {
    const island = continent?.regionIslands?.[regionId];
    if (!island) return null;

    try {
      const gltf = await loader.loadAsync(url);
      if (cancelled) {
        disposeTree(gltf.scene);
        return null;
      }

      const model = gltf.scene;
      // Collect nodes driven by embedded GLB animations so JS does not double-animate them
      const animatedNodeNames = new Set();
      if (Array.isArray(gltf.animations) && gltf.animations.length > 0) {
        for (const clip of gltf.animations) {
          for (const track of clip.tracks || []) {
            const targetName = String(track.name || "").split(".")[0];
            if (targetName) animatedNodeNames.add(targetName);
          }
        }

        const mixer = new THREE.AnimationMixer(model);
        for (const clip of gltf.animations) {
          const action = mixer.clipAction(clip);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.play();
        }
        activeMixers.push({ mixer, model });

        let lastElapsed = null;
        continent.registerAnimator?.((elapsed) => {
          const dt =
            lastElapsed === null
              ? 0
              : Math.min(0.1, Math.max(0, elapsed - lastElapsed));
          lastElapsed = elapsed;
          if (dt > 0) mixer.update(dt);
        });
      }

      // Preserve exact 1:1 Blender coordinates & origins for shore-to-bridge alignment
      model.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = !isMobile;
          node.receiveShadow = !isMobile;
          node.userData = { kind: "region", regionId };
          const mats = Array.isArray(node.material)
            ? node.material
            : [node.material];
          for (const mat of mats) {
            if (!mat) continue;
            const isGlow =
              String(mat.name || "").startsWith("Glow_") ||
              (mat.emissive &&
                (mat.emissive.r > 0 ||
                  mat.emissive.g > 0 ||
                  mat.emissive.b > 0));
            if (
              isGlow &&
              typeof continent.registerNightMaterial === "function"
            ) {
              continent.registerNightMaterial(mat);
            }
          }
        }

        // Fallback JS animations only for nodes not already driven by embedded GLB clips
        if (
          node.name === "Anim_WindmillBlades" &&
          !animatedNodeNames.has(node.name)
        ) {
          continent.registerAnimator?.((elapsed) => {
            node.rotation.z = elapsed * 0.95;
          });
        } else if (
          node.name === "Anim_Sailboat" &&
          !animatedNodeNames.has(node.name)
        ) {
          const baseY = node.position.y;
          continent.registerAnimator?.((elapsed) => {
            node.position.y = baseY + Math.sin(elapsed * 1.9) * 0.065;
            node.rotation.z = Math.sin(elapsed * 1.4) * 0.055;
          });
        } else if (
          node.name.startsWith("Anim_CityCar_") &&
          !animatedNodeNames.has(node.name)
        ) {
          const radius = 2.05;
          const phase = Math.atan2(node.position.z, node.position.x);
          const baseY = node.position.y;
          continent.registerAnimator?.((elapsed) => {
            const a = elapsed * 0.65 + phase;
            node.position.x = Math.cos(a) * radius;
            node.position.z = Math.sin(a) * radius;
            node.position.y = baseY;
            node.rotation.y = -a;
          });
        } else if (node.name === "Anchor_LighthouseLantern") {
          const beamPivot = new THREE.Group();
          const coneGeo = new THREE.ConeGeometry(1.1, 3.6, 12, 1, true);
          const coneMat = new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0.18,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const cone = new THREE.Mesh(coneGeo, coneMat);
          cone.rotation.z = Math.PI / 2;
          cone.position.x = 1.8;
          beamPivot.add(cone);
          node.add(beamPivot);
          extraDisposables.push(coneGeo, coneMat);

          if (!animatedNodeNames.has(node.name)) {
            continent.registerAnimator?.((elapsed) => {
              beamPivot.rotation.y = elapsed * 0.65;
            });
          }
        }
      });

      const wrapper = new THREE.Group();
      wrapper.position.set(0, 0, 0);
      wrapper.scale.set(1, 0.01, 1);
      wrapper.add(model);

      // Hide fallback shell once full-island diorama mounts cleanly
      if (island.proceduralShell) {
        island.proceduralShell.visible = false;
      }
      island.group.add(wrapper);
      loadedWrappers.push(wrapper);

      gsap.to(wrapper.scale, {
        y: 1,
        duration: 0.45,
        ease: "back.out(1.15)",
      });

      return { regionId, url };
    } catch (err) {
      console.warn(
        `[AdishaMap3D] Fallback ke shell dasar untuk ${regionId}:`,
        err?.message || err,
      );
      return null;
    }
  });

  Promise.allSettled(promises);

  function disposeTree(root) {
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          m.map?.dispose?.();
          m.normalMap?.dispose?.();
          m.roughnessMap?.dispose?.();
          m.metalnessMap?.dispose?.();
          m.emissiveMap?.dispose?.();
          m.dispose?.();
        }
      }
    });
  }

  function dispose() {
    cancelled = true;
    continent?.clearAnimators?.();
    for (const { mixer, model } of activeMixers) {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    }
    activeMixers.length = 0;
    for (const d of extraDisposables) d?.dispose?.();
    extraDisposables.length = 0;
    for (const wrapper of loadedWrappers) {
      gsap.killTweensOf(wrapper.scale);
      disposeTree(wrapper);
      wrapper.parent?.remove(wrapper);
    }
    loadedWrappers.length = 0;
  }

  return {
    loadedGroups: loadedWrappers,
    dispose,
  };
}
