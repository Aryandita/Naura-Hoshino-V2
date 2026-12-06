"use strict";

const npcs = require("../data/npcs");
const {
  getSpouseStoryProfile,
  getSpousePersonalityArchetype,
} = require("../data/spouseStoryProfiles");
const { replaceStoryPlayer } = require("./storyDisplayName");

/**
 * Ganti token naratif {player}, {spouseName}, {spouseTitle}, {childName}, dan ekspresi pasangan.
 * Fungsi ini murni dan tidak mengubah data sumber statis.
 */
function interpolateStoryTokens(text, context = {}) {
  if (typeof text !== "string" || !text) return text;

  const playerName = context.playerName || "Petualang";
  const spouseProfile = context.spouseProfile || null;
  const spouseNpc = context.spouseId ? npcs[context.spouseId] : null;
  const spouseName =
    context.spouseName ||
    spouseProfile?.name ||
    spouseNpc?.name ||
    "Pasanganmu";
  const spouseTitle =
    spouseNpc?.title || spouseProfile?.climaxBoothTitle || "Pendamping Hidup";
  const childName = context.child?.name || context.childName || "Si Kecil";

  let out = replaceStoryPlayer(text, playerName, context.markdown !== false);

  const tokens = {
    "{spouseName}": spouseName,
    "{spouseTitle}": spouseTitle,
    "{childName}": childName,
    "{spouseEndearment}": spouseProfile?.endearment || "kawan hidup",
    "{spouseMorningGreeting}": spouseProfile?.morningGreeting || "",
    "{spouseTravelLine}": spouseProfile?.travelLine || "",
    "{spouseClimaxBooth}":
      spouseProfile?.climaxBoothTitle || "Paviliun Kolaborasi Warga",
    "{spouseClimaxDialogue}": spouseProfile?.climaxDialogue || "",
    "{spouseEpilogueVow}": spouseProfile?.epilogueVow || "",
    "{spouseHometownHook}": spouseProfile?.bab4HometownHook || "",
    "{spouseChildNote}": spouseProfile?.childMorningNote
      ? spouseProfile.childMorningNote.replace(/\{childName\}/g, childName)
      : "",
  };

  for (const [token, value] of Object.entries(tokens)) {
    if (out.includes(token)) {
      out = out.split(token).join(String(value));
    }
  }
  return out;
}

/**
 * Bangun konteks pasangan dan anak yang ternormalisasi untuk resolusi adegan.
 */
function buildStoryContext(rawContext = {}) {
  const flags = rawContext.progress?.flags || rawContext.flags || {};
  const liveMarried = Boolean(
    rawContext.marriageStatus?.isMarried && rawContext.marriageStatus?.spouseId,
  );
  const marriedAtStart = Boolean(flags.married_at_story_start);
  const spouseId =
    (marriedAtStart && flags.spouse_id_snapshot) ||
    rawContext.marriageStatus?.spouseId ||
    flags.spouse_id_snapshot ||
    null;

  const spouseProfile = spouseId ? getSpouseStoryProfile(spouseId) : null;
  const archetypeObj = spouseId
    ? getSpousePersonalityArchetype(spouseId)
    : null;
  const spouseArchetype =
    spouseProfile?.archetype || flags.spouse_archetype || null;

  return {
    playerName: rawContext.playerName || "Petualang",
    isMarried: liveMarried || marriedAtStart,
    marriedAtStart,
    spouseId,
    spouseName:
      rawContext.marriageStatus?.spouseName ||
      spouseProfile?.name ||
      (spouseId && npcs[spouseId]?.name) ||
      null,
    spouseArchetype,
    archetypeLabel: archetypeObj?.label || null,
    spouseProfile,
    child: rawContext.child || null,
    flags,
    markdown: rawContext.markdown !== false,
  };
}

/**
 * Pilih target scene cabang berdasarkan status pernikahan atau kepribadian pasangan.
 */
