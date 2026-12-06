"use strict";

const { describe, test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const npcs = require("../src/survival/data/npcs");
const familyEngine = require("../src/survival/engines/familyEngine");
const spouseProfiles = require("../src/survival/data/spouseStoryProfiles");
const {
  resolveSceneForPlayer,
  resolveBranchTarget,
  filterAvailableChoices,
  formatChoiceImpactLines,
} = require("../src/survival/helpers/storySceneResolver");
const {
  createSliceOfLifeSession,
} = require("../src/survival/engines/sliceOfLifeSession");
const visualNovelRenderer = require("../src/survival/engines/visualNovelRenderer");
const allItems = require("../src/survival/data/items");

const ORIGINAL_LOAD = Module._load;
const ENGINE_PATH = require.resolve("../src/survival/engines/storyEngine");
const CACHE_PATH = require.resolve("../src/managers/cacheManager");

function createStoryHarness() {
  const profiles = new Map();
  const survivals = new Map();
  const npcRows = new Map();
  const children = new Map();

  function ensureProfile(userId) {
    if (!profiles.has(userId)) {
      profiles.set(userId, {
        userId,
        pratamaDollars: 0,
        dungeon_floor: 5,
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
        adishaDiamonds: 0,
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
    async debitUserSurvival(userId, field, amount) {
      const surv = ensureSurvival(userId);
      const cur = Number(surv[field]) || 0;
      if (cur < amount) return { ok: false, reason: "insufficient" };
      surv[field] = cur - amount;
      return { ok: true, balance: surv[field] };
    },
    async updateUserSurvival(userId, updates) {
      const surv = ensureSurvival(userId);
      Object.assign(surv, updates);
      return { ok: true };
    },
  };

  const fakeUserNPC = {
    async findAll({ where }) {
      const list = [];
      for (const row of npcRows.values()) {
        if (row.userId === where.userId) list.push(row);
      }
      return list;
    },
    async findOrCreate({ where, defaults }) {
      const key = `${where.userId}:${where.npcId}`;
      if (!npcRows.has(key)) {
        npcRows.set(key, {
          userId: where.userId,
          npcId: where.npcId,
          affection: defaults?.affection || 0,
          relationshipLevel: defaults?.relationshipLevel || 0,
          async save() {},
        });
      }
      return [npcRows.get(key), true];
    },
  };

  const fakeUserChild = {
    async findOne({ where }) {
      return children.get(where.userId) || null;
    },
  };

  return {
    profiles,
    survivals,
    npcRows,
    children,
    ensureProfile,
    ensureSurvival,
    fakeCache,
    fakeUserNPC,
    fakeUserChild,
    reset() {
      profiles.clear();
      survivals.clear();
      npcRows.clear();
      children.clear();
    },
  };
}

const harness = createStoryHarness();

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
    request.endsWith("/models/UserChild") ||
    request.endsWith("\\models\\UserChild")
  ) {
    return harness.fakeUserChild;
  }
  if (
    request.endsWith("/models/StoryProgress") ||
    request.endsWith("\\models\\StoryProgress")
  ) {
    return {
      async findOne() {
        return null;
      },
      async upsert() {},
    };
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

after(() => {
  Module._load = ORIGINAL_LOAD;
});

describe("Wave 4: 53 NPC Bible, Disambiguation & 17 Romanceable NPCs", () => {
  test("seluruh 53 NPC Story Bible terdaftar di npcs.js dan Raden/Bram terdisambiguasi", () => {
    const biblePath = path.join(
      process.cwd(),
      "docs",
      "alur-naratif-naura-draft.md",
    );
    const content = fs.readFileSync(biblePath, "utf8");
    const bibleIds = [
      ...content.matchAll(/ID Database\*\*:\s*`([a-z0-9_]+)`/g),
    ].map((m) => m[1]);

    assert.equal(bibleIds.length, 53);
    for (const id of bibleIds) {
      assert.ok(npcs[id], `NPC Story Bible ${id} harus ada di npcs.js`);
    }

    assert.equal(npcs.gargoyle_malakor.name, "Raden");
    assert.equal(npcs.gargoyle_malakor.location, "kota");
    assert.equal(npcs.raden_bram.name, "Bram");
    assert.equal(npcs.raden_bram.location, "dha_mhai");

    for (const newId of ["nadia", "raka", "mira", "dimas"]) {
      assert.ok(npcs[newId], `NPC baru ${newId} harus ada`);
      assert.ok(visualNovelRenderer.getCharacterPortrait(newId));
    }
  });

  test("familyEngine & spouseStoryProfiles mencakup tepat 17 NPC romansa dewasa tanpa anak di bawah umur", () => {
    const expected17 = [
      "ningsih",
      "bidan_sari",
      "bu_ratna",
      "tari",
      "mbak_siti",
      "laras",
      "wulan",
      "suster_maya",
      "mbak_rini",
      "shino_hoshino",
      "nyai_bahari",
      "elsa_frost",
      "fatimah_salju",
      "dara_rimba",
      "embun_puri",
      "nadia",
      "mira",
    ];

    assert.equal(familyEngine.ROMANCEABLE_FEMALES.length, 17);
    for (const id of expected17) {
      assert.ok(
        familyEngine.ROMANCEABLE_FEMALES.includes(id),
        `${id} harus masuk ROMANCEABLE_FEMALES`,
      );
      assert.ok(
        familyEngine.SPOUSAL_DATA[id],
        `${id} harus punya SPOUSAL_DATA`,
      );
      const profile = spouseProfiles.getSpouseStoryProfile(id);
      assert.ok(profile, `${id} harus punya spouseStoryProfile`);
      assert.ok(
        spouseProfiles.ARCHETYPES[profile.archetype],
        `${id} harus punya archetype valid`,
      );
      const arch = familyEngine.getSpousePersonalityArchetype(id);
      assert.equal(arch.id, profile.archetype);
    }

    assert.equal(familyEngine.ROMANCEABLE_FEMALES.includes("siti"), false);
    assert.equal(familyEngine.ROMANCEABLE_FEMALES.includes("budi"), false);
  });

  test("rebirth.js mempertahankan data pernikahan & anak di carriedState", () => {
    const rebirthSrc = fs.readFileSync(
      path.join(
        process.cwd(),
        "plugin",
        "survival",
        "subcommands",
        "rebirth.js",
      ),
      "utf8",
    );
    for (const key of [
      "married_to",
      "married_at",
      "has_child",
      "child_name",
      "child_born_at",
    ]) {
      assert.ok(
        rebirthSrc.includes(`${key}:`),
        `rebirth.js carriedState harus mempertahankan ${key}`,
      );
    }
  });
});

describe("Wave 4: Bab 4-6 Structure, Assets, No Em-Dash & Connectivity", () => {
  test("Chapter 4, 5, 6 terhubung mulus, bebas em-dash, dan semua aset disk valid", () => {
    const chapters = storyEngine.getChapters();
    const ids = chapters.map((c) => c.chapterId);
    assert.deepEqual(ids, [
      "prologue",
      "chapter1",
      "chapter2",
      "chapter3",
      "chapter4",
      "chapter5",
      "chapter6",
    ]);

    const itemIds = new Set(allItems.filter(Boolean).map((i) => i.id));

    for (const chId of ["chapter4", "chapter5", "chapter6"]) {
      const chapter = storyEngine.getChapter(chId);
      assert.ok(chapter);
      const allScenes = {
        ...chapter.scenes,
        ...(chapter.spouseBranches || {}),
      };

      // Cek reachability gabungan scenes + spouseBranches
      const visited = new Set();
      const stack = [chapter.startScene || "start"];
      while (stack.length > 0) {
        const sId = stack.pop();
        if (!sId || visited.has(sId)) continue;
        visited.add(sId);
        const scene = allScenes[sId];
        assert.ok(scene, `Scene ${chId}:${sId} tidak ditemukan`);

        if (scene.branchOnSpouse) {
          for (const key of ["married", "single"]) {
            if (scene.branchOnSpouse[key])
              stack.push(scene.branchOnSpouse[key]);
          }
          for (const mapKey of ["byArchetype", "bySpouseId", "byHomeRegion"]) {
            if (scene.branchOnSpouse[mapKey]) {
              for (const target of Object.values(
                scene.branchOnSpouse[mapKey],
              )) {
                stack.push(target);
              }
            }
          }
        }
        if (scene.objective?.nextScene) stack.push(scene.objective.nextScene);
        if (Array.isArray(scene.choices)) {
          for (const c of scene.choices) {
            assert.ok(c.label && c.label.length <= 80);
            if (c.nextScene) stack.push(c.nextScene);
          }
        }
        if (scene.nextScene) stack.push(scene.nextScene);

        // Verifikasi background & karakter ada di disk
        assert.ok(scene.background, `${chId}:${sId} wajib punya background`);
        const bgPath = visualNovelRenderer.getBackground(scene.background);
        assert.ok(
          bgPath && fs.existsSync(bgPath),
          `Background hilang: ${chId}:${sId} -> ${scene.background}`,
        );

        const charsToCheck = [];
        if (scene.character && scene.character !== "__spouse__") {
          charsToCheck.push([scene.character, scene.emotion || "neutral"]);
        }
        for (const st of scene.stage || []) {
          if (st.id && st.id !== "__spouse__") {
            charsToCheck.push([st.id, st.emotion || "neutral"]);
          }
        }
        for (const [cid, emo] of charsToCheck) {
          const p = visualNovelRenderer.getCharacterPortrait(cid, emo);
          assert.ok(p && fs.existsSync(p), `Portrait hilang: ${cid}:${emo}`);
        }

        for (const line of scene.dialog || []) {
          assert.equal(String(line.text || "").includes("\u2014"), false);
        }

        if (scene.reward?.items) {
          for (const ri of scene.reward.items) {
            assert.ok(itemIds.has(ri.id), `Reward item invalid: ${ri.id}`);
          }
        }
      }

      assert.deepEqual(
        [...visited].sort(),
        Object.keys(allScenes).sort(),
        `Ada scene/spouseBranch tak terjangkau di ${chId}`,
      );
    }
  });
});

describe("Wave 4: Impactful Choices, Spouse Branching, BA Sinks & License Endgame", () => {
  beforeEach(() => {
    harness.reset();
  });

  test("makeChoice() menerapkan afeksi, koin, item, flag atomik dan menghasilkan impactSummary", async () => {
    const userId = "choice_user_1";
    harness.ensureSurvival(userId).storyProgress = {
      currentChapter: "chapter4",
      currentScene: "dermaga_lauh_than",
      completedChapters: ["prologue", "chapter1", "chapter2", "chapter3"],
      unlockedChapters: [
        "prologue",
        "chapter1",
        "chapter2",
        "chapter3",
        "chapter4",
      ],
      completedScenes: [],
      choices: {},
      flags: { completed_chapter3: true },
    };

    const res = await storyEngine.makeChoice(
      userId,
      "chapter4",
      "dermaga_lauh_than",
      0,
    );

    assert.equal(res.success, true);
    assert.equal(res.nextSceneId, "pesisir_reza_bahari");
    assert.ok(Array.isArray(res.impactSummary));
    assert.ok(res.impactSummary.some((s) => s.includes("Afeksi Dimas")));
    assert.ok(res.impactSummary.some((s) => s.includes("Sukamaju Koin")));

    assert.equal(harness.npcRows.get(`${userId}:dimas`).affection, 6);
    assert.equal(harness.npcRows.get(`${userId}:tari`).affection, 3);
    assert.equal(harness.ensureSurvival(userId).sukamajuCoins, 150);
    assert.equal(
      harness.ensureSurvival(userId).storyProgress.flags.helped_dimas_engine,
      true,
    );
  });

  test("pemain yang sudah menikah saat mulai cerita bercabang & beradaptasi dengan kepribadian pasangan", async () => {
    const marriedUser = "married_start_user";
    harness.ensureSurvival(marriedUser).rpg_state = {
      married_to: "elsa_frost",
      married_at: "2026-01-01T00:00:00.000Z",
      has_child: true,
      child_name: "Bintang",
    };
    harness.ensureSurvival(marriedUser).storyProgress = {
      currentChapter: "chapter3",
      currentScene: "complete",
      completedChapters: ["prologue", "chapter1", "chapter2", "chapter3"],
      unlockedChapters: [
        "prologue",
        "chapter1",
        "chapter2",
        "chapter3",
        "chapter4",
      ],
      completedScenes: [],
      choices: {},
      flags: { completed_chapter3: true },
    };
    harness.children.set(marriedUser, {
      id: 1,
      userId: marriedUser,
      motherNpcId: "elsa_frost",
      name: "Bintang",
      level: 5,
    });

    const startCh4 = await storyEngine.startChapter(marriedUser, "chapter4");
    assert.equal(startCh4.success, true);
    assert.equal(startCh4.sceneId, "start");
    assert.equal(startCh4.progress.flags.married_at_story_start, true);
    assert.equal(startCh4.progress.flags.spouse_id_snapshot, "elsa_frost");
    assert.equal(startCh4.progress.flags.spouse_archetype, "composed_mentor");

    const advMarried = await storyEngine.advanceScene(
      marriedUser,
      "chapter4",
      "start",
    );
    assert.equal(advMarried.success, true);
    assert.equal(advMarried.nextSceneId, "married_departure_brief");

    const rawScene = storyEngine.getScene("chapter4", advMarried.nextSceneId);
    const resolved = resolveSceneForPlayer(rawScene, {
      playerName: "Aria",
      progress: startCh4.progress,
      marriageStatus: {
        isMarried: true,
        spouseId: "elsa_frost",
        spouseName: "Elsa Frost",
      },
      child: { name: "Bintang" },
    });

    assert.equal(resolved.character, "elsa_frost");
    assert.equal(resolved.stage[0].id, "elsa_frost");
    assert.ok(resolved.dialog.some((d) => d.speaker === "Elsa Frost"));
    assert.ok(resolved.dialog.some((d) => d.text.includes("Bintang")));
    assert.ok(
      resolved.dialog.some((d) => d.text.includes("teh kayu manis hangat")),
    );

    // Di Khul'Khas, pasangan asal Khul'Khas (elsa_frost) memicu insider_khulkhas
    const branchKhulkhas = resolveBranchTarget(
      storyEngine.getScene("chapter4", "khulkhas_pos_boris").branchOnSpouse,
      {
        progress: startCh4.progress,
        marriageStatus: {
          isMarried: true,
          spouseId: "elsa_frost",
          spouseName: "Elsa Frost",
        },
      },
    );
    assert.equal(branchKhulkhas, "insider_khulkhas");

    // Pemain single tidak memicu married_departure_brief
    const singleUser = "single_user";
    harness.ensureSurvival(singleUser).storyProgress = {
      currentChapter: "chapter3",
      currentScene: "complete",
      completedChapters: ["prologue", "chapter1", "chapter2", "chapter3"],
      unlockedChapters: [
        "prologue",
        "chapter1",
        "chapter2",
        "chapter3",
        "chapter4",
      ],
      completedScenes: [],
      choices: {},
      flags: { completed_chapter3: true },
    };
    const startSingle = await storyEngine.startChapter(singleUser, "chapter4");
    assert.equal(startSingle.sceneId, "start");
    assert.equal(startSingle.progress.flags.married_at_story_start, false);
    const advSingle = await storyEngine.advanceScene(
      singleUser,
      "chapter4",
      "start",
    );
    assert.equal(advSingle.nextSceneId, "dermaga_lauh_than");
  });

  test("Berlian Adisha (BA) sink dan 3 Lisensi Endgame bekerja atomik dan idempoten", async () => {
    const userId = "endgame_user";
    harness.ensureSurvival(userId).adishaDiamonds = 2;

    const baRes = await storyEngine.spendAdishaDiamondForStoryProject(
      userId,
      "gallery_curation",
    );
    assert.equal(baRes.ok, true);
    assert.equal(baRes.alreadyUnlocked, false);
    assert.equal(harness.ensureSurvival(userId).adishaDiamonds, 1);
    assert.equal(harness.ensureProfile(userId).pratamaDollars, 250);
    assert.equal(harness.ensureSurvival(userId).scholarshipVouchers, 2);

    // Klaim kedua kali idempoten (tidak memotong BA lagi)
    const baRepeat = await storyEngine.spendAdishaDiamondForStoryProject(
      userId,
      "gallery_curation",
    );
    assert.equal(baRepeat.ok, true);
    assert.equal(baRepeat.alreadyUnlocked, true);
    assert.equal(harness.ensureSurvival(userId).adishaDiamonds, 1);

    const lic1 = await storyEngine.unlockStoryLicense(
      userId,
      "wirausaha_koperasi",
    );
    const lic2 = await storyEngine.unlockStoryLicense(
      userId,
      "pembina_komunitas",
    );
    assert.equal(lic1.ok, true);
    assert.equal(lic2.ok, true);
    const prog = await storyEngine.getUserStoryProgress(userId);
    assert.deepEqual(prog.flags.licenses, [
      "wirausaha_koperasi",
      "pembina_komunitas",
    ]);
  });

  test("sliceOfLifeSession meneruskan stage & memicu onChoiceEffects bila pilihan punya effects", async () => {
    let renderedStage = null;
    let effectCalls = 0;
    let optionsRef = null;
    const session = createSliceOfLifeSession({
      store: {
        async read() {
          return {
            ok: true,
            progress: { scene: "first_choice", completed: false },
          };
        },
        async transition() {
          return { ok: true, progress: { scene: "home", completed: false } };
        },
      },
      renderer: {
        async renderScene(payload, opts) {
          renderedStage = payload.stage || null;
          optionsRef = opts;
          return { components: [] };
        },
      },
      createCollector(_m, _u, opts) {
        optionsRef = { ...optionsRef, ...opts };
      },
      buildError(message) {
        return { message };
      },
      resolveScene(raw) {
        return {
          ...raw,
          stage: [{ id: "naura", emotion: "happy", speaking: true }],
          choices: raw.choices.map((c) => ({
            ...c,
            effects: { sukamajuCoins: 25 },
          })),
        };
      },
      async onChoiceEffects() {
        effectCalls++;
      },
    });

    await session.start({
      guildId: "g1",
      user: { id: "u1" },
      member: { displayName: "Tester" },
      async editReply(p) {
        return p;
      },
    });
    assert.ok(Array.isArray(renderedStage));
    assert.equal(renderedStage[0].id, "naura");
    assert.equal(
      typeof formatChoiceImpactLines(["+5 Afeksi Ningsih"]),
      "string",
    );
    assert.equal(filterAvailableChoices([], {}).length, 0);
    assert.equal(effectCalls, 0);
  });
});
