"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const uxHelper = require("./uxHelper");

test("uxHelper - resolveUserName handles various input formats", () => {
  // Direct string
  assert.equal(uxHelper.resolveUserName("Arya"), "Arya");

  // Discord Interaction structure with member displayName
  const mockInteraction = {
    member: { displayName: "Arya Prime" },
    user: { globalName: "Arya Global", username: "arya123" },
  };
  assert.equal(uxHelper.resolveUserName(mockInteraction), "Arya Prime");

  // Discord User object
  const mockUser = { globalName: "Naura Fan", username: "naurafan" };
  assert.equal(uxHelper.resolveUserName(mockUser), "Naura Fan");

  // Fallback
  assert.equal(uxHelper.resolveUserName(null), "Sobat Naura");
});

test("uxHelper - buildGoalGradientBar with head start and encouragement", () => {
  const result = uxHelper.buildGoalGradientBar({
    current: 30,
    target: 100,
    headStart: 20, // Total 50%
    length: 10,
    user: "Aryandita",
    lang: "id",
  });

  assert.equal(result.percent, 50);
  assert.equal(result.bar, "▰▰▰▰▰▱▱▱▱▱");
  assert.ok(result.customBar.includes("<:ui_bar_filled:"));
  assert.ok(result.customBar.includes("<:ui_bar_empty:"));
  assert.equal(result.remaining, 50);
  assert.ok(result.cheerMessage.includes("Kak Aryandita"));
  assert.ok(result.cheerMessage.includes("Progresmu mantap"));

  // Test useCustomEmojis: true
  const customResult = uxHelper.buildGoalGradientBar({
    current: 50,
    target: 100,
    useCustomEmojis: true,
    length: 4,
  });
  assert.equal(
    customResult.bar,
    "<:ui_bar_filled:1577872626204811264><:ui_bar_filled:1577872626204811264><:ui_bar_empty:1577872619015897108><:ui_bar_empty:1577872619015897108>",
  );
});

test("uxHelper - formatRecommendationBadge adds smart highlight", () => {
  const ui = require("../config/ui");
  assert.equal(
    uxHelper.formatRecommendationBadge("Putar Musik", true),
    `${ui.getEmoji("star") || "⭐"} Putar Musik (Rekomendasi Naura)`,
  );
  assert.equal(
    uxHelper.formatRecommendationBadge("Putar Musik", false),
    "Putar Musik",
  );
});

test("uxHelper - buildPriceAnchor displays visual comparison & discount badge", () => {
  const anchored = uxHelper.buildPriceAnchor({
    originalPrice: 1000,
    discountedPrice: 750,
    unit: "Star Fragments",
  });
  assert.ok(anchored.includes("~~1,000~~"));
  assert.ok(anchored.includes("**750**"));
  assert.ok(anchored.includes("[HEMAT 25%]"));
});

test("uxHelper - getPersonalityResponse produces personalized anime voice without Master", () => {
  const cooldownRes = uxHelper.getPersonalityResponse("cooldown", {
    user: "Ryaa",
    context: { retryAfter: 5 },
    lang: "id",
  });
  assert.ok(cooldownRes.includes("Kak Ryaa"));
  assert.ok(!cooldownRes.includes("Master"));

  const levelUpRes = uxHelper.getPersonalityResponse("levelUp", {
    user: "Ryaa",
    context: { level: 10 },
    lang: "en",
  });
  assert.ok(levelUpRes.includes("Ryaa"));
  assert.ok(levelUpRes.includes("Level 10"));
  assert.ok(!levelUpRes.includes("Master"));

  const ikeaRes = uxHelper.getPersonalityResponse("ikeaAppreciation", {
    user: "Ryaa",
    lang: "id",
  });
  assert.ok(ikeaRes.includes("Kak Ryaa"));
  assert.ok(ikeaRes.includes("estetik banget"));
});

test("uxHelper - buildTimelineStepTracker renders progressive visual steps", () => {
  const steps = [
    { label: "Buka Tiket" },
    { label: "Pemeriksaan Staff" },
    { label: "Tuntas" },
  ];

  const inProgress = uxHelper.buildTimelineStepTracker({
    steps,
    currentStepIndex: 1,
    user: "Aryandita",
    lang: "id",
  });

  assert.equal(inProgress.isComplete, false);
  assert.ok(inProgress.timeline.includes("Buka Tiket"));
  assert.ok(inProgress.timeline.includes("**[Pemeriksaan Staff]**"));
  assert.ok(inProgress.message.includes("Pemeriksaan Staff"));
  assert.ok(inProgress.message.includes("Kak Aryandita"));

  const completed = uxHelper.buildTimelineStepTracker({
    steps,
    currentStepIndex: 3,
    user: "Aryandita",
    lang: "id",
  });
  assert.equal(completed.isComplete, true);
  assert.ok(completed.message.includes("selesai tuntas"));
});

