/**
 * markers.js - 3D stylized pins, 2-stage LOD overlay labels, compact floating tooltip,
 * player beacon, and multiplayer Socket.IO avatar projections.
 */

import * as THREE from "three";
import {
  REGION_3D_LAYOUT,
  REGION_ORDER,
  normalizeRegionKey,
} from "./mapCatalog.js";

function escapeText(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeAvatarUrl(url) {
  if (!url) return "";
  const s = String(url).trim();
  return /^https?:\/\//i.test(s) || s.startsWith("/") ? s : "";
}

export function createMarkersSystem({
  scene,
  overlayEl,
  getSurfaceHeight,
  onSelectRegion,
  onSelectLocation,
}) {
  const pinGroup = new THREE.Group();
  scene.add(pinGroup);

  const pinGeo = new THREE.OctahedronGeometry(0.32, 0);
  const stemGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.65, 5);
  const ringGeo = new THREE.RingGeometry(0.35, 0.56, 20);

  let catalog = null;
  let focusedRegionId = null;
  let selectedUid = null;
  let hoveredUid = null;
  let categoryFilter = "all";
  let playerRegionId = "desa_sukamaju";
  let playerLocationId = null;
  let multiplayerList = [];

  const pinRecords = [];
  const regionLabelEls = new Map();
  const mpEls = new Map();

  // Compact floating tooltip attached above overlay stacking context
  const tooltipEl = document.createElement("div");
  tooltipEl.className = "adisha3d-tooltip";
  (overlayEl.parentElement || overlayEl).appendChild(tooltipEl);

  const tempVec = new THREE.Vector3();

  function clearPins() {
    for (const rec of pinRecords) {
      pinGroup.remove(rec.group);
      rec.headMat.dispose();
      rec.ringMat.dispose();
      rec.labelEl.remove();
    }
    pinRecords.length = 0;
  }

  function ensureRegionLabels() {
    for (const el of regionLabelEls.values()) el.remove();
    regionLabelEls.clear();

    for (const regionId of REGION_ORDER) {
      const layout = REGION_3D_LAYOUT[regionId];
      const el = document.createElement("button");
      el.type = "button";
      el.className = "adisha3d-region-label";
      el.style.setProperty("--region-color", layout.primaryColor);
      el.innerHTML = `<span class="adisha3d-region-dot"></span><span>${escapeText(layout.name)}</span>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onSelectRegion === "function") onSelectRegion(regionId);
      });
      overlayEl.appendChild(el);
      regionLabelEls.set(regionId, el);
    }
  }

  function renderTooltip(rec) {
    if (!rec) {
      tooltipEl.classList.remove("is-visible");
      return;
    }
    const { entry } = rec;
    const cat = entry.categoryMeta;
    const chips = [];
    if (entry.operatingHours) {
      const start = String(entry.operatingHours.start ?? "00").padStart(2, "0");
      const end = String(entry.operatingHours.end ?? "24").padStart(2, "0");
      chips.push(
        `<span class="adisha3d-tooltip__chip">${start}:00 - ${end}:00</span>`,
      );
    }
    if (entry.roamData?.roamCost != null) {
      chips.push(
        `<span class="adisha3d-tooltip__chip">Roam ${entry.roamData.roamCost} Stamina</span>`,
      );
    }
    if (entry.residentNpcIds?.length) {
      chips.push(
        `<span class="adisha3d-tooltip__chip">${entry.residentNpcIds.length} NPC</span>`,
      );
    }

    tooltipEl.innerHTML = `
      <div class="adisha3d-tooltip__top">
        <span class="adisha3d-tooltip__cat" style="background:${cat.color}28;color:${cat.color};">${escapeText(cat.label)}</span>
        <button type="button" class="adisha3d-tooltip__close" aria-label="Tutup tooltip">&times;</button>
      </div>
      <div class="adisha3d-tooltip__title">${escapeText(entry.name)}</div>
      <div class="adisha3d-tooltip__region">${escapeText(entry.regionName)}</div>
      ${chips.length ? `<div class="adisha3d-tooltip__meta">${chips.join("")}</div>` : ""}
      <div class="adisha3d-tooltip__hint">Detail &amp; aksi tersedia di panel samping</div>
    `;
    const closeBtn = tooltipEl.querySelector(".adisha3d-tooltip__close");
    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectedUid = null;
        tooltipEl.classList.remove("is-visible");
      });
    }
    tooltipEl.classList.add("is-visible");
  }

  function setCatalog(nextCatalog) {
    catalog = nextCatalog;
    clearPins();
    ensureRegionLabels();
    if (!catalog?.entries) return;

    const stemMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.4,
      metalness: 0.35,
    });

    for (const entry of catalog.entries) {
      const surfaceY = getSurfaceHeight(entry.regionId);
      const group = new THREE.Group();
      group.position.set(entry.position.x, surfaceY, entry.position.z);

      const headMat = new THREE.MeshStandardMaterial({
        color: entry.categoryMeta.color,
        emissive: entry.categoryMeta.color,
        emissiveIntensity: 0.25,
        roughness: 0.28,
        metalness: 0.2,
      });
      const head = new THREE.Mesh(pinGeo, headMat);
      head.position.y = 0.88;
      head.scale.y = 1.25;
      head.userData = { kind: "pin", uid: entry.uid };
      group.add(head);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.34;
      group.add(stem);

      const ringMat = new THREE.MeshBasicMaterial({
        color: entry.categoryMeta.color,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      group.add(ring);

      const labelEl = document.createElement("button");
      labelEl.type = "button";
      labelEl.className = "adisha3d-pin-label";
      labelEl.style.setProperty("--pin-color", entry.categoryMeta.color);
      labelEl.innerHTML = `<i class="fa-solid ${entry.categoryMeta.icon} adisha3d-pin-icon"></i><span class="adisha3d-pin-text">${escapeText(entry.name)}</span>`;
      labelEl.addEventListener("click", (e) => {
        e.stopPropagation();
        selectPin(entry.uid, true);
      });
      overlayEl.appendChild(labelEl);

      pinGroup.add(group);
      pinRecords.push({
        entry,
        group,
        head,
        headMat,
        ring,
        ringMat,
        labelEl,
        baseY: surfaceY,
      });
    }
  }

  function selectPin(uid, triggerCallback = false) {
    selectedUid = uid;
    const rec = pinRecords.find((r) => r.entry.uid === uid) || null;
    renderTooltip(rec);
    if (rec && triggerCallback && typeof onSelectLocation === "function") {
      onSelectLocation(rec.entry);
    }
    return rec;
  }

  function setFocusedRegion(regionId) {
    focusedRegionId = regionId ? normalizeRegionKey(regionId) : null;
    if (!regionId) {
      selectedUid = null;
      tooltipEl.classList.remove("is-visible");
    }
  }

  function setCategoryFilter(cat) {
    categoryFilter = cat || "all";
  }

  function setHoveredPin(uid) {
    hoveredUid = uid || null;
  }

  function setPlayerLocation(regionId, locationId) {
    playerRegionId = normalizeRegionKey(regionId);
    playerLocationId = locationId || null;
  }

  function setMultiplayerAvatars(list) {
    multiplayerList = Array.isArray(list) ? list : [];
    const alive = new Set();
    for (const item of multiplayerList) {
      const id = String(item.userId || item.id || "");
      if (!id) continue;
      alive.add(id);
      if (!mpEls.has(id)) {
        const el = document.createElement("div");
        el.className = "adisha3d-mp-avatar";
        el.title = `${item.username || "Petualang"} (Online)`;
        const av = safeAvatarUrl(item.avatar);
        if (av) {
          const img = document.createElement("img");
          img.src = av;
          img.alt = "";
          el.appendChild(img);
        } else {
          el.innerHTML = '<i class="fa-solid fa-user"></i>';
        }
        overlayEl.appendChild(el);
        mpEls.set(id, el);
      }
    }
    for (const [id, el] of mpEls.entries()) {
      if (!alive.has(id)) {
        el.remove();
        mpEls.delete(id);
      }
    }
  }

  function getRaycastTargets() {
    return pinRecords.filter((r) => r.group.visible).map((r) => r.head);
  }

  function projectToScreen(x, y, z, camera, width, height) {
    tempVec.set(x, y, z).project(camera);
    const inFront = tempVec.z >= -1 && tempVec.z <= 1;
    return {
      x: (tempVec.x * 0.5 + 0.5) * width,
      y: (-tempVec.y * 0.5 + 0.5) * height,
      visible:
        inFront &&
        tempVec.x >= -1.1 &&
        tempVec.x <= 1.1 &&
        tempVec.y >= -1.1 &&
        tempVec.y <= 1.1,
    };
  }

  function updateProjections(camera, width, height, elapsed, cameraDistance) {
    const isDetailMode = Boolean(focusedRegionId) || cameraDistance <= 25;

    // 1. Update 7 region crests with safe viewport clamping (never clipped)
    for (const regionId of REGION_ORDER) {
      const el = regionLabelEls.get(regionId);
      if (!el) continue;
      const layout = REGION_3D_LAYOUT[regionId];
      const pos = projectToScreen(
        layout.center[0],
        layout.height + (isDetailMode ? 4.2 : 3.2),
        layout.center[1],
        camera,
        width,
        height,
      );
      const isPlayerHere = regionId === playerRegionId;
      el.classList.toggle("is-player-here", isPlayerHere);

      const shouldHide =
        !pos.visible ||
        (Boolean(focusedRegionId) && focusedRegionId === regionId);
      el.classList.toggle("is-dimmed", shouldHide);
      if (!shouldHide) {
        const padX = Math.min(96, Math.max(62, layout.name.length * 4.2 + 28));
        const clampedX = Math.max(padX, Math.min(width - padX, pos.x));
        const clampedY = Math.max(68, Math.min(height - 38, pos.y));
        el.style.left = `${clampedX}px`;
        el.style.top = `${clampedY}px`;
        let tag = el.querySelector(".adisha3d-region-player-tag");
        if (isPlayerHere && !tag) {
          tag = document.createElement("span");
          tag.className = "adisha3d-region-player-tag";
          tag.textContent = "Anda";
          el.appendChild(tag);
        } else if (!isPlayerHere && tag) {
          tag.remove();
        }
      }
    }

    // 2. Update sub-location 3D pins + priority collision culling for labels
    let activeRec = null;
    const visibleCandidates = [];

    for (const rec of pinRecords) {
      const { entry } = rec;
      const matchesCat =
        categoryFilter === "all" || entry.categoryKey === categoryFilter;
      const matchesRegion =
        !focusedRegionId || entry.regionId === focusedRegionId;
      const showPin = matchesCat && (isDetailMode ? matchesRegion : false);

      rec.group.visible = showPin;
      if (!showPin) {
        rec.labelEl.classList.add("is-dimmed");
        continue;
      }

      const isActive = entry.uid === selectedUid;
      const isHovered = entry.uid === hoveredUid;
      const isPlayerPin =
        entry.regionId === playerRegionId &&
        Boolean(playerLocationId) &&
        entry.locationId === playerLocationId;

      if (isActive) activeRec = rec;

      const bob = Math.sin(elapsed * 2.8 + rec.entry.position.x) * 0.08;
      rec.head.position.y = 0.88 + bob + (isActive || isHovered ? 0.24 : 0);
      rec.head.rotation.y = elapsed * (isActive ? 2.1 : 0.8);
      rec.headMat.emissiveIntensity = isActive ? 0.95 : isHovered ? 0.65 : 0.28;
      const pulse = 1 + Math.sin(elapsed * 3.5) * 0.2;
      rec.ring.scale.setScalar(
        isActive ? pulse * 1.45 : isPlayerPin ? pulse * 1.25 : 1,
      );
      rec.ringMat.opacity = isActive ? 0.9 : isPlayerPin ? 0.78 : 0.38;

      const scr = projectToScreen(
        entry.position.x,
        rec.baseY + 1.45,
        entry.position.z,
        camera,
        width,
        height,
      );
      rec.labelEl.classList.toggle("is-dimmed", !scr.visible);
      rec.labelEl.classList.toggle("is-active", isActive);
      rec.labelEl.classList.toggle("is-player-here", isPlayerPin);
      if (scr.visible) {
        const clampedX = Math.max(24, Math.min(width - 24, scr.x));
        const clampedY = Math.max(66, Math.min(height - 34, scr.y));
        rec.labelEl.style.left = `${clampedX}px`;
        rec.labelEl.style.top = `${clampedY}px`;
        const camDist = camera.position.distanceTo(rec.group.position);
        const priority = isActive ? 0 : isHovered ? 1 : isPlayerPin ? 2 : 3;
        visibleCandidates.push({
          rec,
          x: clampedX,
          y: clampedY,
          priority,
          camDist,
          estWidth: Math.min(200, Math.max(76, entry.name.length * 6.4 + 28)),
        });
      }
    }

    // Sort highest priority first, then closest to camera
    visibleCandidates.sort((a, b) =>
      a.priority !== b.priority
        ? a.priority - b.priority
        : a.camDist - b.camDist,
    );

    const placedRects = [];
    const margin = 12;
    const labelH = 26;
    for (const c of visibleCandidates) {
      const halfW = c.estWidth * 0.5;
      const rect = {
        x1: c.x - halfW - margin,
        y1: c.y - labelH - margin,
        x2: c.x + halfW + margin,
        y2: c.y + margin,
      };
      const mustShowFull = c.priority <= 1; // active or hovered always expanded
      const collides =
        !mustShowFull &&
        placedRects.some(
          (p) =>
            rect.x1 < p.x2 &&
            rect.x2 > p.x1 &&
            rect.y1 < p.y2 &&
            rect.y2 > p.y1,
        );
      c.rec.labelEl.classList.toggle("is-compact", collides);
      if (!collides) {
        placedRects.push(rect);
      } else {
        placedRects.push({
          x1: c.x - 14,
          y1: c.y - 26,
          x2: c.x + 14,
          y2: c.y + 4,
        });
      }
    }

    // 3. Position compact floating tooltip (auto-flip below pin if near top HUD)
    if (activeRec && selectedUid) {
      const tipPos = projectToScreen(
        activeRec.entry.position.x,
        activeRec.baseY + 1.65,
        activeRec.entry.position.z,
        camera,
        width,
        height,
      );
      if (tipPos.visible) {
        const flipBelow = tipPos.y < 245;
        tooltipEl.classList.toggle("is-flipped-below", flipBelow);
        tooltipEl.style.left = `${Math.max(130, Math.min(width - 130, tipPos.x))}px`;
        tooltipEl.style.top = flipBelow
          ? `${Math.max(66, Math.min(height - 155, tipPos.y))}px`
          : `${Math.max(210, Math.min(height - 40, tipPos.y))}px`;
        tooltipEl.classList.add("is-visible");
      } else {
        tooltipEl.classList.remove("is-visible");
      }
    } else {
      tooltipEl.classList.remove("is-visible");
    }

    // 4. Project multiplayer avatars around their region
    for (const item of multiplayerList) {
      const id = String(item.userId || item.id || "");
      const el = mpEls.get(id);
      if (!el) continue;
      const regKey = normalizeRegionKey(item.location || playerRegionId);
      const layout = REGION_3D_LAYOUT[regKey];
      if (!layout) {
        el.style.display = "none";
        continue;
      }
      const ox = ((Number(item.x ?? 50) - 50) / 50) * (layout.radius * 0.55);
      const oz = ((Number(item.y ?? 50) - 50) / 50) * (layout.radius * 0.55);
      const mpPos = projectToScreen(
        layout.center[0] + ox,
        layout.height + 1.6,
        layout.center[1] + oz,
        camera,
        width,
        height,
      );
      el.style.display = mpPos.visible ? "flex" : "none";
      if (mpPos.visible) {
        el.style.left = `${mpPos.x}px`;
        el.style.top = `${mpPos.y}px`;
      }
    }
  }

  function findEntryByLocation(regionId, locationId) {
    const canonical = normalizeRegionKey(regionId);
    return (
      pinRecords.find(
        (r) =>
          r.entry.regionId === canonical &&
          (r.entry.locationId === locationId || r.entry.poiId === locationId),
      )?.entry || null
    );
  }

  function dispose() {
    clearPins();
    for (const el of regionLabelEls.values()) el.remove();
    regionLabelEls.clear();
    for (const el of mpEls.values()) el.remove();
    mpEls.clear();
    tooltipEl.remove();
    pinGeo.dispose();
    stemGeo.dispose();
    ringGeo.dispose();
    scene.remove(pinGroup);
  }

  return {
    setCatalog,
    selectPin,
    setFocusedRegion,
    setCategoryFilter,
    setHoveredPin,
    setPlayerLocation,
    setMultiplayerAvatars,
    getRaycastTargets,
    findEntryByLocation,
    updateProjections,
    dispose,
  };
}
