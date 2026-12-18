"use strict";

const { test, describe, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");

const visualNovelRenderer = require("../src/survival/engines/visualNovelRenderer");
const allItems = require("../src/survival/data/items");

const ORIGINAL_LOAD = Module._load;
const ENGINE_PATH = require.resolve("../src/survival/engines/storyEngine");
const CACHE_PATH = require.resolve("../src/managers/cacheManager");

function makeHarness() {
  const profiles = new Map();
  const survivals = new Map();
  const npcMap = new Map();

  function ensureProfile(userId) {
    if (!profiles.has(userId)) {
      profiles.set(userId, {
        userId,
        pratamaDollars: 0,
        inventory: [{ id: "survival_started", name: "Starter Kit", amount: 1 }],
      });
    }
    return profiles.get(userId);
  }

  function ensureSurvival(userId) {
    if (!survivals.has(userId)) {
      survivals.set(userId, {
        userId,
        sukamajuCoins: 0,
        scholarshipVouchers: 0,
        survival_level: 1,
        survival_xp: 0,
        rpg_state: { difficulty: "Normal" },
        storyProgress: {
          currentChapter: "prologue",
          currentScene: "start",
          completedScenes: [],
          unlockedBackstories: [],
          choices: {},
          flags: {},
        },
      });
    }
    return survivals.get(userId);
  }

  const fakeCache = {
    async withLock(_key, _ttl, fn) {
      return fn();
    },
    async getUserProfile(userId) {
      return structuredClone(ensureProfile(userId));
    },
    async getUserSurvival(userId) {
      return structuredClone(ensureSurvival(userId));
    },
    async mutateUserProfileJson(userId, field, mutator) {
      const prof = ensureProfile(userId);
      const next = mutator(structuredClone(prof[field]));
      if (next == null) return { ok: false, reason: "aborted" };
      prof[field] = next;
      return { ok: true, value: structuredClone(next) };
    },
    async mutateUserSurvivalJson(userId, field, mutator) {
      const surv = ensureSurvival(userId);
      const next = mutator(structuredClone(surv[field]));
      if (next == null) return { ok: false, reason: "aborted" };
      surv[field] = next;
      return { ok: true, value: structuredClone(next) };
    },
    async incrementUserProfile(userId, deltas) {
      const prof = ensureProfile(userId);
      for (const [k, v] of Object.entries(deltas)) {
        prof[k] = (Number(prof[k]) || 0) + Number(v || 0);
      }
      return { ok: true };
    },
    async incrementUserSurvival(userId, deltas) {
      const surv = ensureSurvival(userId);
      for (const [k, v] of Object.entries(deltas)) {
        surv[k] = (Number(surv[k]) || 0) + Number(v || 0);
      }
      return { ok: true };
    },
    async updateUserSurvival(userId, updates) {
      const surv = ensureSurvival(userId);
      Object.assign(surv, updates);
      return { ok: true };
    },
  };

  const fakeUserNPC = {
    async findOrCreate({ where, defaults }) {
      const key = `${where.userId}:${where.npcId}`;
      if (!npcMap.has(key)) {
        npcMap.set(key, {
          userId: where.userId,
          npcId: where.npcId,
          affection: defaults?.affection || 0,
          relationshipLevel: defaults?.relationshipLevel || 0,
          async save() {},
        });
      }
      return [npcMap.get(key), true];
    },
  };

  const fakeStoryProgress = {
    async findOne() {
      return null;
    },
    async upsert() {},
  };

  return {
    profiles,
    survivals,
    npcMap,
    reset() {
      profiles.clear();
      survivals.clear();
      npcMap.clear();
    },
    ensureProfile,
    ensureSurvival,
    fakeCache,
    fakeUserNPC,
    fakeStoryProgress,
  };
}

const harness = makeHarness();

Module._load = function (request, parent, isMain) {
  const resolved = (() => {
    try {
      return Module._resolveFilename(request, parent, isMain);
    } catch {
      return null;
    }
  })();

  if (resolved === CACHE_PATH) return harness.fakeCache;
  if (
    request.endsWith("/models/UserNPC") ||
    request.endsWith("\\models\\UserNPC")
  ) {
    return harness.fakeUserNPC;
  }
  if (
    request.endsWith("/models/StoryProgress") ||
    request.endsWith("\\models\\StoryProgress")
  ) {
    return harness.fakeStoryProgress;
  }
  if (
    request.endsWith("/models/GuildClan") ||
    request.endsWith("\\models\\GuildClan")
  ) {
    return {
      async findByPk() {
        return null;
      },
    };
  }
  if (
    request.endsWith("/managers/logger") ||
    request.endsWith("\\managers\\logger")
  ) {
    return { logger: { debug() {}, info() {}, warn() {}, error() {} } };
  }
  return ORIGINAL_LOAD.call(this, request, parent, isMain);
};

delete require.cache[ENGINE_PATH];
const storyEngine = require("../src/survival/engines/storyEngine");
const storyIntegration = require("../src/survival/helpers/storyIntegration");

after(() => {
  Module._load = ORIGINAL_LOAD;
});

describe("StoryEngine Multi-Chapter Content & Asset Integrity", () => {
  test("memuat prologue, chapter1, chapter2, dan chapter3 secara berurutan", () => {
    const chapters = storyEngine.getChapters();
    const ids = chapters.map((c) => c.chapterId);
    assert.deepEqual(ids.slice(0, 4), [
      "prologue",
      "chapter1",
      "chapter2",
      "chapter3",
    ]);
    for (const ch of chapters) {
      assert.ok(ch.title, `${ch.chapterId} harus memiliki title`);
      assert.ok(ch.scenes?.start, `${ch.chapterId} harus memiliki scene start`);
    }
  });

  test("seluruh scene pada semua chapter memiliki background, portrait NPC, item ID valid, dan graf terhubung ke akhir", () => {
    const itemIds = new Set(allItems.filter(Boolean).map((i) => i.id));

    for (const chapter of storyEngine.getChapters()) {
      const startId = chapter.startScene || "start";
      const visited = new Set();
      const stack = [startId];
      let hasEndScene = false;

      while (stack.length > 0) {
        const sceneId = stack.pop();
        if (visited.has(sceneId)) continue;
        visited.add(sceneId);

        const scene = chapter.scenes[sceneId];
        assert.ok(scene, `Scene ${chapter.chapterId}:${sceneId} harus ada`);

        if (scene.background) {
          const bgPath = visualNovelRenderer.getBackground(scene.background);
          assert.ok(
            bgPath && fs.existsSync(bgPath),
            `Background tidak ditemukan untuk ${chapter.chapterId}:${sceneId} (${scene.background})`,
          );
        }

        if (scene.character) {
          const portraitPath = visualNovelRenderer.getCharacterPortrait(
            scene.character,
            scene.emotion || "neutral",
          );
          assert.ok(
            portraitPath && fs.existsSync(portraitPath),
            `Portrait tidak ditemukan untuk ${chapter.chapterId}:${sceneId} (${scene.character}:${scene.emotion})`,
          );
        }

        assert.ok(
          Array.isArray(scene.dialog) && scene.dialog.length > 0,
          `Dialog kosong pada ${chapter.chapterId}:${sceneId}`,
        );

        for (const d of scene.dialog) {
          assert.equal(
            String(d.text || "").includes("\u2014"),
            false,
            `Em-dash terdeteksi di ${chapter.chapterId}:${sceneId}`,
          );
          if (d.character) {
            const p = visualNovelRenderer.getCharacterPortrait(
              d.character,
              d.emotion || "neutral",
            );
            assert.ok(
              p && fs.existsSync(p),
              `Portrait dialog tidak ditemukan untuk ${chapter.chapterId}:${sceneId} (${d.character})`,
            );
          }
        }

        if (scene.objective) {
          assert.ok(
            scene.objective.nextScene,
            "Objective harus punya nextScene",
          );
          stack.push(scene.objective.nextScene);
          for (const reqItem of scene.objective.items || []) {
            const candidates = reqItem.aliases || [reqItem.id];
            assert.ok(
              candidates.some((id) => itemIds.has(id)),
              `Item objektif tidak dikenal di katalog: ${reqItem.id}`,
            );
          }
        } else if (Array.isArray(scene.choices) && scene.choices.length > 0) {
          for (const choice of scene.choices) {
            assert.ok(choice.label && choice.label.length <= 80);
            assert.ok(
              chapter.scenes[choice.nextScene],
              `Target pilihan ${choice.nextScene} tidak ada di ${chapter.chapterId}`,
            );
            stack.push(choice.nextScene);
          }
        } else if (scene.nextScene) {
          assert.ok(
            chapter.scenes[scene.nextScene],
            `Target nextScene ${scene.nextScene} tidak ada di ${chapter.chapterId}`,
          );
          stack.push(scene.nextScene);
        } else {
          assert.equal(
            Boolean(scene.end),
            true,
            `Adegan buntu tanpa end:true pada ${chapter.chapterId}:${sceneId}`,
          );
          hasEndScene = true;
        }

        if (scene.end) {
          hasEndScene = true;
          const rewardItems = scene.reward?.items || [];
          for (const ri of rewardItems) {
            assert.ok(
              itemIds.has(ri.id),
              `Reward item ${ri.id} tidak ada di katalog items.js`,
            );
          }
        }
      }

      assert.equal(
        hasEndScene,
        true,
        `${chapter.chapterId} harus mencapai scene akhir`,
      );
      assert.deepEqual(
        [...visited].sort(),
        Object.keys(chapter.scenes).sort(),
        `Ada adegan tak terjangkau di ${chapter.chapterId}`,
      );
    }
  });
});

describe("StoryEngine Progression, Compatibility & Gates", () => {
  beforeEach(() => {
    harness.reset();
  });

  test("kompatibilitas mundur: pemain lama yang sudah selesai prolog otomatis membuka Chapter 1 tanpa kehilangan data", async () => {
    const userId = "legacy_user";
    harness.ensureSurvival(userId).storyProgress = {
      currentChapter: "prologue",
      currentScene: "chapter1_start",
      completedScenes: ["start", "meet_ningsih_careful"],
      choices: { prologue_start: "Menoleh ke belakang" },
      flags: { completed_prologue: true },
      sliceOfLifePrologueV1: {
        scene: "finish",
        completed: true,
        choices: { first_choice: 1 },
      },
    };

    const progress = await storyEngine.getUserStoryProgress(userId);
    assert.equal(storyEngine.isChapterCompleted(progress, "prologue"), true);
    assert.equal(storyEngine.isChapterUnlocked(progress, "chapter1"), true);

    const resume = storyEngine.getResumeTarget(progress);
    assert.equal(resume.chapterId, "chapter1");
    assert.equal(resume.sceneId, "start");
    assert.equal(resume.autoTransitionFromPrologue, true);

    const started = await storyEngine.startChapter(userId, "chapter1");
    assert.equal(started.success, true);
    assert.equal(started.chapterId, "chapter1");
    assert.equal(
      started.progress.sliceOfLifePrologueV1.choices.first_choice,
      1,
    );
    assert.equal(
      started.progress.choices.prologue_start,
      "Menoleh ke belakang",
    );
  });

  test("kompatibilitas mundur: progres prolog terisolasi (SliceOfLifeProgressV1) otomatis membuka Chapter 1", async () => {
    const userId = "isolated_done";
    const progress = await storyEngine.getUserStoryProgress(userId, {
      isolatedPrologueCompleted: true,
    });
    assert.equal(storyEngine.isChapterCompleted(progress, "prologue"), true);
    assert.equal(storyEngine.isChapterUnlocked(progress, "chapter1"), true);

    const synced = await storyEngine.syncPrologueCompletion(userId);
    assert.equal(synced.currentChapter, "chapter1");
    assert.equal(synced.flags.completed_prologue, true);
  });

  test("chapter terkunci menolak akses sebelum chapter sebelumnya selesai", async () => {
    const userId = "fresh_user";
    const res = await storyEngine.startChapter(userId, "chapter2");
    assert.equal(res.success, false);
    assert.equal(res.reason, "locked");
  });

  test("transisi penuh prologue -> chapter1 -> chapter2 -> chapter3, objective gates, konsumsi item atomik, dan hadiah idempoten", async () => {
    const userId = "hero_1";

    // 1. Jalankan prologue sampai chapter1_start
    const p1 = await storyEngine.makeChoice(userId, "prologue", "start", 0);
    assert.equal(p1.nextSceneId, "meet_ningsih_careful");
    const p2 = await storyEngine.makeChoice(
      userId,
      "prologue",
      "meet_ningsih_careful",
      0,
    );
    assert.equal(p2.nextSceneId, "ningsih_intro_polite");
    const p3 = await storyEngine.advanceScene(
      userId,
      "prologue",
      "ningsih_intro_polite",
    );
    assert.equal(p3.nextSceneId, "to_kades");
    const p4 = await storyEngine.makeChoice(userId, "prologue", "to_kades", 0);
    assert.equal(p4.nextSceneId, "registration_formal");
    const p5 = await storyEngine.advanceScene(
      userId,
      "prologue",
      "registration_formal",
    );
    assert.equal(p5.nextSceneId, "chapter1_start");
    assert.equal(p5.chapterCompleted, true);
    assert.equal(p5.completion.nextChapter, "chapter1");

    let progress = await storyEngine.getUserStoryProgress(userId);
    assert.equal(storyEngine.isChapterUnlocked(progress, "chapter1"), true);

    // 2. Masuk Chapter 1
    const ch1Start = await storyEngine.startChapter(userId, "chapter1");
    assert.equal(ch1Start.success, true);
    await storyEngine.advanceScene(userId, "chapter1", "start");
    await storyEngine.makeChoice(userId, "chapter1", "bengkel_bagas", 0);
    await storyEngine.makeChoice(userId, "chapter1", "kebun_ningsih_balai", 0);

    // Gate Chapter 1 gagal sebelum punya bahan
    const gate1Fail = await storyEngine.submitObjective(
      userId,
      "chapter1",
      "gate_alat_tempa",
    );
    assert.equal(gate1Fail.success, false);
    assert.equal(gate1Fail.met, false);
    assert.equal(gate1Fail.missing.length, 2);
    assert.ok(gate1Fail.suggestedCommands.includes("/survival gather chop"));

    // Beri oak_wood (alias wood) & iron_ore lalu submit gate Chapter 1
    harness
      .ensureProfile(userId)
      .inventory.push(
        { id: "oak_wood", name: "Gelondong Kayu Jati Adisha", amount: 4 },
        { id: "iron_ore", name: "Bijih Besi", amount: 3 },
      );
    const gate1Pass = await storyEngine.submitObjective(
      userId,
      "chapter1",
      "gate_alat_tempa",
    );
    assert.equal(gate1Pass.success, true);
    assert.equal(gate1Pass.nextSceneId, "complete");
    assert.equal(gate1Pass.completion.alreadyClaimed, false);

    // Pastikan bahan terpotong dan hadiah Ch1 diterima + level naik ke 2
    const invAfterCh1 = harness.ensureProfile(userId).inventory;
    assert.equal(invAfterCh1.find((i) => i.id === "oak_wood")?.amount, 1);
    assert.equal(invAfterCh1.find((i) => i.id === "iron_ore")?.amount, 1);
    assert.equal(invAfterCh1.find((i) => i.id === "iron_pickaxe")?.amount, 1);
    assert.equal(
      invAfterCh1.find((i) => i.id === "bronze_dungeon_key")?.amount,
      1,
    );
    assert.equal(harness.ensureSurvival(userId).survival_level, 2);
    assert.equal(harness.ensureSurvival(userId).sukamajuCoins, 250); // 100 prologue + 150 ch1

    // Klaim ulang Chapter 1 harus idempoten (tidak menggandakan hadiah)
    const reclaimCh1 = await storyEngine.claimChapterCompletion(
      userId,
      "chapter1",
    );
    assert.equal(reclaimCh1.alreadyClaimed, true);
    assert.equal(
      harness
        .ensureProfile(userId)
        .inventory.find((i) => i.id === "iron_pickaxe")?.amount,
      1,
    );

    // 3. Masuk Chapter 2
    const ch2Start = await storyEngine.startChapter(userId, "chapter2");
    assert.equal(ch2Start.success, true);
    await storyEngine.makeChoice(userId, "chapter2", "start", 0);
    await storyEngine.makeChoice(userId, "chapter2", "dermaga_karang", 0);
    await storyEngine.advanceScene(userId, "chapter2", "lorong_tambang_gaston");

    // Gate Chapter 2 gagal sebelum dungeon_floor >= 2 dan material lengkap
    const gate2Fail = await storyEngine.submitObjective(
      userId,
      "chapter2",
      "gate_ujian_gua",
    );
    assert.equal(gate2Fail.success, false);
    assert.ok(gate2Fail.missing.some((m) => m.type === "dungeon_floor"));

    // Penuhi dungeon_floor = 2 + stone_pebble (alias stone) + copper_ore
    harness.ensureProfile(userId).dungeon_floor = 2;
    harness
      .ensureProfile(userId)
      .inventory.push(
        { id: "stone_pebble", name: "Batu Kali", amount: 5 },
        { id: "copper_ore", name: "Bijih Tembaga", amount: 2 },
      );

    const gate2Pass = await storyEngine.submitObjective(
      userId,
      "chapter2",
      "gate_ujian_gua",
    );
    assert.equal(gate2Pass.success, true);
    assert.equal(gate2Pass.nextSceneId, "complete");
    assert.equal(
      harness
        .ensureProfile(userId)
        .inventory.find((i) => i.id === "steel_ingot")?.amount,
      1,
    );
    assert.equal(
      harness
        .ensureProfile(userId)
        .inventory.find((i) => i.id === "silver_dungeon_key")?.amount,
      1,
    );

    // 4. Masuk Chapter 3
    const ch3Start = await storyEngine.startChapter(userId, "chapter3");
    assert.equal(ch3Start.success, true);
    await storyEngine.makeChoice(userId, "chapter3", "start", 0);
    await storyEngine.advanceScene(userId, "chapter3", "pos_mayor_lucy");
    await storyEngine.makeChoice(userId, "chapter3", "perpustakaan_academy", 0);

    // Gate Chapter 3 butuh Level 3, Dungeon Floor 3, steel_ingot (sudah ada 1 dari Ch2), 2 mineral langka
    const gate3Fail = await storyEngine.submitObjective(
      userId,
      "chapter3",
      "gate_kalibrasi_astral",
    );
    assert.equal(gate3Fail.success, false);

    harness.ensureSurvival(userId).survival_level = 3;
    harness.ensureProfile(userId).dungeon_floor = 3;
    harness
      .ensureProfile(userId)
      .inventory.push({ id: "silver_ore", name: "Bijih Perak", amount: 2 });

    const gate3Pass = await storyEngine.submitObjective(
      userId,
      "chapter3",
      "gate_kalibrasi_astral",
    );
    assert.equal(gate3Pass.success, true);
    assert.equal(gate3Pass.nextSceneId, "complete");

    const profAfterCh3 = harness.ensureProfile(userId);
    const survAfterCh3 = harness.ensureSurvival(userId);
    assert.equal(
      profAfterCh3.inventory.find((i) => i.id === "naura_shard")?.amount,
      1,
    );
    assert.equal(
      profAfterCh3.inventory.find((i) => i.id === "golden_dungeon_key")?.amount,
      1,
    );
    assert.equal(profAfterCh3.pratamaDollars, 5);
    assert.equal(survAfterCh3.scholarshipVouchers, 10);

    progress = await storyEngine.getUserStoryProgress(userId);
    assert.equal(storyEngine.isChapterCompleted(progress, "chapter3"), true);
    assert.equal(storyEngine.isChapterUnlocked(progress, "chapter4"), true);
    assert.equal(progress.flags.completed_arc2, true);

    const summary = await storyIntegration.getChapterQuestSummary(userId, {
      survival: survAfterCh3,
      profile: profAfterCh3,
    });
    assert.equal(summary.chapters.filter((c) => c.completed).length, 4);
  });

  test("plugin/survival/subcommands/story.js menampilkan Story Hub (Chapter 1 terbuka) dan panduan objektif tanpa dead-end", async () => {
    const storyCmd = require("../plugin/survival/subcommands/story");
    const userId = "cmd_user_1";
    harness.ensureSurvival(userId).storyProgress = {
      currentChapter: "prologue",
      currentScene: "chapter1_start",
      completedScenes: [],
      choices: {},
      flags: { completed_prologue: true },
    };

    const edited = [];
    const makeInteraction = (subcommand) => ({
      user: {
        id: userId,
        username: "Hero",
        globalName: "Hero",
        displayAvatarURL: () => "https://example.com/a.png",
      },
      guildId: "123456789012345678",
      member: { displayName: "Hero" },
      localeLang: "id",
      deferred: true,
      replied: false,
      options: {
        getSubcommand: () => subcommand,
        getString: () => null,
      },
      async deferReply() {},
      async editReply(payload) {
        edited.push(payload);
        return { id: "msg_1" };
      },
    });

    // 1. /survival profile story (start) -> Story Hub menawarkan transisi ke Chapter 1 + survival action buttons
    await storyCmd.execute(makeInteraction("story"));
    assert.equal(edited.length, 1);
    const hubJson = JSON.stringify(edited[0].components);
    assert.match(hubJson, /Lanjut ke Chapter 1/);
    assert.match(hubJson, /chapter1/);
    assert.match(hubJson, /survival_act_/);

    // 2. /survival profile story progress saat berada di gate Chapter 1 -> tampilkan panduan /survival
    harness.ensureSurvival(userId).storyProgress = {
      currentChapter: "chapter1",
      currentScene: "gate_alat_tempa",
      completedChapters: ["prologue"],
      unlockedChapters: ["prologue", "chapter1"],
      completedScenes: [],
      choices: {},
      flags: { completed_prologue: true },
    };

    await storyCmd.execute(makeInteraction("progress"));
    assert.equal(edited.length, 2);
    const progJson = JSON.stringify(edited[1].components);
    assert.match(progJson, /\/survival gather chop/);
    assert.match(progJson, /\/survival gather mine/);
    assert.match(progJson, /Buka Story Mode/);
    assert.match(progJson, /survival_act_/);
  });

  test("Chapter 1-6 selaras dengan Story Bible slice of life realistis, menghubungkan Chapter 3 -> Chapter 4, dan mendukung cabang Kios Luna & Dermaga Tari", async () => {
    const ch1 = storyEngine.getChapter("chapter1");
    assert.equal(ch1.title, "Chapter 1: Mengenal Ritme Sukamaju");
    const ch3 = storyEngine.getChapter("chapter3");
    assert.equal(ch3.nextChapter, "chapter4");
    for (const chId of [
      "chapter1",
      "chapter2",
      "chapter3",
      "chapter4",
      "chapter5",
      "chapter6",
    ]) {
      const ch = storyEngine.getChapter(chId);
      const serialized = JSON.stringify(ch);
      assert.equal(
        /serpihan batu kristal|serpihan cahaya purba|kabut ungu|berdenyut|Inti Astral|Candi Bawah Tanah|Istana Draken/i.test(
          serialized,
        ),
        false,
        `${chId} tidak boleh mengandung istilah fantasi yang sudah dipensiunkan`,
      );
    }

    const uid = "ch1_branch_user";
    await storyEngine.syncPrologueCompletion(uid);
    const startRes = await storyEngine.startChapter(uid, "chapter1");
    assert.equal(startRes.success, true);
    await storyEngine.advanceScene(uid, "chapter1", "start");
    const toKios = await storyEngine.makeChoice(
      uid,
      "chapter1",
      "bengkel_bagas",
      2,
    );
    assert.equal(toKios.nextSceneId, "kios_luna_pesisir");
    const toGate = await storyEngine.makeChoice(
      uid,
      "chapter1",
      "kios_luna_pesisir",
      1,
    );
    assert.equal(toGate.nextSceneId, "gate_alat_tempa");
  });
});
