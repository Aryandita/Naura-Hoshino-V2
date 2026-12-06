"use strict";

const path = require("path");
const fs = require("fs");
const cacheManager = require("../../managers/cacheManager");
const { logger } = require("../../managers/logger");

const CHAPTER_ORDER_FALLBACK = {
  prologue: 0,
  chapter1: 1,
  chapter2: 2,
  chapter3: 3,
  chapter4: 4,
  chapter5: 5,
  chapter6: 6,
};

const STORY_LICENSE_TRACKS = Object.freeze({
  wirausaha_koperasi: {
    id: "wirausaha_koperasi",
    title: "Lisensi Wirausaha & Koperasi Mandiri",
    issuer: "Koperasi Mira & Bupati Rahmat",
    summary:
      "Mengakui kelayakan usaha lintas desa, pengemasan mutu, dan jalur distribusi koperasi antarwilayah.",
    bonusLabel: "Akses kontrak distribusi koperasi & reputasi dagang warga",
  },
  pembina_komunitas: {
    id: "pembina_komunitas",
    title: "Lisensi Pembina & Relawan Komunitas",
    issuer: "Pak Kades Tirto & Naura",
    summary:
      "Mengakui kontribusi gotong royong lintas kawasan, pembinaan warga baru, dan proyek fasilitas umum.",
    bonusLabel: "Penghargaan balai warga & prioritas proyek komunitas",
  },
  ahli_kriya_regional: {
    id: "ahli_kriya_regional",
    title: "Lisensi Ahli Kriya & Riset Wilayah",
    issuer: "Prof. Habibie, Tarek & Elsa Frost",
    summary:
      "Mengakui keahlian terapan di bidang tempa logam dingin, kaca kuarsa, botani, serta kelautan.",
    bonusLabel: "Sertifikat vokasi lintas wilayah & kurasi pameran kriya",
  },
});

const STORY_BA_SINKS = Object.freeze({
  gallery_curation: {
    id: "gallery_curation",
    title: "Kurasi Galeri & Bingkai Kriya Abadi",
    costBa: 1,
    patron: "Mbak Rini, Elsa Frost & Tarek",
    flagKey: "ba_sink_gallery_curation",
    rewardSummary:
      "Membuka Bingkai Warisan Pameran Kriya di galeri serta penghargaan kolektor +250 PD.",
    grantPratamaDollars: 250,
    grantScholarshipVouchers: 2,
  },
  civic_patronage: {
    id: "civic_patronage",
    title: "Patron Proyek Gotong Royong Lintas Kawasan",
    costBa: 1,
    patron: "Pak Kades Tirto, Bram & Dara Rimba",
    flagKey: "ba_sink_civic_patronage",
    rewardSummary:
      "Mendanai penerangan jalur jembatan dan pos relawan, memperoleh +1.500 SC serta Piagam Patron Warga.",
    grantSukamajuCoins: 1500,
    grantScholarshipVouchers: 2,
  },
  vocation_endowment: {
    id: "vocation_endowment",
    title: "Dana Abadi Beasiswa & Magang Vokasi",
    costBa: 1,
    patron: "Prof. Habibie, Bu Ratna & Mira",
    flagKey: "ba_sink_vocation_endowment",
    rewardSummary:
      "Mencetak beasiswa pelatihan vokasi bagi warga muda serta menganugerahkan +5 Voucher Beasiswa (VB) & +250 EXP.",
    grantScholarshipVouchers: 5,
    grantExp: 250,
  },
});

function resolveChapterNumericId(chapterId) {
  if (typeof chapterId === "number" && Number.isFinite(chapterId)) {
    return chapterId;
  }
  if (chapterId === "prologue") return 0;
  const match = /^chapter_?(\d+)$/i.exec(String(chapterId || ""));
  if (match) return Number(match[1]);
  return 1;
}