function resolveBranchTarget(branchSpec, rawContext = {}) {
  if (!branchSpec || typeof branchSpec !== "object") return null;
  const ctx = buildStoryContext(rawContext);

  const isEligible = branchSpec.requireMarriedAtStart
    ? ctx.marriedAtStart && Boolean(ctx.spouseId)
    : ctx.isMarried && Boolean(ctx.spouseId);

  if (!isEligible) {
    return branchSpec.single || null;
  }

  if (
    branchSpec.bySpouseId &&
    ctx.spouseId &&
    branchSpec.bySpouseId[ctx.spouseId]
  ) {
    return branchSpec.bySpouseId[ctx.spouseId];
  }
  if (
    branchSpec.byHomeRegion &&
    ctx.spouseProfile?.homeRegion &&
    branchSpec.byHomeRegion[ctx.spouseProfile.homeRegion]
  ) {
    return branchSpec.byHomeRegion[ctx.spouseProfile.homeRegion];
  }
  if (
    branchSpec.byArchetype &&
    ctx.spouseArchetype &&
    branchSpec.byArchetype[ctx.spouseArchetype]
  ) {
    return branchSpec.byArchetype[ctx.spouseArchetype];
  }
  return branchSpec.married || branchSpec.single || null;
}

/**
 * Filter pilihan adegan sesuai syarat kondisi cerita atau pernikahan.
 */
function filterAvailableChoices(choices, rawContext = {}) {
  if (!Array.isArray(choices)) return [];
  const ctx = buildStoryContext(rawContext);

  return choices.filter((choice) => {
    if (!choice) return false;
    const cond = choice.condition;
    if (!cond || typeof cond !== "object") return true;

    if (cond.requiresMarriedAtStart && !(ctx.marriedAtStart && ctx.spouseId)) {
      return false;
    }
    if (cond.requiresMarried && !(ctx.isMarried && ctx.spouseId)) {
      return false;
    }
    if (cond.requiresSingle && ctx.isMarried) {
      return false;
    }
    if (cond.requiresSpouseId) {
      const allowed = Array.isArray(cond.requiresSpouseId)
        ? cond.requiresSpouseId
        : [cond.requiresSpouseId];
      if (!ctx.spouseId || !allowed.includes(ctx.spouseId)) return false;
    }
    if (cond.requiresArchetype) {
      const allowed = Array.isArray(cond.requiresArchetype)
        ? cond.requiresArchetype
        : [cond.requiresArchetype];
      if (!ctx.spouseArchetype || !allowed.includes(ctx.spouseArchetype)) {
        return false;
      }
    }
    if (cond.requiresHomeRegion) {
      const allowed = Array.isArray(cond.requiresHomeRegion)
        ? cond.requiresHomeRegion
        : [cond.requiresHomeRegion];
      if (
        !ctx.spouseProfile?.homeRegion ||
        !allowed.includes(ctx.spouseProfile.homeRegion)
      ) {
        return false;
      }
    }
    if (cond.requiresFlag && !ctx.flags[cond.requiresFlag]) {
      return false;
    }
    if (cond.requiresChild && !ctx.child) {
      return false;
    }
    return true;
  });
}

function resolveStageArray(stage, ctx) {
  if (!Array.isArray(stage)) return undefined;
  return stage
    .map((entry) => {
      if (!entry || !entry.id) return null;
      const resolvedId =
        entry.id === "__spouse__" ? ctx.spouseId || "naura" : entry.id;
      const npcMeta = npcs[resolvedId];
      return {
        ...entry,
        id: resolvedId,
        name: entry.name
          ? interpolateStoryTokens(entry.name, ctx)
          : npcMeta?.name || resolvedId,
      };
    })
    .filter(Boolean);
}

/**
 * Resolusi satu scene lengkap (branch, override kepribadian pasangan, stage, token)
 * tanpa mengubah objek sumber chapter.
 */