test("uxHelper - getModuleCategoryColor returns cohesive module colors", () => {
  assert.equal(uxHelper.getModuleCategoryColor("core"), "#FFC0CB");
  assert.equal(uxHelper.getModuleCategoryColor("music"), "#8A2BE2");
  assert.equal(uxHelper.getModuleCategoryColor("economy"), "#FFD700");
  assert.equal(uxHelper.getModuleCategoryColor("survival"), "#228B22");
  assert.equal(uxHelper.getModuleCategoryColor("admin"), "#9400D3");
});

test("uxHelper - buildAdaptiveDensityView separates beginner vs veteran views", () => {
  const newbie = uxHelper.buildAdaptiveDensityView({
    level: 2,
    user: "NewbiePlayer",
    lang: "id",
  });
  assert.equal(newbie.isVeteran, false);
  assert.ok(newbie.modeBadge.includes("Panduan Pemula"));

  const veteran = uxHelper.buildAdaptiveDensityView({
    level: 15,
    user: "ProPlayer",
    lang: "id",
  });
  assert.equal(veteran.isVeteran, true);
  assert.ok(veteran.modeBadge.includes("Mode Veteran"));
});

test("uxHelper - filterPredictiveSearch finds matches and falls back gracefully", () => {
  const catalog = [
    { name: "Kapak Kayu", value: "axe_wood", category: "tools" },
    { name: "Pedang Besi", value: "sword_iron", category: "weapons" },
    { name: "Apel Merah", value: "apple_red", category: "food" },
  ];

  const matched = uxHelper.filterPredictiveSearch({
    query: "pedang",
    items: catalog,
  });
  assert.equal(matched.length, 1);
  assert.equal(matched[0].value, "sword_iron");

  const fallback = uxHelper.filterPredictiveSearch({
    query: "pesawat",
    items: catalog,
    fallbackRecommendations: [
      { name: "⭐ Rekomendasi: Kapak Kayu", value: "axe_wood" },
    ],
  });
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].value, "axe_wood");
});

test("uxHelper - buildVisualTimeline renders numbered horizontal step tracker and progress calculations", () => {
  const steps = [
    { label: "Pilih Kategori" },
    { label: "Atur Parameter" },
    { label: "Simpan & Aktif" },
  ];

  const step1 = uxHelper.buildVisualTimeline({
    steps,
    currentStepIndex: 0,
    user: "Aryandita",
    lang: "id",
    style: "numbered",
  });

  assert.equal(step1.isComplete, false);
  assert.equal(step1.percent, 0);
  assert.equal(step1.totalSteps, 3);
  assert.ok(step1.timeline.includes("**[1️⃣ Pilih Kategori]**"));
  assert.ok(step1.timeline.includes("2️⃣ Atur Parameter"));
  assert.ok(step1.timeline.includes("──▶"));
  assert.ok(step1.message.includes("Tahap 1 dari 3"));

  const step2 = uxHelper.buildVisualTimeline({
    steps,
    currentStepIndex: 1,
    user: "Aryandita",
    lang: "en",
  });
  assert.equal(step2.percent, 33);
  assert.ok(step2.timeline.includes("Pilih Kategori~~"));
  assert.ok(step2.timeline.includes("**[2️⃣ Atur Parameter]**"));
  assert.ok(step2.message.includes("Step 2 of 3"));

  const completed = uxHelper.buildVisualTimeline({
    steps,
    currentStepIndex: 3,
    user: "Aryandita",
    lang: "id",
  });
  assert.equal(completed.isComplete, true);
  assert.equal(completed.percent, 100);
  assert.ok(completed.message.includes("selesai tuntas"));
});