function uniqueStrings(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item === "string" && item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

/**
 * Story Engine untuk Visual Novel Survival
 * Mengelola progres cerita, branch choices, objective gates, rewards, dan unlock conditions.
 */
class StoryEngine {
  constructor() {
    this.storyChapters = new Map();
    this.loadStoryData();
  }

  loadStoryData() {
    this.storyChapters.clear();
    const storyDir = path.join(__dirname, "../data/story");
    if (fs.existsSync(storyDir)) {
      const files = fs
        .readdirSync(storyDir)
        .filter((f) => f.endsWith(".js"))
        .sort();
      for (const file of files) {
        try {
          const chapter = require(path.join(storyDir, file));
          if (chapter && chapter.chapterId) {
            this.storyChapters.set(chapter.chapterId, chapter);
          }
        } catch (err) {
          logger.error(
            `[StoryEngine] Gagal memuat chapter ${file}: ${err.message}`,
          );
        }
      }
    }
  }

  getChapters() {
    return Array.from(this.storyChapters.values()).sort((a, b) => {
      const orderA =
        typeof a.order === "number"
          ? a.order
          : (CHAPTER_ORDER_FALLBACK[a.chapterId] ?? 99);
      const orderB =
        typeof b.order === "number"
          ? b.order
          : (CHAPTER_ORDER_FALLBACK[b.chapterId] ?? 99);
      if (orderA !== orderB) return orderA - orderB;
      return String(a.chapterId).localeCompare(String(b.chapterId));
    });
  }

  getChapter(chapterId = "prologue") {
    return this.storyChapters.get(chapterId) || null;
  }

  getScene(chapterId = "prologue", sceneId = "start") {
    const chapter = this.getChapter(chapterId);
    if (!chapter || !chapter.scenes) return null;
    return chapter.scenes[sceneId] || chapter.spouseBranches?.[sceneId] || null;
  }

  async _getMarriageContext(userId, survivalOverride = null) {
    try {
      const survival =
        survivalOverride || (await cacheManager.getUserSurvival(userId));
      const familyEngine = require("./familyEngine");
      const marriageStatus = await familyEngine.getMarriageStatus(
        userId,
        survival,
      );
      let child = null;
      if (typeof familyEngine.getChild === "function") {
        child = await familyEngine.getChild(userId).catch(() => null);
      }
      const archetypeObj =
        marriageStatus?.isMarried &&
        typeof familyEngine.getSpousePersonalityArchetype === "function"
          ? familyEngine.getSpousePersonalityArchetype(marriageStatus.spouseId)
          : null;
      return {
        survival,
        marriageStatus: marriageStatus || {
          isMarried: false,
          spouseId: null,
          spouseName: null,
        },
        spouseArchetype: archetypeObj?.id || null,
        child,
      };
    } catch {
      return {
        survival: survivalOverride || null,
        marriageStatus: { isMarried: false, spouseId: null, spouseName: null },
        spouseArchetype: null,
        child: null,
      };
    }
  }

  async ensureStoryStartSnapshot(userId, progressOverride = null) {
    const progress =
      progressOverride || (await this.getUserStoryProgress(userId));
    const flags = progress.flags || {};
    if (flags.story_started) {
      return progress;
    }

    const { marriageStatus, spouseArchetype } =
      await this._getMarriageContext(userId);
    const marriedAtStart = Boolean(
      marriageStatus?.isMarried && marriageStatus?.spouseId,
    );

    const nextFlags = {
      ...flags,
      story_started: true,
      married_at_story_start: marriedAtStart,
      ...(marriedAtStart
        ? {
            spouse_id_snapshot: marriageStatus.spouseId,
            spouse_name_snapshot: marriageStatus.spouseName,
            ...(spouseArchetype ? { spouse_archetype: spouseArchetype } : {}),
          }
        : {}),
    };

    return this.updateUserStoryProgress(userId, { flags: nextFlags });
  }

  async _withUserLock(userId, workFn) {
    if (typeof cacheManager.withLock === "function") {
      return cacheManager.withLock(`story:${userId}`, 5000, workFn);
    }
    return workFn();
  }

  /**
   * Normalisasi progres cerita agar kompatibel penuh dengan pemain lama yang
   * sudah menyelesaikan prolog (baik lewat prologue.js, sliceOfLifePrologueV1,
   * maupun tabel terisolasi SliceOfLifeProgressV1).
   */
  normalizeProgress(rawProgress, options = {}) {
    const base =
      rawProgress &&
      typeof rawProgress === "object" &&
      !Array.isArray(rawProgress)
        ? rawProgress
        : {};
    const flags =
      base.flags && typeof base.flags === "object" && !Array.isArray(base.flags)
        ? { ...base.flags }
        : {};
    const choices =
      base.choices &&
      typeof base.choices === "object" &&
      !Array.isArray(base.choices)
        ? { ...base.choices }
        : {};
    const completedScenes = uniqueStrings(base.completedScenes);
    const unlockedBackstories = uniqueStrings(base.unlockedBackstories);
    const completedChapters = uniqueStrings(base.completedChapters);
    const unlockedChapters = uniqueStrings([
      "prologue",
      ...(base.unlockedChapters || []),
    ]);
    const clearedGates =
      base.clearedGates &&
      typeof base.clearedGates === "object" &&
      !Array.isArray(base.clearedGates)
        ? { ...base.clearedGates }
        : {};
    const claimedRewards =
      base.claimedRewards &&
      typeof base.claimedRewards === "object" &&
      !Array.isArray(base.claimedRewards)
        ? { ...base.claimedRewards }
        : {};

    let currentChapter = base.currentChapter || "prologue";
    if (typeof currentChapter === "number") {
      currentChapter =
        currentChapter <= 0 ? "prologue" : `chapter${currentChapter}`;
    } else if (
      typeof currentChapter === "string" &&
      /^chapter_\d+$/i.test(currentChapter)
    ) {
      currentChapter = currentChapter.replace("_", "");
    }
    if (!this.storyChapters.has(currentChapter)) {
      currentChapter = "prologue";
    }

    const chapterObj = this.getChapter(currentChapter);
    let currentScene = base.currentScene || chapterObj?.startScene || "start";
    if (chapterObj && chapterObj.scenes && !chapterObj.scenes[currentScene]) {
      currentScene = chapterObj.startScene || "start";
    }

    const legacyPrologueCompleted =
      Boolean(flags.completed_prologue) ||
      Boolean(base.sliceOfLifePrologueV1?.completed) ||
      Boolean(options.isolatedPrologueCompleted) ||
      completedChapters.includes("prologue") ||
      completedScenes.includes("chapter1_start") ||
      completedScenes.includes("prologue_registration") ||
      (currentChapter === "prologue" && currentScene === "chapter1_start") ||
      (currentChapter !== "prologue" && this.storyChapters.has(currentChapter));

    if (legacyPrologueCompleted) {
      if (!completedChapters.includes("prologue")) {
        completedChapters.push("prologue");
      }
      if (!flags.completed_prologue) {
        flags.completed_prologue = true;
      }
      if (!unlockedChapters.includes("chapter1")) {
        unlockedChapters.push("chapter1");
      }
    }

    if (
      flags.completed_chapter1 ||
      completedChapters.includes("chapter1") ||
      currentChapter === "chapter2" ||
      currentChapter === "chapter3"
    ) {
      if (!completedChapters.includes("chapter1")) {
        completedChapters.push("chapter1");
      }
      if (!unlockedChapters.includes("chapter2")) {
        unlockedChapters.push("chapter2");
      }
    }

    if (
      flags.completed_chapter2 ||
      completedChapters.includes("chapter2") ||
      currentChapter === "chapter3"
    ) {
      if (!completedChapters.includes("chapter2")) {
        completedChapters.push("chapter2");
      }
      if (!unlockedChapters.includes("chapter3")) {
        unlockedChapters.push("chapter3");
      }
    }

    if (flags.completed_chapter3 && !completedChapters.includes("chapter3")) {
      completedChapters.push("chapter3");
    }

    for (const num of [4, 5, 6]) {
      const chKey = `chapter${num}`;
      const flagKey = `completed_${chKey}`;
      if (flags[flagKey] && !completedChapters.includes(chKey)) {
        completedChapters.push(chKey);
      }
    }

    // Unlock chained chapters dynamically based on unlockRequirement
    for (const ch of this.getChapters()) {
      const reqChapters = ch.unlockRequirement?.completedChapters || [];
      if (
        reqChapters.length > 0 &&
        reqChapters.every((reqId) => completedChapters.includes(reqId)) &&
        !unlockedChapters.includes(ch.chapterId)
      ) {
        unlockedChapters.push(ch.chapterId);
      }
    }

    return {
      ...base,
      currentChapter,
      currentScene,
      completedScenes,
      completedChapters,
      unlockedChapters,
      unlockedBackstories,
      clearedGates,
      claimedRewards,
      choices,
      flags,
    };
  }

  /**
   * Dapatkan progres cerita user
   */
  async getUserStoryProgress(userId, options = {}) {
    const survival = await cacheManager.getUserSurvival(userId);
    if (survival && survival.storyProgress) {
      let sp = survival.storyProgress;
      if (typeof sp === "string") {
        try {
          sp = JSON.parse(sp);
        } catch (_) {
          sp = null;
        }
      }
      if (sp && typeof sp === "object" && !Array.isArray(sp)) {
        return this.normalizeProgress(sp, options);
      }
    }

    // Fallback ke model StoryProgress jika ada di database
    try {
      const StoryProgress = require("../../models/StoryProgress");
      const record = await StoryProgress.findOne({ where: { userId } });
      if (record) {
        const mappedChapter =
          typeof record.currentChapter === "number"
            ? record.currentChapter <= 0
              ? "prologue"
              : `chapter${record.currentChapter}`
            : "prologue";
        return this.normalizeProgress(
          {
            currentChapter: mappedChapter,
            currentScene: "start",
            completedScenes: Array.isArray(record.completedScenes)
              ? record.completedScenes
              : [],
            unlockedBackstories: Array.isArray(record.unlockedBackstories)
              ? record.unlockedBackstories
              : [],
            choices: record.choices || {},
            flags: record.flags || {},
          },
          options,
        );
      }
    } catch (e) {
      logger.debug(
        "[StoryEngine] Fallback query StoryProgress: " + (e?.message || e),
      );
    }

    return this.normalizeProgress({}, options);
  }

  /**
   * Update progres cerita
   */
  async updateUserStoryProgress(userId, updates) {
    const fallback = await this.getUserStoryProgress(userId);
    const result = await cacheManager.mutateUserSurvivalJson(
      userId,
      "storyProgress",
      (raw) => {
        let current = raw;
        if (typeof current === "string") {
          try {
            current = JSON.parse(current);
          } catch {
            return null;
          }
        }
        if (current == null) current = fallback;
        if (typeof current !== "object" || Array.isArray(current)) return null;
        return { ...fallback, ...current, ...updates };
      },
    );
    if (!result?.ok) throw new Error("Gagal menyimpan progres cerita");
    const newProgress = result.value;

    // Sinkronisasi ke model StoryProgress
    try {
      const StoryProgress = require("../../models/StoryProgress");
      const chapterObj = this.getChapter(newProgress.currentChapter);
      await StoryProgress.upsert({
        userId,
        currentArc: chapterObj?.arc || 1,
        currentChapter: resolveChapterNumericId(newProgress.currentChapter),
        completedScenes: newProgress.completedScenes || [],
        flags: newProgress.flags || {},
        choices: newProgress.choices || {},
        unlockedBackstories: newProgress.unlockedBackstories || [],
      });
    } catch (err) {
      logger.debug(
        "[StoryEngine] Sinkronisasi StoryProgress database: " +
          (err?.message || err),
      );
    }

    return newProgress;
  }

  isChapterUnlocked(progress, chapterId) {
    const normalized = this.normalizeProgress(progress);
    if (chapterId === "prologue") return true;
    if (normalized.unlockedChapters.includes(chapterId)) return true;
    const chapter = this.getChapter(chapterId);
    if (!chapter) return false;
    const reqs = chapter.unlockRequirement?.completedChapters || [];
    return reqs.every((id) => normalized.completedChapters.includes(id));
  }

  isChapterCompleted(progress, chapterId) {
    const normalized = this.normalizeProgress(progress);
    return normalized.completedChapters.includes(chapterId);
  }

  /**
   * Daftar semua chapter beserta status terbuka/selesai untuk tampilan UI.
   */
  getChapterStates(progress) {
    const normalized = this.normalizeProgress(progress);
    return this.getChapters().map((ch) => ({
      chapterId: ch.chapterId,
      order: ch.order ?? CHAPTER_ORDER_FALLBACK[ch.chapterId] ?? 99,
      arc: ch.arc || 1,
      arcName: ch.arcName || "Fajar di Lembah Permata",
      region: ch.region || "Desa Sukamaju",
      title: ch.title,
      summary: ch.summary || "",
      unlocked: this.isChapterUnlocked(normalized, ch.chapterId),
      completed: this.isChapterCompleted(normalized, ch.chapterId),
      isCurrent: normalized.currentChapter === ch.chapterId,
      unlockRequirement: ch.unlockRequirement || null,
    }));
  }

  /**
   * Tentukan chapter & scene lanjutan yang paling tepat (termasuk transisi
   * otomatis dari prolog yang sudah selesai ke Chapter 1).
   */
  getResumeTarget(progress) {
    const normalized = this.normalizeProgress(progress);
    const currentId = normalized.currentChapter;
    const currentChapter = this.getChapter(currentId);

    if (
      currentId === "prologue" &&
      this.isChapterCompleted(normalized, "prologue") &&
      !this.isChapterCompleted(normalized, "chapter1") &&
      this.getChapter("chapter1")
    ) {
      return {
        chapterId: "chapter1",
        sceneId: this.getChapter("chapter1").startScene || "start",
        autoTransitionFromPrologue: true,
      };
    }

    const nextSequential = this.getChapters().find(
      (ch) =>
        ch.chapterId !== currentId &&
        this.isChapterUnlocked(normalized, ch.chapterId) &&
        !this.isChapterCompleted(normalized, ch.chapterId) &&
        (ch.unlockRequirement?.completedChapters || []).includes(currentId),
    );
    const resolvedNextId =
      currentChapter?.nextChapter || nextSequential?.chapterId;

    if (
      currentChapter &&
      this.isChapterCompleted(normalized, currentId) &&
      resolvedNextId &&
      this.isChapterUnlocked(normalized, resolvedNextId) &&
      !this.isChapterCompleted(normalized, resolvedNextId)
    ) {
      const nextCh = this.getChapter(resolvedNextId);
      return {
        chapterId: resolvedNextId,
        sceneId: nextCh?.startScene || "start",
        autoTransitionFromChapter: currentId,
      };
    }

    const safeSceneId =
      currentChapter?.scenes?.[normalized.currentScene] ||
      currentChapter?.spouseBranches?.[normalized.currentScene]
        ? normalized.currentScene
        : currentChapter?.startScene || "start";
    return {
      chapterId: currentId,
      sceneId: safeSceneId,
      autoTransitionFromPrologue: false,
    };
  }

  /**
   * Sinkronkan penyelesaian prolog (misalnya dari SliceOfLifeProgressV1)
   * ke storyProgress agar Chapter 1 langsung terbuka tanpa kehilangan data lama.
   */
  async syncPrologueCompletion(userId) {
    return this._withUserLock(userId, async () => {
      const current = await this.getUserStoryProgress(userId);
      const nextCompleted = uniqueStrings([
        ...current.completedChapters,
        "prologue",
      ]);
      const nextUnlocked = uniqueStrings([
        ...current.unlockedChapters,
        "prologue",
        "chapter1",
      ]);
      const nextFlags = { ...current.flags, completed_prologue: true };
      const shouldAdvanceChapter = current.currentChapter === "prologue";

      return this.updateUserStoryProgress(userId, {
        currentChapter: shouldAdvanceChapter
          ? "chapter1"
          : current.currentChapter,
        currentScene: shouldAdvanceChapter
          ? this.getChapter("chapter1")?.startScene || "start"
          : current.currentScene,
        completedChapters: nextCompleted,
        unlockedChapters: nextUnlocked,
        flags: nextFlags,
      });
    });
  }

  /**
   * Masuk atau mulai ulang sebuah chapter yang sudah terbuka.
   */
  async startChapter(userId, chapterId) {
    const chapter = this.getChapter(chapterId);
    if (!chapter) {
      return {
        success: false,
        reason: "not_found",
        error: "Chapter tidak ditemukan.",
      };
    }

    return this._withUserLock(userId, async () => {
      const progress = await this.getUserStoryProgress(userId);
      if (!this.isChapterUnlocked(progress, chapterId)) {
        const reqList = chapter.unlockRequirement?.completedChapters || [];
        const reqTitles = reqList
          .map((id) => this.getChapter(id)?.title || id)
          .join(", ");
        return {
          success: false,
          reason: "locked",
          error: reqTitles
            ? `Selesaikan ${reqTitles} terlebih dahulu untuk membuka chapter ini.`
            : "Chapter ini belum terbuka.",
        };
      }

      const startScene = chapter.startScene || "start";
      const snapshotProgress = await this.ensureStoryStartSnapshot(
        userId,
        progress,
      );

      const nextUnlocked = uniqueStrings([
        ...snapshotProgress.unlockedChapters,
        chapterId,
      ]);
      const updated = await this.updateUserStoryProgress(userId, {
        currentChapter: chapterId,
        currentScene: startScene,
        unlockedChapters: nextUnlocked,
      });

      return {
        success: true,
        chapterId,
        sceneId: startScene,
        chapter,
        scene: this.getScene(chapterId, startScene),
        progress: updated,
      };
    });
  }

  /**
   * Cek apakah scene sudah selesai
   */
  isSceneCompleted(progress, sceneId) {
    return progress.completedScenes.includes(sceneId);
  }

  /**
   * Tandai scene sebagai selesai
   */
  async markSceneCompleted(userId, sceneId) {
    const progress = await this.getUserStoryProgress(userId);
    if (!progress.completedScenes.includes(sceneId)) {
      progress.completedScenes.push(sceneId);
      await this.updateUserStoryProgress(userId, {
        completedScenes: progress.completedScenes,
      });
    }
  }

  /**
   * Set story flag untuk conditional branching
   */
  async setStoryFlag(userId, flagName, value) {
    const progress = await this.getUserStoryProgress(userId);
    progress.flags[flagName] = value;
    await this.updateUserStoryProgress(userId, { flags: progress.flags });
  }

  /**
   * Get story flag value
   */
  async getStoryFlag(userId, flagName) {
    const progress = await this.getUserStoryProgress(userId);
    return progress.flags[flagName];
  }

  /**
   * Record user choice untuk branching
   */
  async recordChoice(userId, choicePointId, choiceValue) {
    const progress = await this.getUserStoryProgress(userId);
    progress.choices[choicePointId] = choiceValue;
    await this.updateUserStoryProgress(userId, { choices: progress.choices });
  }

  async applyChoiceEffects(userId, effects) {
    const impactSummary = [];
    const applied = {
      affection: {},
      flags: {},
      sukamajuCoins: 0,
      pratamaDollars: 0,
      scholarshipVouchers: 0,
      adishaDiamonds: 0,
      exp: 0,
      items: [],
      licenseTrack: null,
    };

    if (!effects || typeof effects !== "object") {
      return { impactSummary, applied };
    }

    const flagUpdates = {};
    if (typeof effects.flag === "string" && effects.flag) {
      flagUpdates[effects.flag] = true;
    }
    if (effects.flags && typeof effects.flags === "object") {
      Object.assign(flagUpdates, effects.flags);
    }

    if (effects.licenseTrack && STORY_LICENSE_TRACKS[effects.licenseTrack]) {
      const track = STORY_LICENSE_TRACKS[effects.licenseTrack];
      const progress = await this.getUserStoryProgress(userId);
      const prevLicenses = Array.isArray(progress.flags?.licenses)
        ? progress.flags.licenses
        : [];
      const nextLicenses = uniqueStrings([...prevLicenses, track.id]);
      flagUpdates.licenses = nextLicenses;
      flagUpdates[`license_${track.id}`] = true;
      applied.licenseTrack = track.id;
      impactSummary.push(`Lisensi Terbuka: ${track.title}`);
    }

    if (Object.keys(flagUpdates).length > 0) {
      const progress = await this.getUserStoryProgress(userId);
      await this.updateUserStoryProgress(userId, {
        flags: { ...progress.flags, ...flagUpdates },
      });
      applied.flags = flagUpdates;
    }

    const affectionDeltas = {};
    for (const [key, val] of Object.entries(effects)) {
      if (key.startsWith("affection_") && Number.isFinite(Number(val))) {
        const npcId = key.slice("affection_".length);
        affectionDeltas[npcId] = (affectionDeltas[npcId] || 0) + Number(val);
      }
    }
    if (effects.affection && typeof effects.affection === "object") {
      for (const [npcId, val] of Object.entries(effects.affection)) {
        if (Number.isFinite(Number(val)) && Number(val) !== 0) {
          affectionDeltas[npcId] = (affectionDeltas[npcId] || 0) + Number(val);
        }
      }
    }

    let npcCatalog = {};
    try {
      npcCatalog = require("../data/npcs");
    } catch {
      npcCatalog = {};
    }

    for (const [npcId, delta] of Object.entries(affectionDeltas)) {
      if (!delta) continue;
      try {
        const UserNPC = require("../../models/UserNPC");
        const [npcData] = await UserNPC.findOrCreate({
          where: { userId, npcId },
          defaults: { affection: 0, relationshipLevel: 0 },
        });
        const nextAffection = Math.min(
          500,
          Math.max(0, (Number(npcData.affection) || 0) + delta),
        );
        npcData.affection = nextAffection;
        const npcMeta = npcCatalog[npcId];
        if ((npcData.relationshipLevel || 0) < 4) {
          if (nextAffection >= 30 && npcData.relationshipLevel < 1) {
            npcData.relationshipLevel = 1;
          }
          if (nextAffection >= 60 && npcData.relationshipLevel < 2) {
            npcData.relationshipLevel = 2;
          }
          if (
            nextAffection >= 90 &&
            npcMeta?.type === "romansa" &&
            npcData.relationshipLevel < 3
          ) {
            npcData.relationshipLevel = 3;
          }
        }
        await npcData.save({ fields: ["affection", "relationshipLevel"] });
        applied.affection[npcId] = delta;
        const npcLabel = npcMeta?.name || npcId;
        impactSummary.push(
          `${delta > 0 ? "+" : ""}${delta} Afeksi ${npcLabel}`,
        );
      } catch (e) {
        logger.debug(
          "[StoryEngine] Gagal update afeksi dari choice: " + e.message,
        );
      }
    }

    const scDelta = Number(effects.sukamajuCoins ?? effects.starFragments ?? 0);
    if (scDelta > 0) {
      await cacheManager
        .incrementUserSurvival(userId, { sukamajuCoins: scDelta })
        .catch(() => {});
      applied.sukamajuCoins = scDelta;
      impactSummary.push(`+${scDelta} Sukamaju Koin (SC)`);
    }

    const pdDelta = Number(effects.pratamaDollars ?? 0);
    if (pdDelta > 0) {
      await cacheManager
        .incrementUserProfile(userId, { pratamaDollars: pdDelta })
        .catch(() => {});
      applied.pratamaDollars = pdDelta;
      impactSummary.push(`+${pdDelta} Pratama Dollar (PD)`);
    }

    const vbDelta = Number(effects.scholarshipVouchers ?? 0);
    if (vbDelta > 0) {
      await cacheManager
        .incrementUserSurvival(userId, { scholarshipVouchers: vbDelta })
        .catch(() => {});
      applied.scholarshipVouchers = vbDelta;
      impactSummary.push(`+${vbDelta} Voucher Beasiswa (VB)`);
    }

    const baDelta = Number(effects.adishaDiamonds ?? 0);
    if (baDelta > 0) {
      await cacheManager
        .incrementUserSurvival(userId, { adishaDiamonds: baDelta })
        .catch(() => {});
      applied.adishaDiamonds = baDelta;
      impactSummary.push(`+${baDelta} Berlian Adisha (BA)`);
    }

    if (Array.isArray(effects.items) && effects.items.length > 0) {
      try {
        const { addItemsAtomic } = require("./inventoryHelper");
        const allItems = require("../data/items");
        const itemsToAdd = effects.items
          .filter((entry) => entry && entry.id)
          .map((entry) => {
            const meta = allItems.find((it) => it && it.id === entry.id);
            return {
              id: entry.id,
              name: entry.name || meta?.name || entry.id,
              amount: Math.max(1, Number(entry.amount) || 1),
              category: meta?.category || "special",
            };
          });
        if (itemsToAdd.length > 0) {
          const added = await addItemsAtomic(userId, itemsToAdd);
          if (added?.ok) {
            applied.items = itemsToAdd;
            for (const item of itemsToAdd) {
              impactSummary.push(`+${item.amount}x ${item.name}`);
            }
          }
        }
      } catch (e) {
        logger.debug(
          "[StoryEngine] Gagal tambah item pilihan: " + (e?.message || e),
        );
      }
    }

    const expDelta = Number(effects.exp ?? 0);
    if (expDelta > 0) {
      try {
        const leveling = require("./survivalLeveling");
        await leveling.addPlayerXP(userId, expDelta);
        applied.exp = expDelta;
        impactSummary.push(`+${expDelta} EXP Survival`);
      } catch (e) {
        logger.debug(
          "[StoryEngine] Gagal tambah EXP pilihan: " + (e?.message || e),
        );
      }
    }

    return { impactSummary, applied };
  }

  async _applyChoiceEffects(userId, effects) {
    return this.applyChoiceEffects(userId, effects);
  }

  getStoryLicenseTracks() {
    return Object.values(STORY_LICENSE_TRACKS);
  }

  getStoryBaSinks() {
    return Object.values(STORY_BA_SINKS);
  }

  async unlockStoryLicense(userId, trackId) {
    const track = STORY_LICENSE_TRACKS[trackId];
    if (!track) {
      return { ok: false, reason: "invalid_license" };
    }
    return this._withUserLock(userId, async () => {
      const progress = await this.getUserStoryProgress(userId);
      const currentLicenses = Array.isArray(progress.flags?.licenses)
        ? progress.flags.licenses
        : [];
      const alreadyOwned = currentLicenses.includes(trackId);
      if (alreadyOwned) {
        return { ok: true, alreadyOwned: true, track, progress };
      }
      const nextLicenses = uniqueStrings([...currentLicenses, trackId]);
      const updated = await this.updateUserStoryProgress(userId, {
        flags: {
          ...progress.flags,
          licenses: nextLicenses,
          [`license_${trackId}`]: true,
        },
      });
      return { ok: true, alreadyOwned: false, track, progress: updated };
    });
  }

  async spendAdishaDiamondForStoryProject(userId, sinkId) {
    const sink = STORY_BA_SINKS[sinkId];
    if (!sink) {
      return { ok: false, reason: "invalid_sink" };
    }
    return this._withUserLock(userId, async () => {
      const progress = await this.getUserStoryProgress(userId);
      if (progress.flags?.[sink.flagKey]) {
        return { ok: true, alreadyUnlocked: true, sink, progress };
      }

      if (typeof cacheManager.debitUserSurvival !== "function") {
        return { ok: false, reason: "debit_unavailable" };
      }
      const debit = await cacheManager.debitUserSurvival(
        userId,
        "adishaDiamonds",
        sink.costBa,
      );
      if (!debit?.ok) {
        return {
          ok: false,
          reason: "insufficient_ba",
          requiredBa: sink.costBa,
          sink,
        };
      }

      if (typeof cacheManager.mutateUserSurvivalJson === "function") {
        await cacheManager.mutateUserSurvivalJson(
          userId,
          "rpg_state",
          (cur) => {
            const base = cur && typeof cur === "object" ? cur : {};
            const unlockedProjects = Array.isArray(base.ba_story_projects)
              ? [...base.ba_story_projects]
              : [];
            if (!unlockedProjects.includes(sink.id)) {
              unlockedProjects.push(sink.id);
            }
            return {
              ...base,
              ba_story_projects: unlockedProjects,
            };
          },
        );
      }

      const survivalDeltas = {};
      if (sink.grantSukamajuCoins > 0) {
        survivalDeltas.sukamajuCoins = sink.grantSukamajuCoins;
      }
      if (sink.grantScholarshipVouchers > 0) {
        survivalDeltas.scholarshipVouchers = sink.grantScholarshipVouchers;
      }
      if (Object.keys(survivalDeltas).length > 0) {
        await cacheManager
          .incrementUserSurvival(userId, survivalDeltas)
          .catch(() => {});
      }
      if (sink.grantPratamaDollars > 0) {
        await cacheManager
          .incrementUserProfile(userId, {
            pratamaDollars: sink.grantPratamaDollars,
          })
          .catch(() => {});
      }
      if (sink.grantExp > 0) {
        try {
          const leveling = require("./survivalLeveling");
          await leveling.addPlayerXP(userId, sink.grantExp);
        } catch {}
      }

      const updated = await this.updateUserStoryProgress(userId, {
        flags: {
          ...progress.flags,
          [sink.flagKey]: true,
        },
      });

      return {
        ok: true,
        alreadyUnlocked: false,
        spentBa: sink.costBa,
        sink,
        progress: updated,
      };
    });
  }

  /**
   * Evaluasi syarat objektif Survival secara murni tanpa mutasi.
   */
  evaluateObjective(objective, context = {}) {
    if (!objective) {
      return {
        met: true,
        checks: [],
        missing: [],
        consumePlan: [],
        guidance: "",
        suggestedCommands: [],
      };
    }

    const { safeParseInventory, countStack } = require("./inventoryHelper");
    const survival = context.survival || {};
    const profile = context.profile || {};
    const inventory = Array.isArray(context.inventory)
      ? context.inventory
      : safeParseInventory(profile.inventory);

    const checks = [];
    const missing = [];
    const consumePlan = [];

    if (objective.minLevel) {
      const currentLevel = Number(survival.survival_level) || 1;
      const ok = currentLevel >= objective.minLevel;
      const entry = {
        type: "level",
        label: `Level Survival ${objective.minLevel}`,
        current: currentLevel,
        required: objective.minLevel,
        ok,
        hint: "Tingkatkan EXP lewat `/survival gather mine`, `/survival gather chop`, atau `/survival rpg combat dungeon`.",
      };
      checks.push(entry);
      if (!ok) missing.push(entry);
    }

    if (objective.minDungeonFloor) {
      const currentFloor = Number(profile.dungeon_floor) || 1;
      const ok = currentFloor >= objective.minDungeonFloor;
      const entry = {
        type: "dungeon_floor",
        label: `Dungeon Lantai ${objective.minDungeonFloor}+`,
        current: currentFloor,
        required: objective.minDungeonFloor,
        ok,
        hint: `Taklukkan lantai dungeon sebelumnya lewat \`/survival rpg combat dungeon\`.`,
      };
      checks.push(entry);
      if (!ok) missing.push(entry);
    }

    if (objective.minSukamajuCoins) {
      const currentSc = Number(
        survival.sukamajuCoins ?? survival.starFragments ?? 0,
      );
      const ok = currentSc >= objective.minSukamajuCoins;
      const entry = {
        type: "sukamajuCoins",
        label: `${objective.minSukamajuCoins} Sukamaju Koin (SC)`,
        current: currentSc,
        required: objective.minSukamajuCoins,
        ok,
        hint: "Kumpulkan SC lewat `/survival gather collect` atau `/survival rpg quest`.",
      };
      checks.push(entry);
      if (!ok) missing.push(entry);
    }

    for (const reqItem of objective.items || []) {
      const candidates =
        Array.isArray(reqItem.aliases) && reqItem.aliases.length > 0
          ? reqItem.aliases
          : [reqItem.id];
      const needed = Math.max(1, Number(reqItem.amount) || 1);
      let remaining = needed;
      let totalHave = 0;

      for (const candidateId of candidates) {
        const count = countStack(inventory, candidateId);
        totalHave += count;
        if (remaining > 0 && count > 0) {
          const take = Math.min(count, remaining);
          consumePlan.push({ id: candidateId, amount: take });
          remaining -= take;
        }
      }

      const ok = totalHave >= needed;
      const entry = {
        type: "item",
        id: reqItem.id,
        aliases: candidates,
        label: reqItem.label || reqItem.id,
        current: totalHave,
        required: needed,
        ok,
        hint:
          reqItem.hint ||
          "Kumpulkan bahan yang dibutuhkan lewat perintah `/survival`.",
      };
      checks.push(entry);
      if (!ok) missing.push(entry);
    }

    return {
      met: missing.length === 0,
      checks,
      missing,
      consumePlan,
      guidance: objective.guidance || "",
      suggestedCommands: Array.isArray(objective.suggestedCommands)
        ? objective.suggestedCommands
        : [],
    };
  }

  /**
   * Klaim hadiah & status penyelesaian chapter secara idempoten.
   */
  async claimChapterCompletion(userId, chapterId) {
    const chapter = this.getChapter(chapterId);
    if (!chapter)
      return { alreadyClaimed: true, granted: null, nextChapter: null };

    const endScene =
      Object.values(chapter.scenes || {}).find((s) => s.end) || null;
    const reward = endScene?.reward || chapter.reward || {};
    const onComplete = endScene?.onComplete || {};
    const nextChapter =
      endScene?.nextChapter ??
      chapter.nextChapter ??
      onComplete.unlockNext ??
      null;

    let shouldGrantReward = false;

    const existing = await this.getUserStoryProgress(userId);
    if (!existing.claimedRewards?.[chapterId]) {
      shouldGrantReward = Boolean(
        reward &&
        (reward.items?.length ||
          reward.item ||
          reward.sukamajuCoins ||
          reward.starFragments ||
          reward.pratamaDollars ||
          reward.scholarshipVouchers ||
          reward.exp),
      );
    }

    const nextCompletedScenes = uniqueStrings([
      ...existing.completedScenes,
      ...(Array.isArray(onComplete.markCompleted)
        ? onComplete.markCompleted
        : []),
      ...(endScene ? [`${chapterId}:${endScene.id}`, endScene.id] : []),
    ]);
    const nextCompletedChapters = uniqueStrings([
      ...existing.completedChapters,
      chapterId,
    ]);
    const nextUnlockedChapters = uniqueStrings([
      ...existing.unlockedChapters,
      chapterId,
      ...(nextChapter ? [nextChapter] : []),
    ]);
    const nextFlags = {
      ...existing.flags,
      ...(onComplete.setFlag && typeof onComplete.setFlag === "object"
        ? onComplete.setFlag
        : {}),
      [`completed_${chapterId}`]: true,
    };
    const nextClaimedRewards = {
      ...existing.claimedRewards,
      [chapterId]: true,
    };

    const updatedProgress = await this.updateUserStoryProgress(userId, {
      completedScenes: nextCompletedScenes,
      completedChapters: nextCompletedChapters,
      unlockedChapters: nextUnlockedChapters,
      flags: nextFlags,
      claimedRewards: nextClaimedRewards,
    });

    if (!shouldGrantReward) {
      return {
        alreadyClaimed: true,
        granted: null,
        nextChapter,
        progress: updatedProgress,
      };
    }

    const granted = {
      items: [],
      sukamajuCoins: 0,
      pratamaDollars: 0,
      scholarshipVouchers: 0,
      exp: 0,
      levelResult: null,
    };

    // 1. Item rewards via atomic inventoryHelper
    const rawRewardItems = Array.isArray(reward.items)
      ? reward.items
      : reward.item
        ? [{ id: reward.item, amount: reward.amount || 1 }]
        : [];
    if (rawRewardItems.length > 0) {
      const { addItemsAtomic } = require("./inventoryHelper");
      const allItems = require("../data/items");
      const itemsToAdd = rawRewardItems.map((entry) => {
        const meta = allItems.find((it) => it && it.id === entry.id);
        return {
          id: entry.id,
          name: entry.name || meta?.name || entry.id,
          amount: Math.max(1, Number(entry.amount) || 1),
          category: meta?.category || "special",
        };
      });
      const added = await addItemsAtomic(userId, itemsToAdd);
      if (added?.ok) {
        granted.items = itemsToAdd;
      }
    }

    // 2. Currency rewards via atomic currency module
    const currency = require("./currency");
    const scAmount = Number(reward.sukamajuCoins ?? reward.starFragments ?? 0);
    if (scAmount > 0) {
      await currency.reward(currency.FRAGMENT, { userId }, scAmount);
      granted.sukamajuCoins = scAmount;
    }
    const pdAmount = Number(reward.pratamaDollars ?? 0);
    if (pdAmount > 0) {
      await currency.reward(currency.COIN, { userId }, pdAmount);
      granted.pratamaDollars = pdAmount;
    }
    const vbAmount = Number(reward.scholarshipVouchers ?? 0);
    if (vbAmount > 0) {
      await currency.reward(currency.COUPON, { userId }, vbAmount);
      granted.scholarshipVouchers = vbAmount;
    }
    const baAmount = Number(reward.adishaDiamonds ?? 0);
    if (baAmount > 0) {
      await currency.reward(currency.DIAMOND, { userId }, baAmount);
      granted.adishaDiamonds = baAmount;
    }

    // 3. Survival XP reward via survivalLeveling
    const expAmount = Number(reward.exp || 0);
    if (expAmount > 0) {
      const leveling = require("./survivalLeveling");
      granted.levelResult = await leveling.addPlayerXP(userId, expAmount);
      granted.exp = expAmount;
    }

    return {
      alreadyClaimed: false,
      granted,
      nextChapter,
      progress: updatedProgress,
    };
  }

  /**
   * Verifikasi dan konsumsi objektif Survival pada scene gerbang, lalu lanjut ke nextScene.
   */
  async submitObjective(userId, chapterId, sceneId) {
    const scene = this.getScene(chapterId, sceneId);
    if (!scene || !scene.objective) {
      return {
        success: false,
        error: "Objektif tidak ditemukan pada adegan ini.",
      };
    }

    return this._withUserLock(userId, async () => {
      const progress = await this.getUserStoryProgress(userId);
      const gateKey = `${chapterId}:${sceneId}`;
      const objective = scene.objective;

      if (!progress.clearedGates?.[gateKey]) {
        const profile = await cacheManager.getUserProfile(userId);
        const survival = await cacheManager.getUserSurvival(userId);
        const evalResult = this.evaluateObjective(objective, {
          profile,
          survival,
        });

        if (!evalResult.met) {
          return {
            success: false,
            met: false,
            ...evalResult,
          };
        }

        if (
          objective.consumeItems !== false &&
          evalResult.consumePlan.length > 0
        ) {
          const { takeItemsAtomic } = require("./inventoryHelper");
          const taken = await takeItemsAtomic(userId, evalResult.consumePlan);
          if (!taken?.ok) {
            return {
              success: false,
              met: false,
              reason: taken?.reason || "not_enough",
              ...evalResult,
            };
          }
        }
      }

      const nextSceneId = objective.nextScene || null;
      const nextCompletedScenes = uniqueStrings([
        ...progress.completedScenes,
        gateKey,
        sceneId,
      ]);
      const nextClearedGates = {
        ...progress.clearedGates,
        [gateKey]: true,
      };

      const updatedProgress = await this.updateUserStoryProgress(userId, {
        currentChapter: chapterId,
        currentScene: nextSceneId || sceneId,
        completedScenes: nextCompletedScenes,
        clearedGates: nextClearedGates,
      });

      const nextScene = nextSceneId
        ? this.getScene(chapterId, nextSceneId)
        : null;
      let completion = null;
      if (nextScene?.end) {
        completion = await this.claimChapterCompletion(userId, chapterId);
      }

      return {
        success: true,
        met: true,
        nextSceneId,
        nextScene,
        completion,
        progress: completion?.progress || updatedProgress,
      };
    });
  }

  /**
   * Lanjutkan scene linear (tanpa pilihan cabang) atau selesaikan scene akhir.
   */
  async advanceScene(userId, chapterId, sceneId) {
    const chapter = this.getChapter(chapterId);
    const scene = this.getScene(chapterId, sceneId);
    if (!chapter || !scene) {
      return { success: false, error: "Adegan tidak ditemukan." };
    }

    if (scene.objective) {
      return this.submitObjective(userId, chapterId, sceneId);
    }

    if (Array.isArray(scene.choices) && scene.choices.length > 0) {
      return { success: false, error: "Adegan ini memerlukan pilihan cabang." };
    }

    return this._withUserLock(userId, async () => {
      const progress = await this.getUserStoryProgress(userId);
      const nextCompletedScenes = uniqueStrings([
        ...progress.completedScenes,
        `${chapterId}:${sceneId}`,
        sceneId,
      ]);

      if (scene.end || !scene.nextScene) {
        await this.updateUserStoryProgress(userId, {
          completedScenes: nextCompletedScenes,
        });
        const completion = await this.claimChapterCompletion(userId, chapterId);
        return {
          success: true,
          chapterCompleted: true,
          nextChapter: completion.nextChapter,
          completion,
          progress: completion.progress,
        };
      }

      let nextSceneId = scene.nextScene;
      if (scene.branchOnSpouse) {
        try {
          const {
            resolveBranchTarget,
          } = require("../helpers/storySceneResolver");
          const { marriageStatus, child } =
            await this._getMarriageContext(userId);
          const branched = resolveBranchTarget(scene.branchOnSpouse, {
            progress,
            marriageStatus,
            child,
          });
          if (branched && this.getScene(chapterId, branched)) {
            nextSceneId = branched;
          }
        } catch {}
      }

      const nextScene = this.getScene(chapterId, nextSceneId);
      const updated = await this.updateUserStoryProgress(userId, {
        currentChapter: chapterId,
        currentScene: nextSceneId,
        completedScenes: nextCompletedScenes,
      });

      let completion = null;
      if (nextScene?.end) {
        completion = await this.claimChapterCompletion(userId, chapterId);
      }

      return {
        success: true,
        chapterCompleted: Boolean(nextScene?.end),
        nextSceneId,
        nextScene,
        nextChapter: completion?.nextChapter || null,
        completion,
        progress: completion?.progress || updated,
      };
    });
  }

  /**
   * Eksekusi pilihan user pada scene tertentu dan transisi ke nextScene
   */
  async makeChoice(userId, chapterId, sceneId, choiceIndex) {
    const scene = this.getScene(chapterId, sceneId);
    if (!scene || !Array.isArray(scene.choices) || scene.choices.length === 0) {
      return { success: false, error: "Pilihan tidak valid." };
    }

    let availableChoices = scene.choices;
    const hasConditionalChoice = scene.choices.some(
      (c) => c && c.condition && typeof c.condition === "object",
    );
    let marriageContext = null;
    if (hasConditionalChoice) {
      const {
        filterAvailableChoices,
      } = require("../helpers/storySceneResolver");
      const progress = await this.getUserStoryProgress(userId);
      marriageContext = await this._getMarriageContext(userId);
      availableChoices = filterAvailableChoices(scene.choices, {
        progress,
        marriageStatus: marriageContext.marriageStatus,
        child: marriageContext.child,
      });
    }

    if (!availableChoices[choiceIndex]) {
      return { success: false, error: "Pilihan tidak valid." };
    }

    const choice = availableChoices[choiceIndex];
    await this.recordChoice(
      userId,
      `${chapterId}_${sceneId}`,
      choice.label || choice.value,
    );
    await this.markSceneCompleted(userId, sceneId);
    const effectOutcome = await this.applyChoiceEffects(userId, choice.effects);

    let nextSceneId = choice.nextScene || null;
    if (choice.branchOnSpouse) {
      try {
        const {
          resolveBranchTarget,
        } = require("../helpers/storySceneResolver");
        const progress = await this.getUserStoryProgress(userId);
        const ctx = marriageContext || (await this._getMarriageContext(userId));
        const branched = resolveBranchTarget(choice.branchOnSpouse, {
          progress,
          marriageStatus: ctx.marriageStatus,
          child: ctx.child,
        });
        if (branched && this.getScene(chapterId, branched)) {
          nextSceneId = branched;
        }
      } catch {}
    }

    if (nextSceneId) {
      await this.updateUserStoryProgress(userId, {
        currentChapter: chapterId,
        currentScene: nextSceneId,
      });
    }

    const nextScene = nextSceneId
      ? this.getScene(chapterId, nextSceneId)
      : null;
    let completion = null;
    if (nextScene?.end) {
      completion = await this.claimChapterCompletion(userId, chapterId);
    }

    return {
      success: true,
      choice,
      nextSceneId,
      nextScene,
      completion,
      impactSummary: effectOutcome.impactSummary,
      appliedEffects: effectOutcome.applied,
    };
  }

  /**
   * Check unlock condition untuk backstory
   */
  async checkBackstoryUnlock(userId, npcId, requiredLevel) {
    const UserNPC = require("../../models/UserNPC");
    const npcData = await UserNPC.findOne({
      where: { userId, npcId },
    });

    if (!npcData) return false;
    if (npcData.relationshipLevel < requiredLevel) return false;

    const progress = await this.getUserStoryProgress(userId);
    return !progress.unlockedBackstories.includes(npcId);
  }

  /**
   * Unlock backstory NPC
   */
  async unlockBackstory(userId, npcId) {
    const progress = await this.getUserStoryProgress(userId);
    if (!progress.unlockedBackstories.includes(npcId)) {
      progress.unlockedBackstories.push(npcId);
      await this.updateUserStoryProgress(userId, {
        unlockedBackstories: progress.unlockedBackstories,
      });
      return true;
    }
    return false;
  }

  /**
   * Generate mini quest/story trigger saat channel sepi (from pending_plugin/dreamWeaverStoryteller)
   * @param {string} guildId
   * @param {object} contextData - { lastMessageAgeMs, activePlayers, timeOfDay }
   * @returns {{ shouldTrigger: boolean, storyHook: object|null, promptPrepared: string }}
   */
  generateIdleStoryTrigger(guildId, contextData = {}) {
    try {
      const lastMessageAgeMs = contextData.lastMessageAgeMs || 0;
      const idleThresholdMs = 300000;

      if (lastMessageAgeMs < idleThresholdMs) {
        return { shouldTrigger: false, storyHook: null, promptPrepared: "" };
      }

      const timeOfDay = contextData.timeOfDay || "night";
      const hooks = [
        {
          title: "Suara Misterius di Kegelapan",
          type: "mystery",
          location: "Hutan Mistis",
        },
        {
          title: "Pedagang Langka Muncul",
          type: "encounter",
          location: "Desa Sukamaju",
        },
        {
          title: "Cahaya Aneh dari Reruntuhan",
          type: "exploration",
          location: "Kuil Kuno",
        },
        {
          title: "NPC Meminta Bantuan Darurat",
          type: "rescue",
          location: "Tambang Kristal",
        },
      ];

      const selectedHook = hooks[Math.floor(Math.random() * hooks.length)];

      let promptTemplate = `Buat narasi pembuka quest mini RPG untuk channel Discord yang sedang sepi.\n`;
      promptTemplate += `Waktu: ${timeOfDay}. Lokasi: ${selectedHook.location}.\n`;
      promptTemplate += `Tipe event: ${selectedHook.type}. Judul: "${selectedHook.title}".\n`;
      promptTemplate += `Buat 2-3 kalimat hook menarik dalam bahasa Indonesia untuk memancing interaksi pemain.`;

      return {
        shouldTrigger: true,
        storyHook: selectedHook,
        promptPrepared: promptTemplate,
        simulatedNarrative: `*Di kejauhan, terdengar suara aneh dari arah ${selectedHook.location}... Apakah ada petualang yang berani menyelidiki?*`,
        readyForAiActivation: true,
      };
    } catch (error) {
      logger.error("[StoryEngine:IdleTrigger] Error:", error);
      return { shouldTrigger: false, storyHook: null, promptPrepared: "" };
    }
  }
}

module.exports = new StoryEngine();
