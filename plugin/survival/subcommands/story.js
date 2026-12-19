"use strict";

/**
 * @module story
 * @description Subcommand /survival story - Visual Novel Story Mode Naura Wilds.
 *
 * Fitur Utama:
 * - Transisi mulus dari Prolog (baik legacy storyProgress maupun SliceOfLifeProgressV1) ke Chapter 1, 2, 3
 * - Chapter Hub & pemilih chapter (resume, next-chapter, replay chapter terbuka)
 * - Objective gates terhubung langsung ke mekanik Survival nyata + panduan perintah /survival
 * - Hadiah chapter atomik & idempoten via storyEngine
 * - Kompatibilitas penuh dengan mode staging prolog terisolasi
 */

const path = require("node:path");
const fs = require("node:fs");
const { randomBytes } = require("node:crypto");
const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
  ComponentType,
  MessageFlags,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableComponents,
} = require("../../../src/utils/NauraContainerBuilder");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const { sequelize } = require("../../../src/managers/dbManager");
const {
  defineStoryIsolatedModel,
  createStoryIsolatedStore,
} = require("../../../src/survival/engines/storyIsolatedStore");
const {
  createSliceOfLifeSession,
} = require("../../../src/survival/engines/sliceOfLifeSession");
const visualNovelRenderer = require("../../../src/survival/engines/visualNovelRenderer");
const storyEngine = require("../../../src/survival/engines/storyEngine");
const familyEngine = require("../../../src/survival/engines/familyEngine");
const storyIntegration = require("../../../src/survival/helpers/storyIntegration");
const {
  resolveSceneForPlayer,
  formatChoiceImpactLines,
} = require("../../../src/survival/helpers/storySceneResolver");
const npcBackstoryEngine = require("../../../src/survival/engines/npcBackstoryEngine");
const npcScheduleEngine = require("../../../src/survival/engines/npcScheduleEngine");
const cacheManager = require("../../../src/managers/cacheManager");
const {
  resolveStoryDisplayName,
  replaceStoryPlayer,
} = require("../../../src/survival/helpers/storyDisplayName");
const {
  isPrologueStagingMode,
  isAllowedPrologueStagingInteraction,
  getSyntheticUserSurvival,
} = require("../../../src/config/prologueStagingIsolation");
const {
  createManagedCollector,
} = require("../../../src/utils/interactionPipeline");
const {
  cancelAutoDelete,
} = require("../../../src/survival/helpers/survivalContext");
const allItems = require("../../../src/survival/data/items");

const STORY_COLLECTOR_MS = 300000;

const storyModel =
  sequelize.models.SliceOfLifeProgressV1 || defineStoryIsolatedModel(sequelize);
const sliceStore = createStoryIsolatedStore(storyModel);

function finalizeStoryPayload(payload) {
  const next = {
    ...payload,
    allowedMentions: { parse: [] },
  };
  if (!next.files || next.files.length === 0) {
    next.attachments = [];
  } else if (Array.isArray(next.attachments)) {
    delete next.attachments;
  }
  return next;
}

async function safeReadIsolatedPrologue(userId) {
  try {
    return await sliceStore.read(userId);
  } catch {
    return null;
  }
}

function resolveItemLabel(id) {
  const found = allItems.find((item) => item && item.id === id);
  return found ? found.name : id;
}

function formatRewardSummary(completion) {
  const granted = completion?.granted;
  if (!granted) {
    return completion?.alreadyClaimed
      ? "-# Hadiah penyelesaian chapter ini sudah pernah diklaim sebelumnya."
      : "";
  }
  const lines = [];
  for (const item of granted.items || []) {
    lines.push(`- ${item.amount}x **${resolveItemLabel(item.id)}**`);
  }
  if (granted.sukamajuCoins > 0) {
    lines.push(`- **${granted.sukamajuCoins} Sukamaju Koin (SC)**`);
  }
  if (granted.pratamaDollars > 0) {
    lines.push(`- **${granted.pratamaDollars} Pratama Dollar (PD)**`);
  }
  if (granted.scholarshipVouchers > 0) {
    lines.push(`- **${granted.scholarshipVouchers} Voucher Beasiswa (VB)**`);
  }
  if (granted.adishaDiamonds > 0) {
    lines.push(`- **${granted.adishaDiamonds} Berlian Adisha (BA)**`);
  }
  if (granted.exp > 0) {
    const levelNote = granted.levelResult?.hasLeveledUp
      ? ` (Naik ke **Level ${granted.levelResult.currentLevel}**!)`
      : "";
    lines.push(`- **+${granted.exp} EXP Survival**${levelNote}`);
  }
  if (lines.length === 0) return "";
  return `**Hadiah Diterima:**\n${lines.join("\n")}`;
}

function getActionContextForChapter(chapterId, scene) {
  if (scene?.objective?.actionRowContext) {
    return scene.objective.actionRowContext;
  }
  if (chapterId === "chapter2" || chapterId === "chapter3") return "combat";
  if (chapterId === "chapter6") return "economy";
  return "gathering";
}

function buildSceneAttachments(scene) {
  const files = [];
  let iconURL;
  let bannerAttachmentName;

  if (scene?.character) {
    const portraitPath = visualNovelRenderer.getCharacterPortrait(
      scene.character,
      scene.emotion || "neutral",
    );
    if (portraitPath && fs.existsSync(portraitPath)) {
      const portraitFileName = `vn_char_${scene.character}_${scene.emotion || "neutral"}${path.extname(portraitPath)}`;
      files.push(
        new AttachmentBuilder(portraitPath, { name: portraitFileName }),
      );
      iconURL = `attachment://${portraitFileName}`;
    }
  }

  if (scene?.background) {
    const bgPath = visualNovelRenderer.getBackground(scene.background);
    if (bgPath && fs.existsSync(bgPath)) {
      const bgFileName = `vn_bg_${scene.background.replace(/\//g, "_")}${path.extname(bgPath)}`;
      files.push(new AttachmentBuilder(bgPath, { name: bgFileName }));
      bannerAttachmentName = bgFileName;
    }
  }

  return { files, iconURL, bannerAttachmentName };
}

