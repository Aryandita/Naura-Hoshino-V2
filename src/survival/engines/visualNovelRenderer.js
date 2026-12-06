"use strict";

const {
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require("discord.js");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const { createManagedCollector } = require("../../utils/interactionPipeline");
const ui = require("../../config/ui");
const env = require("../../config/env");
const vnSceneCanvas = require("../../canvas/vnSceneCanvas");
const path = require("path");
const fs = require("fs");

const { CHARACTER_ALIASES, EMOTION_ALIASES } = vnSceneCanvas;

/**
 * Visual Novel Renderer untuk Survival Story Mode
 * Mengintegrasikan Canvas rendering dengan Discord Components V2
 */
class VisualNovelRenderer {
  constructor() {
    this.canvasWorkerPool = null;
    this.CHARACTER_ALIASES = CHARACTER_ALIASES;
    this.EMOTION_ALIASES = EMOTION_ALIASES;
  }

  getCanvasPool() {
    if (!this.canvasWorkerPool) {
      this.canvasWorkerPool = require("../../canvas/canvasWorkerPool");
    }
    return this.canvasWorkerPool;
  }

  /**
   * Render komposisi panggung Visual Novel 16:9 (background + karakter + badge) via Canvas.
   * Tidak pernah melempar error; mengembalikan null jika dinonaktifkan atau gagal.
   * @param {object} scene
   * @param {object} [options]
   * @returns {Promise<{ buffer: Buffer, filename: string, speakerName?: string } | null>}
   */
  async renderComposedScene(scene = {}, options = {}) {
    if (!scene || options?.disableCanvas) return null;

    try {
      const backgroundId = scene.background || scene.backgroundId || null;
      const characterId = scene.character || scene.characterId || null;
      const emotion = scene.emotion || scene.characterEmotion || "neutral";

      const backgroundPath = backgroundId
        ? this.getBackground(backgroundId)
        : null;

      let resolvedStage = [];
      if (Array.isArray(scene.stage)) {
        resolvedStage = scene.stage
          .slice(0, 3)
          .filter((entry) => entry && entry.id)
          .map((entry) => ({
            id: entry.id,
            name: entry.name || null,
            emotion: entry.emotion || "neutral",
            speaking: Boolean(entry.speaking),
            position: entry.position || undefined,
            portraitPath: this.getCharacterPortrait(
              entry.id,
              entry.emotion || "neutral",
            ),
          }));
      } else if (characterId) {
        resolvedStage = [
          {
            id: characterId,
            name: scene.speakerName || null,
            emotion,
            speaking:
              scene.speaking !== undefined ? Boolean(scene.speaking) : true,
            position: "center",
            portraitPath: this.getCharacterPortrait(characterId, emotion),
          },
        ];
      }

      const activeMember = resolvedStage.find((entry) => entry.speaking);
      const speakerName =
        activeMember?.name ||
        (scene.speakerName &&
        scene.speakerName !== "Narrator" &&
        scene.speakerName !== "System"
          ? scene.speakerName
          : undefined);

      const safeBg = backgroundId
        ? String(backgroundId).replace(/[^a-z0-9_-]+/gi, "_")
        : "";
      const safeChar = (resolvedStage[0]?.id || characterId || "")
        .toString()
        .replace(/[^a-z0-9_-]+/gi, "_");

      const filename =
        safeBg && resolvedStage.length === 0
          ? `vn_bg_${safeBg}.png`
          : `vn_scene_${[safeBg || "stage", safeChar].filter(Boolean).join("_")}.png`;

      const payload = {
        background: backgroundId,
        backgroundPath,
        character: characterId,
        emotion,
        location: scene.location || null,
        title: scene.title || null,
        speakerName,
        stage: resolvedStage,
        userId: options.userId || undefined,
      };

      const shouldBypassPool =
        options.useWorker === false ||
        (env.ISOLATED_TESTS && options.useWorker !== true);

      let buffer = null;
      if (shouldBypassPool) {
        buffer = await vnSceneCanvas.renderVnScene(payload);
      } else {
        try {
          buffer = await this.getCanvasPool().execute(
            "renderVnScene",
            payload,
            options.timeoutMs || 15000,
          );
        } catch {
          if (options.allowDirectFallback !== false) {
            buffer = await vnSceneCanvas.renderVnScene(payload);
          }
        }
      }

      if (!buffer || !Buffer.isBuffer(buffer)) return null;

      return {
        buffer,
        filename,
        ...(speakerName ? { speakerName } : {}),
      };
    } catch {
      return null;
    }
  }

  /**
   * Render VN scene dengan karakter, background, dan dialog
   */
  async renderScene(sceneData, options = {}) {
    const {
      characterId,
      characterEmotion = "neutral",
      backgroundId,
      speakerName,
      dialogText,
      dialog,
      choices = [],
      showNameBox = true,
      accentColor = "#FFB6C1",
      stage,
      location,
    } = sceneData;

    const files = [];
    let portraitFileName = null;
    let bgFileName = null;
    let topBannerName = null;

    if (characterId) {
      const portraitPath = this.getCharacterPortrait(
        characterId,
        characterEmotion,
      );
      if (portraitPath && fs.existsSync(portraitPath)) {
        portraitFileName = `vn_char_${characterId}_${characterEmotion}${path.extname(portraitPath)}`;
        files.push(
          new AttachmentBuilder(portraitPath, { name: portraitFileName }),
        );
      }
    }

    const hasStageVisuals =
      Boolean(backgroundId) ||
      Boolean(characterId) ||
      (Array.isArray(stage) && stage.length > 0) ||
      Boolean(options.forceCanvas);

    const composed = hasStageVisuals
      ? await this.renderComposedScene(
          {
            background: backgroundId,
            character: characterId,
            emotion: characterEmotion,
            location,
            title: sceneData.title,
            speakerName,
            stage,
          },
          options,
        )
      : null;

    if (composed && Buffer.isBuffer(composed.buffer)) {
      topBannerName = composed.filename;
      files.push(
        new AttachmentBuilder(composed.buffer, { name: composed.filename }),
      );
    } else if (backgroundId) {
      const bgPath = this.getBackground(backgroundId);
      if (bgPath && fs.existsSync(bgPath)) {
        bgFileName = `vn_bg_${backgroundId.replace(/\//g, "_")}${path.extname(bgPath)}`;
        files.push(new AttachmentBuilder(bgPath, { name: bgFileName }));
        topBannerName = bgFileName;
      }
    }

    const formattedDialog = this.formatDialog(
      dialogText,
      speakerName,
      showNameBox,
      dialog,
    );

    const actionRows = [];
    if (choices.length > 0) {
      const prefix = options.customIdPrefix || "vn_choice";
      const MAX_BUTTONS_PER_ROW = 5;
      for (let i = 0; i < choices.length; i += MAX_BUTTONS_PER_ROW) {
        const row = new ActionRowBuilder();
        const chunk = choices.slice(i, i + MAX_BUTTONS_PER_ROW);
        chunk.forEach((choice, chunkIndex) => {
          const index = i + chunkIndex;
          const labelText =
            typeof choice === "string"
              ? choice
              : choice.label || choice.text || `Pilihan ${index + 1}`;
          row.addComponents(
            new ButtonBuilder()
              .setCustomId(`${prefix}_${index}`)
              .setLabel(labelText.substring(0, 80))
              .setStyle(choice.style || ButtonStyle.Primary),
          );
        });
        actionRows.push(row);
      }
    }

    return buildContainerV2({
      accentColorHex: accentColor,
      authorName: speakerName || "Narrator",
      title: sceneData.title || "Story Mode",
      description: formattedDialog,
      topBannerAttachmentName: topBannerName || undefined,
      bannerPosition: topBannerName ? "top" : "bottom",
      iconURL: portraitFileName
        ? `attachment://${portraitFileName}`
        : undefined,
      files,
      buttonsRow: actionRows.length > 0 ? actionRows : undefined,
      footerText: ui.getFooter("survival"),
    });
  }

  /**
   * Format dialog text dengan styling
   */
  formatDialog(text, speakerName, showNameBox, dialogArray) {
    if (Array.isArray(dialogArray) && dialogArray.length > 0) {
      return dialogArray
        .map((d) => {
          if (!d.speaker || d.speaker === "Narrator") {
            return `*${d.text}*`;
          }
          return `**${d.speaker}:** "${d.text}"`;
        })
        .join("\n\n");
    }

    if (!showNameBox || !speakerName) {
      return `> ${text || ""}`;
    }

    return `**${speakerName}:**\n> ${text || ""}`;
  }

  /**
   * Get character portrait path berdasarkan emotion (termasuk EMOTION_ALIASES)
   */
  getCharacterPortrait(characterId, emotion = "neutral") {
    return vnSceneCanvas.resolvePortraitPath(characterId, emotion);
  }

  /**
   * Get background path
   */
  getBackground(backgroundId) {
    return vnSceneCanvas.resolveBackgroundPath(backgroundId);
  }

  /**
   * Create interactive VN message dengan managed collector
   */
  async sendInteractiveScene(interaction, sceneData, onChoice) {
    const payload = await this.renderScene(sceneData);
    const message = await interaction.editReply(payload);

    if (sceneData.choices && sceneData.choices.length > 0) {
      createManagedCollector(message, interaction.user, {
        time: 300000,
        componentType: ComponentType.Button,
        denyMessage: "Ini bukan sesi story mode kamu.",
        onCollect: async (i) => {
          const choiceIndex = parseInt(i.customId.split("_").pop(), 10);
          const choice = sceneData.choices[choiceIndex];

          if (choice && typeof onChoice === "function") {
            await i.deferUpdate().catch(() => {});
            await onChoice(i, choice, choiceIndex);
          }
        },
      });
    }

    return message;
  }
}

module.exports = new VisualNovelRenderer();
