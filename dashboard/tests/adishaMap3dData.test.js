"use strict";

const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { ADISHA_REGIONS } = require("../../src/survival/data/adishaWorldData");
const { REGIONS: WORLD_POIS } = require("../../src/survival/data/worldMapData");

test("Desa Sukamaju is canonical in world data with zero Desa Adisha display names", () => {
  assert.equal(ADISHA_REGIONS.desa_sukamaju.name, "Desa Sukamaju");
  assert.equal(
    ADISHA_REGIONS.desa_sukamaju.locations.balai_desa.name,
    "Balai Desa Sukamaju",
  );
  assert.equal(WORLD_POIS.desa_sukamaju.name, "Desa Sukamaju");

  const balaiPoi = WORLD_POIS.desa_sukamaju.pois.find(
    (p) => p.id === "balai_desa",
  );
  assert.ok(balaiPoi, "balai_desa POI must exist");
  assert.equal(balaiPoi.name, "Balai Desa Sukamaju");

  for (const [k, v] of Object.entries(ADISHA_REGIONS)) {
    assert.ok(
      !String(v.name || "").includes("Desa Adisha"),
      `ADISHA_REGIONS.${k}.name must not use Desa Adisha`,
    );
  }
  for (const [k, v] of Object.entries(WORLD_POIS)) {
    assert.ok(
      !String(v.name || "").includes("Desa Adisha"),
      `WORLD_POIS.${k}.name must not use Desa Adisha`,
    );
  }
});

test("AdishaMap3D unified catalog merges 7 regions, 38 roam areas, and non-overlapping 3D coords", async () => {
  const { buildUnifiedAdishaCatalog, normalizeRegionKey, CATEGORY_META } =
    await import("../src/components/AdishaMap3D/mapCatalog.js");

  assert.equal(normalizeRegionKey("istana_draken"), "kampus_draken");
  assert.equal(normalizeRegionKey("desa_adisha"), "desa_sukamaju");

  const catalog = buildUnifiedAdishaCatalog({
    regions: ADISHA_REGIONS,
    worldPois: WORLD_POIS,
  });

  assert.equal(catalog.regionOrder.length, 7);
  const roamEntries = catalog.entries.filter((e) => Boolean(e.locationId));
  assert.equal(
    roamEntries.length,
    38,
    "All 38 unique roam sub-locations must be represented",
  );
  assert.ok(
    catalog.entries.length >= 38,
    "Unified catalog should include roam areas plus non-overlapping POIs",
  );

  for (const entry of catalog.entries) {
    assert.ok(
      Number.isFinite(entry.position.x) && Number.isFinite(entry.position.z),
      `Non-finite 3D position for ${entry.uid}`,
    );
    assert.ok(
      Boolean(CATEGORY_META[entry.categoryKey]),
      `Invalid categoryKey ${entry.categoryKey} for ${entry.uid}`,
    );
  }

  // Ensure no two locations share identical 3D coords within the same region
  for (const regionId of catalog.regionOrder) {
    const locs = catalog.regions[regionId].locations;
    const seen = new Set();
    for (const loc of locs) {
      const key = `${loc.position.x},${loc.position.z}`;
      assert.ok(
        !seen.has(key),
        `Duplicate 3D coordinate ${key} in region ${regionId}`,
      );
      seen.add(key);
    }
  }
});

test("Shore-to-shore bridges span open water cleanly without entering island interiors", async () => {
  const {
    REGION_3D_LAYOUT,
    REGION_ROUTES,
    BRIDGE_SHORE_FACTOR,
    computeBridgeSpan,
    getRegionBridgeGates,
  } = await import("../src/components/AdishaMap3D/mapCatalog.js");

  for (const [fromId, toId] of REGION_ROUTES) {
    const a = REGION_3D_LAYOUT[fromId];
    const b = REGION_3D_LAYOUT[toId];
    const span = computeBridgeSpan(a, b);
    assert.ok(
      span.waterSpan >= 1.8,
      `Bridge ${fromId} -> ${toId} waterSpan too small (${span.waterSpan.toFixed(2)})`,
    );
    const startDist = Math.hypot(
      span.start.x - a.center[0],
      span.start.z - a.center[1],
    );
    const endDist = Math.hypot(
      span.end.x - b.center[0],
      span.end.z - b.center[1],
    );
    assert.ok(
      Math.abs(startDist - a.radius * BRIDGE_SHORE_FACTOR) < 1e-6,
      `Bridge ${fromId} -> ${toId} start does not lie on shore boundary`,
    );
    assert.ok(
      Math.abs(endDist - b.radius * BRIDGE_SHORE_FACTOR) < 1e-6,
      `Bridge ${fromId} -> ${toId} end does not lie on shore boundary`,
    );
  }

  assert.equal(getRegionBridgeGates("kota_pratama").length, 5);
  assert.equal(getRegionBridgeGates("desa_sukamaju").length, 3);
  assert.equal(getRegionBridgeGates("desa_lauh_than").length, 3);
  assert.equal(getRegionBridgeGates("desa_khulkhas").length, 1);
});

test("All 7 full-island Blender .glb dioramas exist and stay within lightweight budgets", () => {
  const glbDir = path.join(__dirname, "../../assets/maps/adisha_3d");
  const expected = [
    "island_desa_sukamaju.glb",
    "island_hutan_dha_mhai.glb",
    "island_kota_pratama.glb",
    "island_desa_lauh_than.glb",
    "island_desa_khulkhas.glb",
    "island_kampus_draken.glb",
    "island_tambang_raksasa.glb",
  ];

  let totalBytes = 0;
  for (const filename of expected) {
    const filePath = path.join(glbDir, filename);
    assert.ok(fs.existsSync(filePath), `Missing diorama GLB: ${filename}`);
    const stat = fs.statSync(filePath);
    assert.ok(
      stat.size > 10 * 1024 && stat.size < 1024 * 1024,
      `${filename} size out of bounds: ${stat.size} bytes`,
    );
    totalBytes += stat.size;
  }

  assert.ok(
    totalBytes < 2.5 * 1024 * 1024,
    `Total island GLB bundle exceeds 2.5 MB budget (${totalBytes} bytes)`,
  );

  // Ensure no stale hero-only GLB files remain
  const filesOnDisk = fs
    .readdirSync(glbDir)
    .filter((f) => f.endsWith(".glb"))
    .sort();
  assert.deepEqual(filesOnDisk, [...expected].sort());
});