function buildStoryHubPayload({
  interaction,
  userId,
  progress,
  survival,
  profile,
  prefix,
  notice = "",
}) {
  const playerName = resolveStoryDisplayName(interaction);
  const chapters = storyEngine.getChapterStates(progress);
  const resume = storyEngine.getResumeTarget(progress);
  const resumeChapter = storyEngine.getChapter(resume.chapterId);
  const resumeScene = storyEngine.getScene(resume.chapterId, resume.sceneId);

  const chapterLines = chapters.map((ch) => {
    const badge = ch.completed ? "✅" : ch.unlocked ? "▶️" : "🔒";
    const statusText = ch.completed
      ? "Selesai"
      : ch.unlocked
        ? ch.isCurrent
          ? "Sedang Aktif"
          : "Terbuka"
        : `Terkunci (Selesaikan ${storyEngine.getChapter(ch.unlockRequirement?.completedChapters?.[0])?.title || "chapter sebelumnya"})`;
    return `${badge} **${ch.title}** - *${statusText}*\n-# ${ch.region} | ${ch.summary}`;
  });

  const parts = [
    `Selamat datang di Story Mode, **${playerName}**! Ikuti kisah utama Naura Wilds dan selesaikan objektif survival untuk membuka wilayah serta hadiah berharga.`,
    "",
    ...chapterLines,
  ];

  if (resumeScene?.objective) {
    const evalResult = storyEngine.evaluateObjective(resumeScene.objective, {
      survival,
      profile,
    });
    parts.push(
      "",
      `**Objektif Aktif (${resumeChapter?.title || resume.chapterId}):**`,
      storyIntegration.formatObjectiveStatus(evalResult),
    );
  }

  const activeLicenses = Array.isArray(progress.flags?.licenses)
    ? progress.flags.licenses
    : [];
  const baBalance = Number(survival?.adishaDiamonds || 0);
  const licenseTracks = storyEngine.getStoryLicenseTracks();
  const activeLicenseLabels = activeLicenses
    .map((id) => licenseTracks.find((t) => t.id === id)?.title || id)
    .filter(Boolean);

  if (activeLicenseLabels.length > 0 || baBalance > 0) {
    parts.push(
      "",
      `**Status Endgame & Berlian Adisha:** Saldo \`${baBalance} BA\`${activeLicenseLabels.length > 0 ? ` | Lisensi: ${activeLicenseLabels.join(", ")}` : ""}`,
    );
  }

  if (notice) {
    parts.push("", `> ${notice}`);
  }

  const resumeLabel = resume.autoTransitionFromPrologue
    ? "Lanjut ke Chapter 1"
    : `Lanjutkan: ${(resumeChapter?.title || resume.chapterId).slice(0, 50)}`;

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${prefix}_resume_${resume.chapterId}`)
      .setLabel(resumeLabel.slice(0, 80))
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`${prefix}_endgame`)
      .setLabel("Lisensi & Berlian Adisha")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`${prefix}_refresh`)
      .setLabel("Perbarui Status")
      .setStyle(ButtonStyle.Secondary),
  );

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId(`${prefix}_select_chapter`)
    .setPlaceholder("Pilih chapter untuk dimainkan atau diulang...")
    .addOptions(
      chapters.slice(0, 25).map((ch) => ({
        label: ch.title.slice(0, 100),
        description: (ch.completed
          ? "Selesai - Klik untuk baca ulang"
          : ch.unlocked
            ? "Terbuka - Klik untuk mulai/lanjut"
            : "Terkunci"
        ).slice(0, 100),
        value: ch.chapterId,
      })),
    );

  const selectRow = new ActionRowBuilder().addComponents(selectMenu);
  const survivalRow = survivalUI.buildSurvivalActionRow(
    getActionContextForChapter(resume.chapterId, resumeScene),
    userId,
    { survival, profile },
  );

  const bgPath = visualNovelRenderer.getBackground("desa_pagi");
  const files = [];
  let bannerAttachmentName;
  if (bgPath && fs.existsSync(bgPath)) {
    bannerAttachmentName = `vn_bg_story_hub${path.extname(bgPath)}`;
    files.push(new AttachmentBuilder(bgPath, { name: bannerAttachmentName }));
  }

  return finalizeStoryPayload(
    buildContainerV2({
      accentColorHex: survivalUI.getColor("emerald"),
      authorName: "Naura Wilds Story Mode",
      title: "Alur Cerita Utama Naura Wilds",
      description: parts.join("\n"),
      bannerAttachmentName,
      files,
      buttonsRow: [navRow, selectRow, survivalRow],
      footerText: ui.getFooter("survival"),
    }),
  );
}

function buildEndgameLicenseBaPayload({
  interaction,
  userId,
  progress,
  survival,
  profile,
  prefix,
  notice = "",
}) {
  const playerName = resolveStoryDisplayName(interaction);
  const baBalance = Number(survival?.adishaDiamonds || 0);
  const ownedLicenses = Array.isArray(progress.flags?.licenses)
    ? progress.flags.licenses
    : [];
  const tracks = storyEngine.getStoryLicenseTracks();
  const sinks = storyEngine.getStoryBaSinks();
  const pasarRoles = storyEngine.getPekanPasarRoles();
  const endgameSummary = storyEngine.getEndgameSummary(progress, survival);

  const licenseLines = tracks.map((t) => {
    const owned = ownedLicenses.includes(t.id);
    return `${owned ? "✅" : "🔓"} **${t.title}** (${t.issuer})\n-# ${t.summary}`;
  });

  const sinkLines = sinks.map((s) => {
    const done = Boolean(progress.flags?.[s.flagKey]);
    return `${done ? "✅" : "💎"} **${s.title}** (${s.costBa} BA - ${s.patron})\n-# ${s.rewardSummary}`;
  });

  const pasarStatus = endgameSummary.pekanPasarUnlocked
    ? endgameSummary.pekanPasarRemainingMs > 0
      ? `Cooldown (${Math.ceil(endgameSummary.pekanPasarRemainingMs / 60000)} menit tersisa)`
      : "Siap berkontribusi"
    : "Terkunci (selesaikan Bab 4 atau capai Bab 5)";
  const pasarLines = [
    `Status: **${pasarStatus}** | Total Kontribusi: \`${endgameSummary.pekanPasarContributions}\` | Milestone +1 BA berikutnya: \`${endgameSummary.pekanPasarNextMilestone}\``,
    ...pasarRoles.map(
      (r) =>
        `-# **${r.label}** (${r.leadNpc}) - +${r.rewardSc} SC, +${r.rewardPd} PD`,
    ),
  ];

  const desc = [
    `Pusat Lisensi Komunitas, Kurasi Berlian Adisha, & Pekan Pasar Raya milik **${playerName}**.`,
    `Saldo Berlian Adisha (BA) saat ini: \`${baBalance} BA\``,
    "",
    "**3 Jalur Lisensi Dunia Terbuka (Bab 6):**",
    ...licenseLines,
    "",
    "**Pemanfaatan Berlian Adisha (BA):**",
    ...sinkLines,
    "",
    "**Pekan Pasar Raya Lintas Kawasan (Bab 5):**",
    ...pasarLines,
  ];
  if (notice) desc.push("", `> ${notice}`);

  const licenseRow = new ActionRowBuilder().addComponents(
    ...tracks.map((t) =>
      new ButtonBuilder()
        .setCustomId(`${prefix}_lic_${t.id}`)
        .setLabel(
          `${ownedLicenses.includes(t.id) ? "Aktif: " : "Ambil: "}${t.title}`.slice(
            0,
            80,
          ),
        )
        .setStyle(
          ownedLicenses.includes(t.id)
            ? ButtonStyle.Secondary
            : ButtonStyle.Primary,
        )
        .setDisabled(ownedLicenses.includes(t.id)),
    ),
  );

  const sinkRow = new ActionRowBuilder().addComponents(
    ...sinks.map((s) => {
      const done = Boolean(progress.flags?.[s.flagKey]);
      return new ButtonBuilder()
        .setCustomId(`${prefix}_ba_${s.id}`)
        .setLabel(
          `${done ? "Selesai: " : `${s.costBa} BA: `}${s.title}`.slice(0, 80),
        )
        .setStyle(done ? ButtonStyle.Secondary : ButtonStyle.Success)
        .setDisabled(done || baBalance < s.costBa);
    }),
    new ButtonBuilder()
      .setCustomId(`${prefix}_hub`)
      .setLabel("Kembali ke Hub")
      .setStyle(ButtonStyle.Secondary),
  );

  const pasarRow = new ActionRowBuilder().addComponents(
    ...pasarRoles
      .slice(0, 4)
      .map((r) =>
        new ButtonBuilder()
          .setCustomId(`${prefix}_pasar_${r.id}`)
          .setLabel(r.label.slice(0, 80))
          .setStyle(ButtonStyle.Primary)
          .setDisabled(!endgameSummary.canContributePekanPasar),
      ),
  );

  return finalizeStoryPayload(
    buildContainerV2({
      accentColorHex: survivalUI.getColor("emerald"),
      authorName: "Endgame Dunia Terbuka - Lisensi, BA & Pekan Pasar Raya",
      title: "Lisensi Mandiri, Berlian Adisha & Pekan Pasar Raya",
      description: desc.join("\n"),
      buttonsRow: [
        licenseRow,
        sinkRow,
        pasarRow,
        survivalUI.buildSurvivalActionRow("economy", userId, {
          survival,
          profile,
        }),
      ],
      footerText: ui.getFooter("survival"),
    }),
  );
}

