"use strict";

const { randomBytes } = require("node:crypto");
const { MessageFlags } = require("discord.js");
const { disableComponents } = require("../../utils/NauraContainerBuilder");
const chapter = require("../data/storyDrafts/prologueSliceOfLife");
const {
  resolveStoryDisplayName,
  replaceStoryPlayer,
} = require("../helpers/storyDisplayName");
const {
  isPrologueStagingMode,
  isAllowedPrologueStagingInteraction,
} = require("../../config/prologueStagingIsolation");

const TIMEOUT_NOTICE =
  "-# Sesi cerita berhenti karena jeda waktu. Jalankan `/survival profile story` untuk melanjutkan dari adegan terakhir.";

function finalizePayload(payload) {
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

function buildTimedOutEditPayload(message) {
  const disabled = disableComponents(message?.components || []);
  let hasContainer = false;
  const updated = disabled.map((comp, idx) => {
    if (comp?.type === 17 && Array.isArray(comp.components)) {
      hasContainer = true;
      const isLastContainer = idx === disabled.length - 1;
      const alreadyHasNotice = comp.components.some(
        (child) =>
          child?.type === 10 &&
          typeof child.content === "string" &&
          child.content.includes("Sesi cerita berhenti"),
      );
      if (isLastContainer && !alreadyHasNotice && comp.components.length < 40) {
        return {
          ...comp,
          components: [
            ...comp.components,
            { type: 10, content: TIMEOUT_NOTICE },
          ],
        };
      }
    }
    return comp;
  });
  return {
    components: updated,
    ...(hasContainer ? { flags: MessageFlags.IsComponentsV2 } : {}),
  };
}

function toEphemeralPayload(payload) {
  return {
    ...payload,
    flags: (Number(payload?.flags) || 0) | MessageFlags.Ephemeral,
  };
}

/** Adapter siap diuji. Menghubungkan sesi VN slice of life ke store, renderer, dan collector. */
function createSliceOfLifeSession({
  store,
  renderer,
  createCollector,
  buildError,
  buildComplete = buildError,
  onComplete = null,
  onChoiceEffects = null,
  resolveScene = null,
}) {
  if (
    !store?.read ||
    !store?.transition ||
    !renderer?.renderScene ||
    typeof createCollector !== "function" ||
    typeof buildError !== "function"
  )
    throw new Error("Dependensi sesi tidak lengkap");

  async function start(interaction) {
    if (
      isPrologueStagingMode() &&
      !isAllowedPrologueStagingInteraction(interaction)
    ) {
      const payload = finalizePayload(
        buildError(
          "Sesi cerita prolog pada mode staging hanya dapat dijalankan di server Discord uji yang dikonfigurasi.",
        ),
      );
      if (interaction.deferred || interaction.replied) {
        return interaction.editReply(payload);
      }
      return interaction.reply(toEphemeralPayload(payload));
    }
    const ownerId = interaction.user.id;
    const initial = await store.read(ownerId);
    if (!initial.ok)
      return interaction.editReply(
        finalizePayload(
          buildError("Progres belum dapat dibaca. Coba lagi nanti."),
        ),
      );
    if (initial.progress.completed) {
      if (typeof onComplete === "function") {
        return onComplete(interaction, ownerId, initial.progress);
      }
      return interaction.editReply(
        finalizePayload(buildComplete("Prolog sudah selesai.")),
      );
    }
    return show(interaction, ownerId, initial.progress);
  }

  async function show(interaction, ownerId, progress) {
    const rawScene = chapter.scenes[progress.scene];
    if (!rawScene || progress.completed)
      return interaction.editReply(
        finalizePayload(
          buildError("Adegan tidak tersedia. Coba buka cerita kembali."),
        ),
      );
    const scene =
      typeof resolveScene === "function"
        ? (await resolveScene(rawScene, ownerId, interaction)) || rawScene
        : rawScene;
    const nonce = randomBytes(8).toString("hex");
    const prefix = `sol_${nonce}`;
    const choices = scene.choices || [
      { label: scene.end ? "Selesai" : "Lanjut" },
    ];
    const playerName = resolveStoryDisplayName(interaction);
    const payload = finalizePayload(
      await renderer.renderScene(
        {
          title: "Prolog · Hari Pertama",
          speakerName:
            scene.speaker === "Aku"
              ? replaceStoryPlayer("[Player]", playerName)
              : scene.speaker,
          showNameBox: true,
          dialogText: scene.text,
          characterId: scene.character,
          characterEmotion: scene.emotion,
          backgroundId: scene.background,
          location: scene.location,
          ...(Array.isArray(scene.stage) ? { stage: scene.stage } : {}),
          choices,
        },
        { customIdPrefix: prefix },
      ),
    );
    const message = await interaction.editReply(payload);
    let busy = false;
    createCollector(message, interaction.user, {
      time: 180000,
      denyMessage: "Ini bukan sesi cerita kamu.",
      autoDisableOnEnd: false,
      onCollect: async (button, collector) => {
        if (
          (isPrologueStagingMode() &&
            !isAllowedPrologueStagingInteraction(button)) ||
          (interaction.guildId &&
            button?.guildId &&
            button.guildId !== interaction.guildId)
        ) {
          if (!button.deferred && !button.replied) {
            await button.reply(
              toEphemeralPayload(
                finalizePayload(
                  buildError(
                    "Interaksi cerita ini hanya valid pada server Discord uji asal sesi.",
                  ),
                ),
              ),
            );
          }
          return;
        }
        const match = new RegExp(`^${prefix}_(\\d+)$`).exec(
          button.customId || "",
        );
        if (button.user?.id !== ownerId || !match || busy) {
          if (!button.deferred && !button.replied)
            await button.reply({
              content: "Tombol ini tidak lagi aktif.",
              flags: MessageFlags.Ephemeral,
            });
          return;
        }
        const selection = Number(match[1]);
        if (
          !Number.isSafeInteger(selection) ||
          selection < 0 ||
          selection >= choices.length
        ) {
          if (!button.deferred && !button.replied)
            await button.reply({
              content: "Pilihan tidak tersedia.",
              flags: MessageFlags.Ephemeral,
            });
          return;
        }
        busy = true;
        try {
          await button.deferUpdate();
        } catch {
          busy = false;
          return;
        }
        try {
          const currentScene = chapter.scenes[progress.scene];
          const pickedChoice = currentScene?.choices?.[selection] || null;
          const result = await store.transition(
            ownerId,
            progress.scene,
            selection,
          );
          if (!result.ok) {
            collector.stop("navigated");
            return await button.editReply(
              finalizePayload(
                buildError(
                  "Progres belum dapat dipastikan. Buka kembali cerita untuk memeriksa posisi terakhir.",
                ),
              ),
            );
          }
          if (pickedChoice?.effects && typeof onChoiceEffects === "function") {
            await onChoiceEffects(ownerId, pickedChoice.effects, {
              scene: progress.scene,
              selection,
            }).catch(() => {});
          }
          collector.stop("navigated");
          if (result.progress.completed) {
            if (typeof onComplete === "function") {
              return await onComplete(button, ownerId, result.progress);
            }
            return await button.editReply(
              finalizePayload(
                buildComplete("Prolog selesai. Terima kasih sudah bermain."),
              ),
            );
          }
          return await show(button, ownerId, result.progress);
        } catch (_) {
          busy = false;
          try {
            collector.stop("navigated");
          } catch (_) {}
          try {
            return await button.editReply(
              finalizePayload(
                buildError(
                  "Progres belum dapat dipastikan. Buka kembali cerita untuk memeriksa posisi terakhir.",
                ),
              ),
            );
          } catch (_) {
            return null;
          }
        }
      },
      onEnd: async (_collected, reason) => {
        if (
          reason === "time" &&
          message?.edit &&
          Array.isArray(message.components)
        ) {
          try {
            await message.edit(buildTimedOutEditPayload(message));
          } catch (_) {}
        }
      },
    });
    return message;
  }
  return { start };
}

module.exports = { createSliceOfLifeSession };