function resolveSceneForPlayer(scene, rawContext = {}) {
  if (!scene || typeof scene !== "object") return null;
  const ctx = buildStoryContext(rawContext);

  const shouldApplyMarriedVariant = scene.requireMarriedAtStart
    ? ctx.marriedAtStart && Boolean(ctx.spouseId)
    : ctx.isMarried && Boolean(ctx.spouseId);

  let merged = { ...scene };

  if (shouldApplyMarriedVariant) {
    const spouseOverride =
      (scene.spouseOverrides &&
        ctx.spouseId &&
        scene.spouseOverrides[ctx.spouseId]) ||
      null;
    const archetypeOverride =
      (scene.archetypeVariants &&
        ctx.spouseArchetype &&
        scene.archetypeVariants[ctx.spouseArchetype]) ||
      null;
    const genericMarriedOverride = scene.spouseVariant || null;

    for (const layer of [
      genericMarriedOverride,
      archetypeOverride,
      spouseOverride,
    ]) {
      if (layer && typeof layer === "object") {
        merged = {
          ...merged,
          ...layer,
        };
      }
    }
  }

  const resolvedCharacter =
    merged.character === "__spouse__"
      ? ctx.spouseId || "naura"
      : merged.character;

  const resolvedDialog = Array.isArray(merged.dialog)
    ? merged.dialog.map((line) => ({
        ...line,
        speaker: interpolateStoryTokens(
          line.speaker === "__spouse__" ? "{spouseName}" : line.speaker,
          ctx,
        ),
        text: interpolateStoryTokens(line.text, ctx),
        character:
          line.character === "__spouse__"
            ? ctx.spouseId || "naura"
            : line.character,
      }))
    : undefined;

  const resolvedText =
    typeof merged.text === "string"
      ? interpolateStoryTokens(merged.text, ctx)
      : merged.text;

  const resolvedChoices = Array.isArray(merged.choices)
    ? filterAvailableChoices(merged.choices, ctx).map((choice) => ({
        ...choice,
        label: interpolateStoryTokens(choice.label, {
          ...ctx,
          markdown: false,
        }),
      }))
    : merged.choices;

  const resolvedStage = resolveStageArray(merged.stage, ctx);

  let childAppendix = "";
  if (
    shouldApplyMarriedVariant &&
    ctx.child &&
    merged.appendChildNote &&
    ctx.spouseProfile?.childMorningNote
  ) {
    childAppendix = interpolateStoryTokens(
      ctx.spouseProfile.childMorningNote,
      ctx,
    );
  }

  if (childAppendix && Array.isArray(resolvedDialog)) {
    resolvedDialog.push({
      speaker: "Narrator",
      text: childAppendix,
    });
  }

  return {
    ...merged,
    title: interpolateStoryTokens(merged.title, { ...ctx, markdown: false }),
    location: interpolateStoryTokens(merged.location, {
      ...ctx,
      markdown: false,
    }),
    character: resolvedCharacter,
    ...(resolvedStage ? { stage: resolvedStage } : {}),
    ...(resolvedDialog ? { dialog: resolvedDialog } : {}),
    ...(resolvedText !== undefined ? { text: resolvedText } : {}),
    ...(resolvedChoices ? { choices: resolvedChoices } : {}),
    resolvedContext: {
      isMarried: ctx.isMarried,
      marriedAtStart: ctx.marriedAtStart,
      spouseId: ctx.spouseId,
      spouseName: ctx.spouseName,
      spouseArchetype: ctx.spouseArchetype,
    },
  };
}

/**
 * Format ringkasan dampak pilihan untuk ditampilkan di UI Discord.
 */
function formatChoiceImpactLines(impactSummary = []) {
  if (!Array.isArray(impactSummary) || impactSummary.length === 0) return "";
  return [
    "**Dampak Pilihan:**",
    ...impactSummary.map((line) => `- ${line}`),
  ].join("\n");
}

module.exports = {
  interpolateStoryTokens,
  buildStoryContext,
  resolveBranchTarget,
  filterAvailableChoices,
  resolveSceneForPlayer,
  formatChoiceImpactLines,
};