function buildStoryScenePayload({
  interaction,
  userId,
  chapter,
  scene,
  progress,
  survival,
  profile,
  prefix,
  completion = null,
  objectiveFeedback = null,
  impactSummary = null,
  composedBanner = null,
}) {
  const playerName = resolveStoryDisplayName(interaction);
  const rawDialog = Array.isArray(scene.dialog) ? scene.dialog : [];
  const dialog = rawDialog.map((entry) => ({
    ...entry,
    speaker: replaceStoryPlayer(entry.speaker, playerName),
    text: replaceStoryPlayer(entry.text, playerName),
  }));

  const mainSpeaker =
    dialog.find(
      (d) => d.speaker && d.speaker !== "Narrator" && d.speaker !== "System",
    )?.speaker ||
    scene.speaker ||
    "Narrator";

  const formattedDialog = visualNovelRenderer.formatDialog(
    scene.text ? replaceStoryPlayer(scene.text, playerName) : "",
    mainSpeaker,
    true,
    dialog,
  );

  const sections = [];
  const impactBlock = formatChoiceImpactLines(impactSummary);
  if (impactBlock) {
    sections.push(impactBlock, "");
  }
  sections.push(formattedDialog);

  if (scene.objective) {
    const evalResult =
      objectiveFeedback ||
      storyEngine.evaluateObjective(scene.objective, { survival, profile });
    sections.push(
      "",
      `**Objektif Survival: ${scene.objective.title || "Syarat Lanjut"}**`,
      storyIntegration.formatObjectiveStatus(evalResult),
    );
  }

  if (scene.end) {
    const rewardText = formatRewardSummary(completion);
    if (rewardText) {
      sections.push("", rewardText);
    }
  }

  let files = [];
  let iconURL;
  let bannerAttachmentName;

  if (composedBanner?.buffer && composedBanner?.filename) {
    files = [
      new AttachmentBuilder(composedBanner.buffer, {
        name: composedBanner.filename,
      }),
    ];
    bannerAttachmentName = composedBanner.filename;
  } else {
    const fallbackAtt = buildSceneAttachments(scene);
    files = fallbackAtt.files;
    iconURL = fallbackAtt.iconURL;
    bannerAttachmentName = fallbackAtt.bannerAttachmentName;
  }

  const actionRows = [];

  if (Array.isArray(scene.choices) && scene.choices.length > 0) {
    const MAX_PER_ROW = 5;
    for (let i = 0; i < scene.choices.length; i += MAX_PER_ROW) {
      const row = new ActionRowBuilder();
      scene.choices.slice(i, i + MAX_PER_ROW).forEach((choice, idx) => {
        const index = i + idx;
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`${prefix}_choice_${index}`)
            .setLabel(
              replaceStoryPlayer(
                choice.label || `Pilihan ${index + 1}`,
                playerName,
                false,
              ).slice(0, 80),
            )
            .setStyle(choice.style || ButtonStyle.Primary),
        );
      });
      actionRows.push(row);
    }
  } else if (scene.objective) {
    const gateRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}_submit`)
        .setLabel(
          (scene.objective.submitLabel || "Serahkan & Lanjutkan").slice(0, 80),
        )
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`${prefix}_recheck`)
        .setLabel("Cek Ulang Syarat")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${prefix}_hub`)
        .setLabel("Hub Cerita")
        .setStyle(ButtonStyle.Secondary),
    );
    actionRows.push(gateRow);
  } else if (scene.end) {
    const sequentialNext = storyEngine
      .getChapters()
      .find((ch) =>
        (ch.unlockRequirement?.completedChapters || []).includes(
          chapter.chapterId,
        ),
      );
    const nextChapterId =
      scene.nextChapter ??
      chapter.nextChapter ??
      scene.onComplete?.unlockNext ??
      sequentialNext?.chapterId ??
      null;
    const nextChapterObj = nextChapterId
      ? storyEngine.getChapter(nextChapterId)
      : null;
    const endRow = new ActionRowBuilder();
    if (nextChapterObj) {
      endRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`${prefix}_nextch_${nextChapterObj.chapterId}`)
          .setLabel(`Lanjut: ${nextChapterObj.title}`.slice(0, 80))
          .setStyle(ButtonStyle.Success),
      );
    }
    endRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}_hub`)
        .setLabel("Pilih Chapter / Hub")
        .setStyle(ButtonStyle.Primary),
    );
    actionRows.push(endRow);
  } else {
    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}_next`)
        .setLabel("Lanjut")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`${prefix}_hub`)
        .setLabel("Hub Cerita")
        .setStyle(ButtonStyle.Secondary),
    );
    actionRows.push(navRow);
  }

  // Tambahkan tombol aksi cepat pada scene objektif, akhir chapter, atau bila masih ada slot baris
  if (actionRows.length < 5) {
    actionRows.push(
      survivalUI.buildSurvivalActionRow(
        getActionContextForChapter(chapter.chapterId, scene),
        userId,
        { survival, profile },
      ),
    );
  }

  return finalizeStoryPayload(
    buildContainerV2({
      accentColorHex: survivalUI.getColor("emerald"),
      authorName: `${chapter.title} - ${mainSpeaker}`.slice(0, 128),
      title: scene.title || chapter.title || "Story Mode",
      description: sections.join("\n"),
      iconURL,
      ...(bannerAttachmentName
        ? {
            topBannerAttachmentName: bannerAttachmentName,
            bannerPosition: "top",
          }
        : {}),
      files,
      buttonsRow: actionRows,
      footerText: ui.getFooter("survival"),
    }),
  );
}