test("uxHelper - buildEmptyStatePrompt generates personalized empty state with CTA button", () => {
  const inventoryEmpty = uxHelper.buildEmptyStatePrompt({
    type: "inventory",
    user: "Aryandita",
    lang: "id",
  });

  assert.ok(inventoryEmpty.title.includes("Inventarismu Masih Kosong"));
  assert.ok(inventoryEmpty.description.includes("Kak Aryandita"));
  assert.equal(inventoryEmpty.expression, "Akward");
  assert.ok(inventoryEmpty.buttonsRow);
  assert.equal(inventoryEmpty.actionSuggestion, "/survival collect");

  const ticketEmptyEn = uxHelper.buildEmptyStatePrompt({
    type: "ticket",
    user: "Sarah",
    lang: "en",
  });
  assert.ok(ticketEmptyEn.title.includes("No Open Tickets Found"));
  assert.ok(ticketEmptyEn.description.includes("Sarah"));
  assert.equal(ticketEmptyEn.expression, "Cheers");

  const dungeonEmpty = uxHelper.buildEmptyStatePrompt({
    type: "dungeon",
    user: "Hero",
    lang: "id",
  });
  assert.ok(dungeonEmpty.title.includes("Pintu Dungeon Terkunci"));
  assert.ok(dungeonEmpty.description.includes("Dungeon Pass"));

  const fallbackEmpty = uxHelper.buildEmptyStatePrompt({
    type: "unknown_module",
    user: "Player",
  });
  assert.ok(fallbackEmpty.title.includes("Data Masih Kosong"));
});

test("uxHelper - buildQuickNumericChips calculates instant percentage and fixed numeric chips", () => {
  const balance = 10000;
  const chipsResult = uxHelper.buildQuickNumericChips({
    totalBalance: balance,
    currentAmount: 500,
    prefix: "pay_chip",
    unit: "NSF",
  });

  assert.ok(Array.isArray(chipsResult.chips));
  assert.ok(chipsResult.buttonsRow);

  const chip10 = chipsResult.chips.find((c) => c.label === "10%");
  assert.ok(chip10);
  assert.equal(chip10.value, 1000);

  const chip25 = chipsResult.chips.find((c) => c.label === "25%");
  assert.ok(chip25);
  assert.equal(chip25.value, 2500);

  const chip50 = chipsResult.chips.find((c) => c.label === "50%");
  assert.ok(chip50);
  assert.equal(chip50.value, 5000);

  const chipMax = chipsResult.chips.find((c) => c.label === "MAX");
  assert.ok(chipMax);
  assert.equal(chipMax.value, 10000);

  // Edge case: 0 balance
  const zeroResult = uxHelper.buildQuickNumericChips({
    totalBalance: 0,
    currentAmount: 0,
    prefix: "test_zero",
  });
  assert.equal(zeroResult.chips.find((c) => c.label === "MAX").value, 0);
});

test("uxHelper - buildEmptyStatePrompt strips custom emoji tags from button labels and sets structured emoji", () => {
  const customEmojiTag = "<:ui_cart:1577432853761761544>";
  const expectedEmoji = {
    id: "1577432853761761544",
    name: "ui_cart",
    animated: false,
  };

  // Explicit ctaEmoji
  const withExplicitEmoji = uxHelper.buildEmptyStatePrompt({
    type: "dungeon",
    user: "Aryandita",
    lang: "id",
    ctaLabel: "Kunjungi Warung Desa",
    ctaEmoji: customEmojiTag,
  });
  const explicitBtnJson = withExplicitEmoji.buttonsRow.components[0].toJSON();
  assert.equal(explicitBtnJson.label, "Kunjungi Warung Desa");
  assert.deepEqual(explicitBtnJson.emoji, expectedEmoji);

  // Legacy inline custom emoji inside ctaLabel
  const withLegacyInline = uxHelper.buildEmptyStatePrompt({
    type: "dungeon",
    user: "Aryandita",
    lang: "id",
    ctaLabel: `${customEmojiTag} Kunjungi Warung Desa`,
  });
  const legacyBtnJson = withLegacyInline.buttonsRow.components[0].toJSON();
  assert.equal(legacyBtnJson.label, "Kunjungi Warung Desa");
  assert.deepEqual(legacyBtnJson.emoji, expectedEmoji);

  // All 8 built-in templates must produce button labels free of <:...:...> tags
  const templateTypes = [
    "inventory",
    "ticket",
    "barter",
    "dungeon",
    "history",
    "clan",
    "quest",
    "default",
  ];
  for (const lang of ["id", "en"]) {
    for (const type of templateTypes) {
      const res = uxHelper.buildEmptyStatePrompt({
        type,
        user: "Tester",
        lang,
      });
      const btnJson = res.buttonsRow.components[0].toJSON();
      assert.ok(btnJson.label && btnJson.label.length > 0);
      assert.doesNotMatch(
        btnJson.label,
        /<a?:\w+:\d+>/,
        `Template "${type}" (${lang}) tidak boleh menyisakan tag custom emoji di label tombol`,
      );
    }
  }
});

