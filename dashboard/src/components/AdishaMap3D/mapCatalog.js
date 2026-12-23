/**
 * mapCatalog.js - Pure data & spatial layout catalog for AdishaMap3D.
 * Zero Three.js dependency so it can be unit-tested directly under Node.js.
 */

export const CATEGORY_META = Object.freeze({
  all: { label: "Semua", color: "#94a3b8", icon: "fa-layer-group" },
  work: { label: "Kerja & Karier", color: "#38bdf8", icon: "fa-briefcase" },
  shop: { label: "Toko & Niaga", color: "#fbbf24", icon: "fa-shop" },
  quest_npc: { label: "Misi & NPC", color: "#a855f7", icon: "fa-landmark" },
  danger_nature: {
    label: "Bahaya & Alam",
    color: "#34d399",
    icon: "fa-mountain",
  },
});

export const REGION_ORDER = Object.freeze([
  "desa_sukamaju",
  "hutan_dha_mhai",
  "kota_pratama",
  "desa_lauh_than",
  "desa_khulkhas",
  "kampus_draken",
  "tambang_raksasa",
]);

export const REGION_3D_LAYOUT = Object.freeze({
  desa_sukamaju: {
    id: "desa_sukamaju",
    name: "Desa Sukamaju",
    biome: "village",
    center: [-12, 6.5],
    radius: 5.8,
    height: 1.05,
    primaryColor: "#10b981",
    accentColor: "#34d399",
    currencyCode: "SC",
    cameraOffset: [-4.5, 9.5, 11.5],
  },
  hutan_dha_mhai: {
    id: "hutan_dha_mhai",
    name: "Hutan Dha Mhai",
    biome: "forest",
    center: [-12.5, -7.2],
    radius: 5.5,
    height: 1.15,
    primaryColor: "#a855f7",
    accentColor: "#2dd4bf",
    currencyCode: "SC",
    cameraOffset: [-5.5, 10.2, 10.5],
  },
  kota_pratama: {
    id: "kota_pratama",
    name: "Kota Pratama",
    biome: "city",
    center: [0, -0.4],
    radius: 6.4,
    height: 0.95,
    primaryColor: "#38bdf8",
    accentColor: "#7dd3fc",
    currencyCode: "PD",
    cameraOffset: [0, 10.5, 12.2],
  },
  desa_lauh_than: {
    id: "desa_lauh_than",
    name: "Desa Lauh Than",
    biome: "coast",
    center: [-0.2, 12.0],
    radius: 5.2,
    height: 0.55,
    primaryColor: "#0ea5e9",
    accentColor: "#fcd34d",
    currencyCode: "SC",
    cameraOffset: [0.5, 8.2, 10.8],
  },
  desa_khulkhas: {
    id: "desa_khulkhas",
    name: "Desa Khul'Khas",
    biome: "snow",
    center: [13.2, -9.2],
    radius: 5.4,
    height: 1.65,
    primaryColor: "#7dd3fc",
    accentColor: "#e2e8f0",
    currencyCode: "SC",
    cameraOffset: [5.0, 10.8, 10.8],
  },
  kampus_draken: {
    id: "kampus_draken",
    name: "Kampus Universitas Draken",
    biome: "campus",
    center: [13.4, 2.2],
    radius: 5.1,
    height: 1.25,
    primaryColor: "#c084fc",
    accentColor: "#f59e0b",
    currencyCode: "VB",
    cameraOffset: [4.8, 9.8, 10.8],
  },
  tambang_raksasa: {
    id: "tambang_raksasa",
    name: "Kawasan Tambang Raksasa",
    biome: "quarry",
    center: [12.8, 13.6],
    radius: 4.9,
    height: 1.35,
    primaryColor: "#f59e0b",
    accentColor: "#38bdf8",
    currencyCode: "SC",
    cameraOffset: [4.6, 9.5, 10.5],
  },
});

export const BRIDGE_SHORE_FACTOR = 0.88;

export const REGION_ROUTES = Object.freeze([
  ["desa_sukamaju", "kota_pratama"],
  ["desa_sukamaju", "hutan_dha_mhai"],
  ["desa_sukamaju", "desa_lauh_than"],
  ["hutan_dha_mhai", "kota_pratama"],
  ["kota_pratama", "desa_khulkhas"],
  ["kota_pratama", "kampus_draken"],
  ["kota_pratama", "desa_lauh_than"],
  ["kampus_draken", "tambang_raksasa"],
  ["desa_lauh_than", "tambang_raksasa"],
]);