async function openEndgamePanel(interaction, userId, notice = "") {
  const [survival, profile, isolated] = await Promise.all([
    cacheManager.getUserSurvival(userId),
    cacheManager.getUserProfile(userId),
    safeReadIsolatedPrologue(userId),
  ]);
  const progress = await storyEngine.getUserStoryProgress(userId, {
    isolatedPrologueCompleted: Boolean(
      isolated?.ok && isolated.progress?.completed,
    ),
  });
  const nonce = randomBytes(6).toString("hex");
  const prefix = `survival_story_${nonce}`;
  const payload = buildEndgameLicenseBaPayload({
    interaction,
    userId,
    progress,
    survival,
    profile,
    prefix,
    notice,
  });
  const message = await interaction.editReply(payload);
  attachStoryCollector(message, interaction, userId, prefix, payload);
  return message;
}

async function openInteractiveHub(interaction, userId, notice = "") {
  const [survival, profile, isolated] = await Promise.all([
    cacheManager.getUserSurvival(userId),
    cacheManager.getUserProfile(userId),
    safeReadIsolatedPrologue(userId),
  ]);
  const progress = await storyEngine.getUserStoryProgress(userId, {
    isolatedPrologueCompleted: Boolean(
      isolated?.ok && isolated.progress?.completed,
    ),
  });
  const nonce = randomBytes(6).toString("hex");
  const prefix = `survival_story_${nonce}`;
  const payload = buildStoryHubPayload({
    interaction,
    userId,
    progress,
    survival,
    profile,
    prefix,
    notice,
  });

  const message = await interaction.editReply(payload);
  attachStoryCollector(message, interaction, userId, prefix, payload);
  return message;
}

async function openInteractiveScene(
  interaction,
  userId,
  chapterId,
  sceneId,
  extra = {},
) {
  const chapter = storyEngine.getChapter(chapterId);
  const rawScene = storyEngine.getScene(chapterId, sceneId);
  if (!chapter || !rawScene) {
    return openInteractiveHub(
      interaction,
      userId,
      "Adegan yang dipilih tidak ditemukan. Memuat ulang Hub Cerita.",
    );
  }

  let completion = extra.completion || null;
  if (rawScene.end && !completion) {
    completion = await storyEngine.claimChapterCompletion(userId, chapterId);
  }

  const [survival, profile, isolated] = await Promise.all([
    cacheManager.getUserSurvival(userId),
    cacheManager.getUserProfile(userId),
    safeReadIsolatedPrologue(userId),
  ]);
  const progress = await storyEngine.getUserStoryProgress(userId, {
    isolatedPrologueCompleted: Boolean(
      isolated?.ok && isolated.progress?.completed,
    ),
  });

  const [marriageStatus, child] = await Promise.all([
    familyEngine
      .getMarriageStatus(userId, survival)
      .catch(() => ({ isMarried: false, spouseId: null, spouseName: null })),
    typeof familyEngine.getChild === "function"
      ? familyEngine.getChild(userId).catch(() => null)
      : Promise.resolve(null),
  ]);

  const playerName = resolveStoryDisplayName(interaction);
  const scene = resolveSceneForPlayer(rawScene, {
    playerName,
    progress,
    marriageStatus,
    child,
  });

  let composedBanner = null;
  if (typeof visualNovelRenderer.renderComposedScene === "function") {
    composedBanner = await visualNovelRenderer
      .renderComposedScene(
        {
          background: scene.background,
          character: scene.character,
          emotion: scene.emotion || "neutral",
          location: scene.location || chapter.region,
          title: scene.title || chapter.title,
          stage: scene.stage,
        },
        { userId },
      )
      .catch(() => null);
  }

  const nonce = randomBytes(6).toString("hex");
  const prefix = `survival_story_${nonce}`;
  const payload = buildStoryScenePayload({
    interaction,
    userId,
    chapter,
    scene,
    progress,
    survival,
    profile,
    prefix,
    completion,
    objectiveFeedback: extra.objectiveFeedback || null,
    impactSummary: extra.impactSummary || null,
    composedBanner,
  });

  const message = await interaction.editReply(payload);
  attachStoryCollector(message, interaction, userId, prefix, payload, {
    chapterId,
    sceneId,
  });
  return message;
}