test("uxHelper - resolveButtonEmojiAndLabel strips leading Unicode emoji when custom emoji tag is also present", () => {
  const dualResult = uxHelper.resolveButtonEmojiAndLabel({
    rawLabel: "🎮 <:ui_box:1576016724501733437> Both",
  });
  assert.equal(dualResult.cleanLabel, "Both");
  assert.equal(dualResult.resolvedEmojiRaw, "<:ui_box:1576016724501733437>");

  const reversedDualResult = uxHelper.resolveButtonEmojiAndLabel({
    rawLabel: "<:ui_box:1576016724501733437> 🎮 Both",
  });
  assert.equal(reversedDualResult.cleanLabel, "Both");
  assert.equal(
    reversedDualResult.resolvedEmojiRaw,
    "<:ui_box:1576016724501733437>",
  );

  const suppressedResult = uxHelper.resolveButtonEmojiAndLabel({
    rawLabel: "🎮 <:ui_box:1576016724501733437> Both",
    explicitEmoji: false,
  });
  assert.equal(suppressedResult.cleanLabel, "Both");
  assert.equal(suppressedResult.resolvedEmojiRaw, null);

  const promptResult = uxHelper.buildEmptyStatePrompt({
    type: "default",
    user: "Aryandita",
    lang: "id",
    ctaLabel: "🎮 <:ui_box:1576016724501733437> Both",
  });
  const btnJson = promptResult.buttonsRow.components[0].toJSON();
  assert.equal(btnJson.label, "Both");
  assert.deepEqual(btnJson.emoji, {
    id: "1576016724501733437",
    name: "ui_box",
    animated: false,
  });
});

test("calculator - error reply preserves MessageFlags.IsComponentsV2 with MessageFlags.Ephemeral", async () => {
  const { MessageFlags } = require("discord.js");
  const calculator = require("../../plugin/utility/calculator");

  let capturedReply = null;
  const mockInteraction = {
    replied: false,
    deferred: false,
    options: {
      getString: () => "invalid_expr()",
    },
    reply: async (payload) => {
      capturedReply = payload;
      return payload;
    },
    editReply: async (payload) => {
      capturedReply = payload;
      return payload;
    },
  };

  await calculator.execute(mockInteraction);

  assert.ok(
    capturedReply,
    "calculator.execute must reply on invalid expression",
  );
  assert.equal(
    capturedReply.flags,
    MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  );
  assert.ok(
    Array.isArray(capturedReply.components) &&
      capturedReply.components[0]?.type === 17,
    "error payload must retain Components V2 container",
  );
});

test("hubMenuHelper - validateHubOwner preserves MessageFlags.IsComponentsV2 with MessageFlags.Ephemeral", async () => {
  const { MessageFlags } = require("discord.js");
  const { validateHubOwner } = require("./hubMenuHelper");

  let capturedReply = null;
  const nonOwnerInteraction = {
    user: { id: "user_other" },
    localeLang: "id",
    reply: async (payload) => {
      capturedReply = payload;
      return payload;
    },
  };

  const allowed = await validateHubOwner(
    nonOwnerInteraction,
    "user_owner",
    "fun",
  );

  assert.equal(allowed, false);
  assert.ok(capturedReply, "validateHubOwner must reply for non-owner");
  assert.equal(
    capturedReply.flags,
    MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  );
  assert.ok(
    Array.isArray(capturedReply.components) &&
      capturedReply.components[0]?.type === 17,
    "owner guard reply must retain Components V2 container",
  );

  let ownerReplied = false;
  const ownerInteraction = {
    user: { id: "user_owner" },
    localeLang: "id",
    reply: async () => {
      ownerReplied = true;
    },
  };
  const ownerAllowed = await validateHubOwner(
    ownerInteraction,
    "user_owner",
    "fun",
  );
  assert.equal(ownerAllowed, true);
  assert.equal(ownerReplied, false);
});