/** Compute exact shore-to-shore bridge span between two island layouts (zero interior overlap). */
export function computeBridgeSpan(fromLayout, toLayout) {
  const dx = toLayout.center[0] - fromLayout.center[0];
  const dz = toLayout.center[1] - fromLayout.center[1];
  const dist = Math.hypot(dx, dz) || 1;
  const ux = dx / dist;
  const uz = dz / dist;
  const startOffset = fromLayout.radius * BRIDGE_SHORE_FACTOR;
  const endOffset = toLayout.radius * BRIDGE_SHORE_FACTOR;
  return {
    start: {
      x: fromLayout.center[0] + ux * startOffset,
      y: fromLayout.height + 0.14,
      z: fromLayout.center[1] + uz * startOffset,
      localX: ux * startOffset,
      localZ: uz * startOffset,
    },
    end: {
      x: toLayout.center[0] - ux * endOffset,
      y: toLayout.height + 0.14,
      z: toLayout.center[1] - uz * endOffset,
      localX: -ux * endOffset,
      localZ: -uz * endOffset,
    },
    dir: { x: ux, z: uz },
    centerDist: dist,
    waterSpan: dist - startOffset - endOffset,
  };
}

/** Return shore bridge gate anchors in island-local XZ coordinates for all routes touching regionId. */
export function getRegionBridgeGates(regionId) {
  const layout = REGION_3D_LAYOUT[regionId];
  if (!layout) return [];
  const gates = [];
  for (const [fromId, toId] of REGION_ROUTES) {
    if (fromId !== regionId && toId !== regionId) continue;
    const otherId = fromId === regionId ? toId : fromId;
    const other = REGION_3D_LAYOUT[otherId];
    if (!other) continue;
    const span = computeBridgeSpan(layout, other);
    gates.push({
      targetId: otherId,
      localX: span.start.localX,
      localZ: span.start.localZ,
      ux: span.dir.x,
      uz: span.dir.z,
      angleRad: Math.atan2(span.dir.z, span.dir.x),
    });
  }
  return gates;
}