function attachStoryCollector(
  message,
  rootInteraction,
  userId,
  prefix,
  currentPayload,
  state = {},
) {
  if (
    !message ||
    typeof message.createMessageComponentCollector !== "function"
  ) {
    return null;
  }

  cancelAutoDelete(message.id);

  let busy = false;
  return createManagedCollector(message, rootInteraction.user, {
    time: STORY_COLLECTOR_MS,
    componentType: null,
    denyMessage: "Ini bukan sesi cerita kamu.",
    autoDisableOnEnd: false,
    onCollect: async (i, collector) => {
      const customId = i.customId || "";
      // Tombol survival_act_* ditangani oleh handler global survivalCta.js
      if (!customId.startsWith(prefix)) return;
      if (busy) {
        if (!i.deferred && !i.replied) {
          await i
            .reply({
              content: "Tunggu sebentar, langkah sebelumnya sedang diproses.",
              flags: MessageFlags.Ephemeral,
            })
            .catch(() => {});
        }
        return;
      }

      busy = true;
      try {
        await i.deferUpdate();
      } catch {
        busy = false;
        return;
      }

      try {
        if (customId === `${prefix}_refresh` || customId === `${prefix}_hub`) {
          collector.stop("navigated");
          return await openInteractiveHub(i, userId);
        }

        if (customId === `${prefix}_endgame`) {
          collector.stop("navigated");
          return await openEndgamePanel(i, userId);
        }

        if (customId.startsWith(`${prefix}_lic_`)) {
          const trackId = customId.slice(`${prefix}_lic_`.length);
          const licRes = await storyEngine.unlockStoryLicense(userId, trackId);
          collector.stop("navigated");
          const msg = licRes.ok
            ? licRes.alreadyOwned
              ? `Lisensi **${licRes.track.title}** sudah aktif.`
              : `Lisensi baru dibuka: **${licRes.track.title}**!`
            : "Gagal membuka lisensi.";
          return await openEndgamePanel(i, userId, msg);
        }

        if (customId.startsWith(`${prefix}_ba_`)) {
          const sinkId = customId.slice(`${prefix}_ba_`.length);
          const baRes = await storyEngine.spendAdishaDiamondForStoryProject(
            userId,
            sinkId,
          );
          collector.stop("navigated");
          const msg = baRes.ok
            ? baRes.alreadyUnlocked
              ? `Proyek **${baRes.sink.title}** sudah pernah diaktifkan.`
              : `Berhasil menyalurkan **${baRes.spentBa} BA** untuk **${baRes.sink.title}**! (${baRes.sink.rewardSummary})`
            : baRes.reason === "insufficient_ba"
              ? `Saldo Berlian Adisha (BA) belum mencukupi (butuh ${baRes.requiredBa} BA).`
              : "Gagal memproses proyek Berlian Adisha.";
          return await openEndgamePanel(i, userId, msg);
        }

        if (customId.startsWith(`${prefix}_pasar_`)) {
          const roleId = customId.slice(`${prefix}_pasar_`.length);
          const pasarRes = await storyEngine.contributePekanPasarRaya(
            userId,
            roleId,
          );
          collector.stop("navigated");
          const msg = pasarRes.ok
            ? `Kontribusi **${pasarRes.role.label}** tercatat (#${pasarRes.contributions})! Hadiah: +${pasarRes.rewardSc} SC, +${pasarRes.rewardPd} PD${pasarRes.rewardBa > 0 ? `, **+${pasarRes.rewardBa} BA**` : ""}.`
            : pasarRes.reason === "cooldown"
              ? `Pekan Pasar Raya sedang cooldown (${Math.ceil(pasarRes.remainingMs / 60000)} menit lagi).`
              : pasarRes.reason === "chapter_locked"
                ? "Selesaikan Chapter 4 atau capai Chapter 5 terlebih dahulu untuk mengikuti Pekan Pasar Raya."
                : "Gagal mencatat kontribusi Pekan Pasar Raya.";
          return await openEndgamePanel(i, userId, msg);
        }

        if (customId === `${prefix}_select_chapter`) {
          const pickedChapter = i.values?.[0];
          const started = await storyEngine.startChapter(userId, pickedChapter);
          if (!started.success) {
            collector.stop("navigated");
            return await openInteractiveHub(i, userId, started.error);
          }
          collector.stop("navigated");
          return await openInteractiveScene(
            i,
            userId,
            started.chapterId,
            started.sceneId,
          );
        }

        if (customId.startsWith(`${prefix}_resume_`)) {
          const targetChapter = customId.slice(`${prefix}_resume_`.length);
          const progress = await storyEngine.getUserStoryProgress(userId);
          const resume = storyEngine.getResumeTarget(progress);
          if (
            resume.chapterId === targetChapter &&
            !resume.autoTransitionFromPrologue &&
            !resume.autoTransitionFromChapter
          ) {
            collector.stop("navigated");
            return await openInteractiveScene(
              i,
              userId,
              resume.chapterId,
              resume.sceneId,
            );
          }
          const started = await storyEngine.startChapter(userId, targetChapter);
          if (!started.success) {
            collector.stop("navigated");
            return await openInteractiveHub(i, userId, started.error);
          }
          collector.stop("navigated");
          return await openInteractiveScene(
            i,
            userId,
            started.chapterId,
            started.sceneId,
          );
        }

        if (customId.startsWith(`${prefix}_nextch_`)) {
          const nextChapterId = customId.slice(`${prefix}_nextch_`.length);
          const started = await storyEngine.startChapter(userId, nextChapterId);
          if (!started.success) {
            collector.stop("navigated");
            return await openInteractiveHub(i, userId, started.error);
          }
          collector.stop("navigated");
          return await openInteractiveScene(
            i,
            userId,
            started.chapterId,
            started.sceneId,
          );
        }

        if (customId.startsWith(`${prefix}_choice_`)) {
          const choiceIndex = Number(
            customId.slice(`${prefix}_choice_`.length),
          );
          const res = await storyEngine.makeChoice(
            userId,
            state.chapterId,
            state.sceneId,
            choiceIndex,
          );
          if (!res.success || !res.nextSceneId) {
            collector.stop("navigated");
            return await openInteractiveHub(
              i,
              userId,
              res.error || "Pilihan tidak tersedia.",
            );
          }
          collector.stop("navigated");
          return await openInteractiveScene(
            i,
            userId,
            state.chapterId,
            res.nextSceneId,
            {
              completion: res.completion || null,
              impactSummary: res.impactSummary || null,
            },
          );
        }

        if (customId === `${prefix}_next`) {
          const res = await storyEngine.advanceScene(
            userId,
            state.chapterId,
            state.sceneId,
          );
          if (!res.success) {
            collector.stop("navigated");
            return await openInteractiveHub(i, userId, res.error);
          }
          if (res.chapterCompleted && res.nextChapter) {
            const started = await storyEngine.startChapter(
              userId,
              res.nextChapter,
            );
            if (started.success) {
              collector.stop("navigated");
              return await openInteractiveScene(
                i,
                userId,
                started.chapterId,
                started.sceneId,
              );
            }
          }
          if (res.nextSceneId) {
            collector.stop("navigated");
            return await openInteractiveScene(
              i,
              userId,
              state.chapterId,
              res.nextSceneId,
              { completion: res.completion || null },
            );
          }
          collector.stop("navigated");
          return await openInteractiveHub(i, userId);
        }

        if (customId === `${prefix}_recheck`) {
          collector.stop("navigated");
          return await openInteractiveScene(
            i,
            userId,
            state.chapterId,
            state.sceneId,
          );
        }

        if (customId === `${prefix}_submit`) {
          const res = await storyEngine.submitObjective(
            userId,
            state.chapterId,
            state.sceneId,
          );
          if (!res.success || !res.met) {
            collector.stop("navigated");
            return await openInteractiveScene(
              i,
              userId,
              state.chapterId,
              state.sceneId,
              { objectiveFeedback: res },
            );
          }
          collector.stop("navigated");
          return await openInteractiveScene(
            i,
            userId,
            state.chapterId,
            res.nextSceneId,
            {
              completion: res.completion || null,
              impactSummary: res.impactSummary || null,
            },
          );
        }
      } catch (err) {
        busy = false;
        try {
          collector.stop("navigated");
        } catch {}
        await i
          .editReply(
            finalizeStoryPayload(
              buildErrorContainerV2({
                title: "Terjadi Kendala Cerita",
                description:
                  err?.message ||
                  "Gagal memproses langkah cerita. Buka kembali `/survival profile story` untuk melanjutkan.",
                buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
                footerText: ui.getFooter("survival"),
              }),
            ),
          )
          .catch(() => {});
      }
    },
    onEnd: async (_collected, reason) => {
      if (
        reason === "time" &&
        message?.edit &&
        Array.isArray(message.components)
      ) {
        try {
          await message.edit({
            components: disableComponents(message.components),
            flags: MessageFlags.IsComponentsV2,
          });
        } catch {}
      }
    },
  });
}

