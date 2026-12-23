/**
 * biomeBuilder.js - Ocean, shore-to-shore architectural bridges, click colliders,
 * and lightweight fallback shells for the 7 full-island Blender 4.2 .glb dioramas.
 */

import * as THREE from "three";
import {
  REGION_3D_LAYOUT,
  REGION_ORDER,
  REGION_ROUTES,
  computeBridgeSpan,
} from "./mapCatalog.js";

function pbrMat(color, roughness = 0.72, metalness = 0.08, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
    ...extra,
  });
}

function makeIslandBase(layout, fallbackTopColor, fallbackCliffColor) {
  const group = new THREE.Group();
  group.position.set(layout.center[0], 0, layout.center[1]);

  // Shallow turquoise foam ring around each island
  const foam = new THREE.Mesh(
    new THREE.RingGeometry(layout.radius * 0.98, layout.radius * 1.18, 36),
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.03;
  group.add(foam);

  // Highlight ring shown when region is focused
  const focusRing = new THREE.Mesh(
    new THREE.RingGeometry(layout.radius * 1.04, layout.radius * 1.22, 36),
    new THREE.MeshBasicMaterial({
      color: layout.primaryColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  focusRing.rotation.x = -Math.PI / 2;
  focusRing.position.y = 0.06;
  group.add(focusRing);

  // Invisible raycast picking cylinder (O(1) click selection regardless of GLB load state)
  const collider = new THREE.Mesh(
    new THREE.CylinderGeometry(
      layout.radius * 0.98,
      layout.radius * 1.06,
      layout.height + 0.85,
      16,
    ),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  collider.position.y = (layout.height - 0.15) * 0.5;
  collider.userData = { kind: "region", regionId: layout.id };
  group.add(collider);

  // Lightweight fallback shell shown only while GLB loads or if a GLB fails
  const proceduralShell = new THREE.Group();
  const cliff = new THREE.Mesh(
    new THREE.CylinderGeometry(
      layout.radius * 0.97,
      layout.radius * 1.07,
      layout.height + 0.65,
      16,
    ),
    pbrMat(fallbackCliffColor, 0.9, 0.04),
  );
  cliff.position.y = (layout.height - 0.65) * 0.5;
  cliff.receiveShadow = true;
  proceduralShell.add(cliff);

  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(
      layout.radius * 0.91,
      layout.radius * 0.95,
      0.24,
      16,
    ),
    pbrMat(fallbackTopColor, 0.82, 0.05),
  );
  top.position.y = layout.height + 0.05;
  top.receiveShadow = true;
  proceduralShell.add(top);
  group.add(proceduralShell);

  return {
    group,
    collider,
    proceduralShell,
    foam,
    focusRing,
    surfaceY: layout.height + 0.17,
  };
}

function buildArchitecturalBridge(rootGroup, fromLayout, toLayout, nightMats) {
  const isModern =
    fromLayout.id === "kota_pratama" || toLayout.id === "kota_pratama";
  const span = computeBridgeSpan(fromLayout, toLayout);

  const a = new THREE.Vector3(span.start.x, span.start.y, span.start.z);
  const b = new THREE.Vector3(span.end.x, span.end.y, span.end.z);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = Math.max(a.y, b.y) + (isModern ? 0.52 : 0.34);

  const curve = new THREE.CatmullRomCurve3([a, mid, b]);
  const segments = 10;

  const deckMat = pbrMat(
    isModern ? 0x334155 : 0x9b6b43,
    isModern ? 0.62 : 0.84,
    isModern ? 0.28 : 0.05,
  );
  const railMat = pbrMat(
    isModern ? 0xdbeafe : 0x6b3e1f,
    isModern ? 0.52 : 0.8,
    isModern ? 0.38 : 0.06,
  );
  const pierMat = pbrMat(isModern ? 0x64748b : 0x57534e, 0.84, 0.1);
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  nightMats.push(lanternMat);

  // Firm shore abutment piers seated at exact bridge start/end edges
  for (const pt of [a, b]) {
    const abutH = Math.max(0.6, pt.y + 0.5);
    const abut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.52, abutH, 8),
      pierMat,
    );
    abut.position.set(pt.x, pt.y - abutH * 0.5 - 0.02, pt.z);
    abut.castShadow = true;
    abut.receiveShadow = true;
    rootGroup.add(abut);
  }

  for (let i = 0; i < segments; i++) {
    const p0 = curve.getPoint(i / segments);
    const p1 = curve.getPoint((i + 1) / segments);
    const center = p0.clone().add(p1).multiplyScalar(0.5);
    const segLen = p1.distanceTo(p0) + 0.04;

    const segGroup = new THREE.Group();
    segGroup.position.copy(center);
    segGroup.lookAt(p1);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(isModern ? 0.96 : 0.82, 0.14, segLen),
      deckMat,
    );
    deck.castShadow = true;
    deck.receiveShadow = true;
    segGroup.add(deck);

    const railX = isModern ? 0.45 : 0.38;
    [-railX, railX].forEach((rx) => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.22, segLen),
        railMat,
      );
      rail.position.set(rx, 0.15, 0);
      segGroup.add(rail);
    });

    rootGroup.add(segGroup);

    // Mid-water support pier and warm lantern
    if (i === Math.floor(segments / 2) - 1) {
      const pierH = Math.max(0.6, center.y + 0.45);
      const pier = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.22, pierH, 8),
        pierMat,
      );
      pier.position.set(center.x, center.y - pierH * 0.5, center.z);
      rootGroup.add(pier);

      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 6),
        lanternMat,
      );
      lamp.position.set(center.x, center.y + 0.34, center.z);
      rootGroup.add(lamp);
    }
  }

  // Cable-stayed steel pylons on modern Kota Pratama routes, seated over open water
  if (isModern && span.waterSpan >= 1.6) {
    const cableMat = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.72,
    });
    const pylonH = Math.min(2.1, Math.max(1.45, span.waterSpan * 0.46));
    for (const t of [0.32, 0.68]) {
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const perp = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

      [-0.46, 0.46].forEach((side) => {
        const pylon = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, pylonH, 0.12),
          railMat,
        );
        const topPos = p.clone().addScaledVector(perp, side);
        pylon.position.set(topPos.x, p.y + pylonH * 0.5, topPos.z);
        pylon.castShadow = true;
        rootGroup.add(pylon);

        const topVec = new THREE.Vector3(
          topPos.x,
          p.y + pylonH - 0.08,
          topPos.z,
        );
        [-0.22, 0.22].forEach((dt) => {
          const anchor = curve.getPoint(Math.max(0.04, Math.min(0.96, t + dt)));
          anchor.addScaledVector(perp, side * 0.94);
          const geo = new THREE.BufferGeometry().setFromPoints([
            topVec,
            anchor,
          ]);
          rootGroup.add(new THREE.Line(geo, cableMat));
        });
      });
    }
  }
}