/** Normalize alias region IDs into canonical 3D layout IDs. */
export function normalizeRegionKey(rawId) {
  const key = String(rawId || "")
    .toLowerCase()
    .trim();
  if (key === "istana_draken" || key === "draken" || key === "kampus") {
    return "kampus_draken";
  }
  if (key === "sukamaju" || key === "desa_adisha") return "desa_sukamaju";
  if (key === "pratama" || key === "kota") return "kota_pratama";
  if (key === "hutan" || key === "hutan_dhamhai") return "hutan_dha_mhai";
  if (key === "lauh_than" || key === "desa_lauhthan" || key === "pantai") {
    return "desa_lauh_than";
  }
  if (key === "khulkhas" || key === "salju") return "desa_khulkhas";
  if (key === "tambang" || key === "mine") return "tambang_raksasa";
  return REGION_3D_LAYOUT[key] ? key : "desa_sukamaju";
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Classify a location or POI into one of the 4 UI filter buckets. */
export function classifyLocationCategory(loc, poi) {
  const rawType = String(loc?.type || loc?.category || "").toLowerCase();
  const poiCat = String(poi?.category || "").toLowerCase();
  const label = normalizeText(
    `${loc?.id || ""} ${loc?.name || ""} ${poi?.name || ""}`,
  );

  if (
    rawType.includes("shop") ||
    rawType.includes("market") ||
    rawType.includes("dealer") ||
    rawType.includes("commerce") ||
    poiCat === "commerce" ||
    poiCat === "finance" ||
    /toko|pasar|warung|dealer|kafe|cafe|kantin|bank|bursa|minimarket|apotek|showroom/.test(
      label,
    )
  ) {
    return "shop";
  }

  if (
    rawType.includes("work") ||
    rawType.includes("office") ||
    rawType.includes("industrial") ||
    rawType.includes("farm") ||
    (/kantor|kebun|sawah|tambang|pelabuhan|dermaga|pabrik|studio|kriya|bengkel|konstruksi/.test(
      label,
    ) &&
      !rawType.includes("danger") &&
      poiCat !== "dungeon")
  ) {
    return "work";
  }

  if (
    rawType.includes("danger") ||
    rawType.includes("wild") ||
    rawType.includes("dungeon") ||
    rawType.includes("gathering") ||
    poiCat === "dungeon" ||
    poiCat === "gathering" ||
    /hutan|gua|jurang|rawa|gunung|tebing|puncak|sungai|pantai|laut|kuil|reruntuhan|abyss|goa/.test(
      label,
    )
  ) {
    return "danger_nature";
  }

  return "quest_npc";
}

function getWorldPoisForCanonical(worldPois, canonicalId) {
  if (!worldPois || typeof worldPois !== "object") return [];
  if (canonicalId === "kampus_draken") {
    const src = worldPois.kampus_draken || worldPois.istana_draken;
    return Array.isArray(src?.pois) ? src.pois : [];
  }
  const src = worldPois[canonicalId];
  return Array.isArray(src?.pois) ? src.pois : [];
}

function computeOffsetOnIsland(index, total, radius) {
  if (total <= 1) return [0, 0];
  if (index === 0) return [0, 0];
  const goldenAngle = 2.399963229728653;
  const usableMax = Math.max(2.0, radius * 0.72);
  const ringRatio = Math.sqrt(index / Math.max(1, total - 1));
  const dist = 1.45 + ringRatio * (usableMax - 1.45);
  const angle = index * goldenAngle;
  return [
    Number((Math.cos(angle) * dist).toFixed(3)),
    Number((Math.sin(angle) * dist).toFixed(3)),
  ];
}

/**
 * Merge ADISHA_REGIONS (38 roam locations) with worldMapData.REGIONS (47 POIs)
 * into a deterministic, non-overlapping 3D catalog.
 */
export function buildUnifiedAdishaCatalog({
  regions = {},
  worldPois = {},
} = {}) {
  const catalogRegions = {};
  const allEntries = [];

  for (const canonicalId of REGION_ORDER) {
    const layout = REGION_3D_LAYOUT[canonicalId];
    const regionData =
      regions[canonicalId] ||
      (canonicalId === "kampus_draken" ? regions.istana_draken : null) ||
      {};
    const rawLocations =
      regionData.locations && typeof regionData.locations === "object"
        ? Object.entries(regionData.locations)
        : [];
    const poiList = getWorldPoisForCanonical(worldPois, canonicalId);
    const matchedPoiIds = new Set();

    const merged = [];

    // 1. All roam sub-locations enriched with matching worldMapData POI metadata
    for (const [locKey, locVal] of rawLocations) {
      const locId = locVal?.id || locKey;
      const locNorm = normalizeText(locVal?.name || locId);
      const matchedPoi = poiList.find((p) => {
        if (matchedPoiIds.has(p.id)) return false;
        const pIdNorm = normalizeText(p.id);
        const pNameNorm = normalizeText(p.name);
        return (
          p.id === locId ||
          pIdNorm === normalizeText(locId) ||
          pNameNorm === locNorm ||
          (locNorm.length >= 5 && pNameNorm.includes(locNorm)) ||
          (pNameNorm.length >= 5 && locNorm.includes(pNameNorm))
        );
      });
      if (matchedPoi) matchedPoiIds.add(matchedPoi.id);

      const categoryKey = classifyLocationCategory(locVal, matchedPoi);
      merged.push({
        uid: `${canonicalId}:${locId}`,
        regionId: canonicalId,
        regionName: layout.name,
        locationId: locId,
        poiId: matchedPoi?.id || null,
        source: matchedPoi ? "hybrid" : "roam",
        name: locVal?.name || matchedPoi?.name || locId,
        description:
          locVal?.description ||
          matchedPoi?.atmosphere ||
          matchedPoi?.description ||
          `Titik lokasi di ${layout.name}.`,
        atmosphere: matchedPoi?.atmosphere || locVal?.description || "",
        categoryKey,
        categoryMeta: CATEGORY_META[categoryKey],
        emoji: matchedPoi?.emoji || matchedPoi?.symbol || "",
        operatingHours:
          matchedPoi?.operatingHours || locVal?.operatingHours || null,
        residentNpcIds: Array.isArray(matchedPoi?.residentNpcIds)
          ? matchedPoi.residentNpcIds
          : [],
        roamData: locVal || null,
        poiData: matchedPoi || null,
      });
    }

    // 2. Append remaining non-overlapping POIs from worldMapData
    for (const poi of poiList) {
      if (!poi || matchedPoiIds.has(poi.id)) continue;
      const categoryKey = classifyLocationCategory(null, poi);
      merged.push({
        uid: `${canonicalId}:poi_${poi.id}`,
        regionId: canonicalId,
        regionName: layout.name,
        locationId: null,
        poiId: poi.id,
        source: "poi",
        name: poi.name || poi.id,
        description:
          poi.atmosphere ||
          poi.description ||
          `Lokasi menarik di ${layout.name}.`,
        atmosphere: poi.atmosphere || "",
        categoryKey,
        categoryMeta: CATEGORY_META[categoryKey],
        emoji: poi.emoji || poi.symbol || "",
        operatingHours: poi.operatingHours || null,
        residentNpcIds: Array.isArray(poi.residentNpcIds)
          ? poi.residentNpcIds
          : [],
        roamData: null,
        poiData: poi,
      });
    }

    // 3. Assign deterministic non-overlapping 3D positions inside the island radius
    const positioned = merged.map((entry, idx) => {
      const [ox, oz] = computeOffsetOnIsland(idx, merged.length, layout.radius);
      const x = Number((layout.center[0] + ox).toFixed(3));
      const z = Number((layout.center[1] + oz).toFixed(3));
      return {
        ...entry,
        position: { x, z },
        localOffset: { x: ox, z: oz },
      };
    });

    catalogRegions[canonicalId] = {
      ...layout,
      currencyCode: regionData.currencyCode || layout.currencyCode,
      currencyName: regionData.currencyName || "",
      dangerLevel: regionData.dangerLevel || "Aman",
      description: regionData.description || "",
      locations: positioned,
      roamCount: rawLocations.length,
      poiCount: poiList.length,
    };

    allEntries.push(...positioned);
  }

  return {
    regions: catalogRegions,
    regionOrder: REGION_ORDER,
    entries: allEntries,
    routes: REGION_ROUTES,
  };
}