const sliceSession = createSliceOfLifeSession({
  store: sliceStore,
  renderer: visualNovelRenderer,
  createCollector: createManagedCollector,
  onChoiceEffects: (ownerId, effects) =>
    storyEngine.applyChoiceEffects(ownerId, effects),
  resolveScene: async (rawScene, ownerId, interaction) => {
    try {
      const [survival, progress] = await Promise.all([
        cacheManager.getUserSurvival(ownerId).catch(() => null),
        storyEngine.getUserStoryProgress(ownerId).catch(() => ({ flags: {} })),
      ]);
      const marriageStatus = await familyEngine
        .getMarriageStatus(ownerId, survival)
        .catch(() => ({ isMarried: false, spouseId: null, spouseName: null }));
      const child =
        typeof familyEngine.getChild === "function"
          ? await familyEngine.getChild(ownerId).catch(() => null)
          : null;
      return resolveSceneForPlayer(rawScene, {
        playerName: resolveStoryDisplayName(interaction),
        progress,
        marriageStatus,
        child,
      });
    } catch {
      return rawScene;
    }
  },
  buildComplete: (description) =>
    buildContainerV2({
      title: "Cerita Sukamaju",
      description,
      footerText: ui.getFooter("survival"),
    }),
  buildError: (description) =>
    buildErrorContainerV2({
      title: "Cerita Sukamaju",
      description,
      footerText: ui.getFooter("survival"),
    }),
  onComplete: async (targetInteraction, ownerId) => {
    if (isPrologueStagingMode()) {
      return targetInteraction.editReply(
        finalizeStoryPayload(
          buildContainerV2({
            title: "Cerita Sukamaju",
            description: "Prolog sudah selesai.",
            footerText: ui.getFooter("survival"),
          }),
        ),
      );
    }
    await storyEngine.syncPrologueCompletion(ownerId);
    return openInteractiveHub(
      targetInteraction,
      ownerId,
      "Prolog telah selesai! **Chapter 1: Api Tempaan & Kebun Adisha** kini terbuka.",
    );
  },
});

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  data: new SlashCommandBuilder()
    .setName("story")
    .setDescription("Visual Novel Story Mode - Jelajahi cerita Naura Wilds")
    .addSubcommand((sub) =>
      sub.setName("start").setDescription("Mulai atau lanjutkan story mode"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("backstory")
        .setDescription("Baca latar belakang cerita NPC")
        .addStringOption((opt) =>
          opt
            .setName("npc")
            .setDescription("Pilih NPC")
            .setRequired(true)
            .addChoices(
              { name: "Ningsih", value: "ningsih" },
              { name: "Tari", value: "tari" },
              { name: "Bidan Sari", value: "bidan_sari" },
              { name: "Bu Ratna", value: "bu_ratna" },
              { name: "Bagas", value: "bagas" },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("schedule")
        .setDescription("Lihat jadwal aktivitas NPC")
        .addStringOption((opt) =>
          opt
            .setName("npc")
            .setDescription("Pilih NPC (kosongkan untuk lihat semua)")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("progress").setDescription("Cek progres story mode kamu"),
    ),

  /**
   * Handler utama untuk command /survival story
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    if (
      isPrologueStagingMode() &&
      !isAllowedPrologueStagingInteraction(interaction)
    ) {
      const payload = buildErrorContainerV2({
        title: "Mode Staging Prolog Terbatas",
        description:
          "Pada mode staging terisolasi, `/survival profile story` hanya dapat dijalankan di server Discord uji yang dikonfigurasi.",
        footerText: ui.getFooter("survival"),
      });
      if (interaction.deferred || interaction.replied) {
        return interaction.editReply(payload).catch(() => {});
      }
      return interaction.reply(payload).catch(() => {});
    }

    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply().catch(() => {});
    }

    const requestedSub = interaction.options.getSubcommand();
    // `/survival ... story` meneruskan nama subcommand induk, bukan `start`.
    const sub = requestedSub === "story" ? "start" : requestedSub;
    const userId = interaction.user.id;
    const lang = interaction.localeLang || "id";

    if (isPrologueStagingMode() && sub !== "start") {
      return interaction.editReply(
        buildErrorContainerV2({
          title: "Mode Staging Prolog",
          description:
            "Pada mode staging terisolasi hanya subcommand prolog yang tersedia.",
          footerText: ui.getFooter("survival"),
        }),
      );
    }

    try {
      if (sub === "start") {
        return await handleStoryStart(interaction, userId, lang);
      } else if (sub === "backstory") {
        return await handleBackstory(interaction, userId, lang);
      } else if (sub === "schedule") {
        return await handleSchedule(interaction, userId, lang);
      } else if (sub === "progress") {
        return await handleProgress(interaction, userId, lang);
      }
    } catch (error) {
      const payload = buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Terjadi Kesalahan" : "Error Occurred"}`,
        description:
          error.message ||
          (lang === "id" ? "Coba lagi nanti." : "Please try again later."),
        buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
        footerText: ui.getFooter("survival"),
      });
      await interaction.editReply(payload).catch(() => {});
    }
  },
};

/**
 * Handle Story Mode visual novel play
 */
async function handleStoryStart(interaction, userId, lang) {
  const survival = isPrologueStagingMode()
    ? getSyntheticUserSurvival(userId)
    : await cacheManager.getUserSurvival(userId);
  if (!survival) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Belum Memulai Petualangan" : "Adventure Not Started"}`,
        description:
          lang === "id"
            ? "Kamu harus memulai petualangan survival terlebih dahulu dengan `/survival start` sebelum bisa mengakses Story Mode."
            : "You must start your survival adventure with `/survival start` before accessing Story Mode.",
        buttonsRow: [
          survivalUI.buildSurvivalActionRow("custom", userId, {
            customButtons: [
              {
                id: "start",
                label: "Mulai Survival",
                emoji: "🧭",
                style: ButtonStyle.Success,
              },
            ],
          }),
        ],
        footerText: ui.getFooter("survival"),
      }),
    );
  }

  if (isPrologueStagingMode()) {
    return sliceSession.start(interaction);
  }

  // Cek apakah pemain sedang berada di tengah sesi prolog slice-of-life yang belum selesai
  const isolated = await safeReadIsolatedPrologue(userId);
  const progress = await storyEngine.getUserStoryProgress(userId, {
    isolatedPrologueCompleted: Boolean(
      isolated?.ok && isolated.progress?.completed,
    ),
  });
  await storyEngine.ensureStoryStartSnapshot(userId, progress).catch(() => {});

  if (
    isolated?.ok &&
    isolated.progress &&
    !isolated.progress.completed &&
    isolated.progress.scene !== "start" &&
    !storyEngine.isChapterCompleted(progress, "prologue")
  ) {
    return sliceSession.start(interaction);
  }

  return openInteractiveHub(interaction, userId);
}