export function buildContinentScene(scene) {
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const nightMats = [];
  const animated = [];
  const regionMeshes = [];
  const regionIslands = {};

  // Animated stylized ocean plane
  const oceanGeo = new THREE.PlaneGeometry(150, 150, 30, 30);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
  for (let i = 0; i < oceanGeo.attributes.position.count; i++) {
    oceanBaseY[i] = oceanGeo.attributes.position.getY(i);
  }
  const oceanMaterial = new THREE.MeshStandardMaterial({
    color: 0x1778b5,
    roughness: 0.28,
    metalness: 0.14,
    flatShading: true,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMaterial);
  oceanMesh.receiveShadow = true;
  rootGroup.add(oceanMesh);

  // Build 7 island bases with invisible raycast colliders & fallback shells
  const fallbackPalettes = {
    desa_sukamaju: [0x22c55e, 0x78553a],
    hutan_dha_mhai: [0x15803d, 0x3b2f4a],
    kota_pratama: [0x94a3b8, 0x334155],
    desa_lauh_than: [0xfde68a, 0x92400e],
    desa_khulkhas: [0xe2e8f0, 0x475569],
    kampus_draken: [0x6ee7b7, 0x4c1d95],
    tambang_raksasa: [0x57534e, 0x292524],
  };

  for (const regionId of REGION_ORDER) {
    const layout = REGION_3D_LAYOUT[regionId];
    const [topColor, cliffColor] = fallbackPalettes[regionId];
    const island = makeIslandBase(layout, topColor, cliffColor);
    rootGroup.add(island.group);
    regionIslands[regionId] = island;
    regionMeshes.push(island.collider);
  }

  // Build exact shore-to-shore architectural bridges
  for (const [fromId, toId] of REGION_ROUTES) {
    const a = REGION_3D_LAYOUT[fromId];
    const b = REGION_3D_LAYOUT[toId];
    if (a && b) buildArchitecturalBridge(rootGroup, a, b, nightMats);
  }

  let lastNightEmissive = 0.12;
  function setNightEmissive(intensity) {
    lastNightEmissive = Math.max(0.12, intensity);
    for (const mat of nightMats) {
      mat.emissiveIntensity = lastNightEmissive;
    }
  }

  function registerNightMaterial(mat) {
    if (!mat || nightMats.includes(mat)) return;
    nightMats.push(mat);
    mat.emissiveIntensity = lastNightEmissive;
  }

  function registerAnimator(fn) {
    if (typeof fn === "function") animated.push(fn);
  }

  function clearAnimators() {
    animated.length = 0;
  }

  function setHighlightedRegion(regionId) {
    for (const id of REGION_ORDER) {
      const island = regionIslands[id];
      if (!island) continue;
      island.focusRing.material.opacity = id === regionId ? 0.65 : 0.0;
    }
  }

  function getSurfaceHeight(regionId) {
    return regionIslands[regionId]?.surfaceY ?? 1.0;
  }

  function update(elapsed) {
    const posAttr = oceanGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(
        i,
        oceanBaseY[i] +
          Math.sin(x * 0.22 + elapsed * 1.1) * 0.1 +
          Math.cos(z * 0.2 + elapsed * 0.85) * 0.08,
      );
    }
    posAttr.needsUpdate = true;
    for (const fn of animated) fn(elapsed);
  }

  function dispose() {
    animated.length = 0;
    rootGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    scene.remove(rootGroup);
  }

  return {
    rootGroup,
    oceanMaterial,
    regionMeshes,
    regionIslands,
    setNightEmissive,
    registerNightMaterial,
    registerAnimator,
    clearAnimators,
    setHighlightedRegion,
    getSurfaceHeight,
    update,
    dispose,
  };
}
