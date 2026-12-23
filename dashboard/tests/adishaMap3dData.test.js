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
    totalBytes < 7 * 1024 * 1024,
    `Total island GLB bundle exceeds 7 MB textured diorama budget (${totalBytes} bytes)`,
  );

  // Ensure no stale hero-only GLB files remain (allow npc_pack.glb alongside the 7 islands)
  const npcPackPath = path.join(glbDir, "npc_pack.glb");
  assert.ok(fs.existsSync(npcPackPath), "Missing npc_pack.glb");
  const npcStat = fs.statSync(npcPackPath);
  assert.ok(
    npcStat.size > 10 * 1024 && npcStat.size < 1024 * 1024,
    `npc_pack.glb size out of bounds: ${npcStat.size} bytes`,
  );

  const filesOnDisk = fs
    .readdirSync(glbDir)
    .filter((f) => f.endsWith(".glb"))
    .sort();
  assert.deepEqual(filesOnDisk, [...expected, "npc_pack.glb"].sort());
});

test("Adisha map NPC catalog provides 27 curated NPCs, 5 Easter Eggs, and all 7 shopkeepers", () => {
  const { buildMapNpcs } = require("../routes/adishaMapNpcs");
  const { SHOPS } = require("../../src/survival/data/shopkeepers");
  const list = buildMapNpcs();
  assert.equal(list.length, 32, "Expected 27 curated NPCs + 5 Easter Eggs");

  const eggs = list.filter((n) => n.isEasterEgg);
  assert.equal(eggs.length, 5, "Expected exactly 5 secret Easter Egg NPCs");

  for (const nonRelId of ["hoshino_neko", "kitsune_roh", "golem_kristal"]) {
    const npc = list.find((n) => n.id === nonRelId);
    assert.ok(npc, `Missing Easter Egg NPC: ${nonRelId}`);
    assert.equal(npc.canGift, false, `${nonRelId} must not be giftable`);
    assert.equal(
      npc.canBuildRelationship,
      false,
      `${nonRelId} must not support relationship`,
    );
  }

  const byId = new Map(list.map((n) => [n.id, n]));
  for (const shop of Object.values(SHOPS)) {
    const keeper = byId.get(shop.npcId);
    assert.ok(keeper, `Missing shopkeeper NPC on map: ${shop.npcId}`);
    assert.equal(
      keeper.shopKey,
      shop.key,
      `Expected ${shop.npcId}.shopKey to be ${shop.key}`,
    );
  }

  const seenIds = new Set();
  for (const npc of list) {
    assert.ok(!seenIds.has(npc.id), `Duplicate NPC id: ${npc.id}`);
    seenIds.add(npc.id);
    assert.ok(npc.name && npc.title && npc.regionId && npc.archetype);
    assert.ok(Array.isArray(npc.greetings) && npc.greetings.length > 0);
    if (npc.canGift) {
      assert.ok(
        npc.npcType === "teman" || npc.npcType === "romansa",
        `Non-relationship NPC must not be giftable: ${npc.id} (${npc.npcType})`,
      );
      assert.equal(npc.canBuildRelationship, true);
    } else {
      assert.equal(npc.canBuildRelationship, false);
    }
    if (npc.portraitUrl) {
      const diskPath = path.join(
        __dirname,
        "../..",
        npc.portraitUrl.replace(/^\//, ""),
      );
      assert.ok(
        fs.existsSync(diskPath),
        `Missing portrait on disk for ${npc.id}: ${npc.portraitUrl}`,
      );
    }
  }
});