/**
 * Handle NPC Backstories list & detail reading
 */
async function handleBackstory(interaction, userId, lang) {
  const npcId = interaction.options.getString("npc");
  const backstories = await npcBackstoryEngine.getAvailableBackstories(
    userId,
    npcId,
  );

  if (backstories.length === 0) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Tidak Ada Backstory" : "No Backstory Available"}`,
        description:
          lang === "id"
            ? "Kamu belum membuka backstory untuk NPC ini. Tingkatkan relationship level untuk membuka cerita latar belakang mereka."
            : "You haven't unlocked any backstory for this NPC yet. Increase your relationship level to unlock their background stories.",
        buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
        footerText: ui.getFooter("survival"),
      }),
    );
  }

  const lines = backstories.map((b) => {
    const status = b.isUnlocked
      ? ui.getEmoji("ui_check")
      : ui.getEmoji("mod_lock") || "🔒";
    return `${status} **Level ${b.level}:** ${b.title}`;
  });

  const unlockedBackstories = backstories.filter((b) => b.isUnlocked);
  const components = [];

  if (unlockedBackstories.length > 0) {
    const select = new StringSelectMenuBuilder()
      .setCustomId("story_read_backstory")
      .setPlaceholder(
        lang === "id"
          ? "Pilih kisah yang ingin dibaca..."
          : "Select story to read...",
      )
      .addOptions(
        unlockedBackstories.map((b) => ({
          label: `Level ${b.level}: ${b.title}`.substring(0, 100),
          description: b.unlockCondition.substring(0, 100),
          value: `${b.level}`,
        })),
      );
    components.push(new ActionRowBuilder().addComponents(select));
  }

  components.push(survivalUI.buildSurvivalActionRow("town", userId));

  const payload = buildContainerV2({
    accentColorHex: survivalUI.getColor("emerald"),
    authorName: "NPC Backstory Collection",
    title: `${ui.getEmoji("book", "📚")} ${lang === "id" ? "Daftar Backstory" : "Backstory List"}`,
    description: `${lines.join("\n")}\n\n${lang === "id" ? "Pilih salah satu kisah yang sudah terbuka dari menu dropdown di bawah untuk membaca lengkap kisahnya." : "Select an unlocked story from dropdown below to read full lore."}`,
    buttonsRow: components,
    footerText: ui.getFooter("survival"),
  });

  const message = await interaction.editReply(payload);

  if (unlockedBackstories.length > 0) {
    createManagedCollector(message, interaction.user, {
      time: 120000,
      componentType: ComponentType.StringSelect,
      onCollect: async (i) => {
        await i.deferUpdate().catch(() => {});
        const selectedLevel = parseInt(i.values[0], 10);
        const storyItem = unlockedBackstories.find(
          (b) => b.level === selectedLevel,
        );

        if (!storyItem) return;

        const readerPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("moss"),
          authorName: `Backstory - ${npcId.toUpperCase()}`,
          title: `${ui.getEmoji("edu_word") || "📖"} ${storyItem.title}`,
          description: storyItem.content,
          buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
          footerText: ui.getFooter("survival"),
        });

        return i.editReply(readerPayload);
      },
    });
  }

  return message;
}

/**
 * Handle NPC schedule inspection
 */
async function handleSchedule(interaction, userId, lang) {
  const npcId = interaction.options.getString("npc");
  const survival = await cacheManager.getUserSurvival(userId);
  const hour = survival?.inGameHour || 8;

  if (npcId) {
    const state = npcScheduleEngine.getNpcStateAtTime(npcId, hour);
    const appearanceDesc = npcScheduleEngine.getAppearanceDescription(
      npcId,
      state.portraitVariant,
    );

    const payload = buildContainerV2({
      accentColorHex: survivalUI.getColor("emerald"),
      authorName: "NPC Schedule",
      title: `${ui.getEmoji("clock", "🕐")} ${lang === "id" ? "Jadwal Aktivitas NPC" : "NPC Activity Schedule"}`,
      description:
        lang === "id"
          ? `**Jam In-Game:** ${hour}:00\n**Lokasi:** ${state.location}\n**Aktivitas:** ${state.activity}\n**Status:** ${state.isAvailable ? "Tersedia" : "Tidak Tersedia"}${appearanceDesc ? `\n**Penampilan:** ${appearanceDesc}` : ""}`
          : `**In-Game Hour:** ${hour}:00\n**Location:** ${state.location}\n**Activity:** ${state.activity}\n**Status:** ${state.isAvailable ? "Available" : "Unavailable"}${appearanceDesc ? `\n**Appearance:** ${appearanceDesc}` : ""}`,
      buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
      footerText: ui.getFooter("survival"),
    });

    return await interaction.editReply(payload);
  }

  const locations = [
    "town_square",
    "market",
    "cafe",
    "farm",
    "clinic",
    "school",
    "smithy",
  ];
  const availableNpcs = [];

  for (const loc of locations) {
    const npcs = npcScheduleEngine.getAvailableNpcsAtLocation(loc, hour);
    availableNpcs.push(...npcs);
  }

  if (availableNpcs.length === 0) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Tidak Ada NPC" : "No NPCs Available"}`,
        description:
          lang === "id"
            ? `Tidak ada NPC yang tersedia pada jam ${hour}:00. Coba cek lagi di waktu lain.`
            : `No NPCs available at hour ${hour}:00. Try checking again at a different time.`,
        buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
        footerText: ui.getFooter("survival"),
      }),
    );
  }

  const lines = availableNpcs.slice(0, 10).map((npc) => {
    return `• **${npc.name}** (${npc.title})\n  ${ui.getEmoji("ui_location")} ${npc.currentState.location} - ${npc.currentState.activity}`;
  });

  const payload = buildContainerV2({
    accentColorHex: survivalUI.getColor("emerald"),
    authorName: "NPC Schedule",
    title: `${ui.getEmoji("clock", "🕐")} ${lang === "id" ? "NPC Tersedia Saat Ini" : "Currently Available NPCs"}`,
    description: `${lang === "id" ? `**Jam In-Game:** ${hour}:00\n\n` : `**In-Game Hour:** ${hour}:00\n\n`}${lines.join("\n\n")}`,
    buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
    footerText: ui.getFooter("survival"),
  });

  return await interaction.editReply(payload);
}

/**
 * Handle user's story progress report
 */
async function handleProgress(interaction, userId) {
  const [survival, profile, isolated] = await Promise.all([
    cacheManager.getUserSurvival(userId),
    cacheManager.getUserProfile(userId),
    safeReadIsolatedPrologue(userId),
  ]);

  const summary = await storyIntegration.getChapterQuestSummary(userId, {
    survival,
    profile,
    isolatedPrologueCompleted: Boolean(
      isolated?.ok && isolated.progress?.completed,
    ),
  });

  const lines = summary.chapters.map((ch) => {
    const badge = ch.completed ? "✅" : ch.unlocked ? "▶️" : "🔒";
    return `${badge} **${ch.title}**`;
  });

  const descParts = [
    `**Chapter Aktif:** ${summary.chapterTitle}`,
    `**Adegan:** ${summary.sceneTitle}`,
    "",
    "**Daftar Perjalanan:**",
    ...lines,
  ];

  if (summary.objectiveEval) {
    descParts.push(
      "",
      `**Objektif Saat Ini (${summary.objective.title}):**`,
      storyIntegration.formatObjectiveStatus(summary.objectiveEval),
    );
  }

  const nonce = randomBytes(6).toString("hex");
  const prefix = `survival_story_${nonce}`;
  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${prefix}_hub`)
      .setLabel("Buka Story Mode")
      .setStyle(ButtonStyle.Success),
  );

  const payload = finalizeStoryPayload(
    buildContainerV2({
      accentColorHex: survivalUI.getColor("emerald"),
      authorName: "Progres Cerita Naura Wilds",
      title: "Progres Cerita",
      description: descParts.join("\n"),
      buttonsRow: [
        navRow,
        survivalUI.buildSurvivalActionRow("town", userId, {
          survival,
          profile,
        }),
      ],
      footerText: ui.getFooter("survival"),
    }),
  );

  const message = await interaction.editReply(payload);
  attachStoryCollector(message, interaction, userId, prefix, payload);
  return message;
}
