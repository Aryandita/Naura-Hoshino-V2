"use strict";

const path = require("path");
const { MessageFlags } = require("discord.js");
const { logger } = require("../../managers/logger");

/**
 * Memastikan payload Components V2 menyematkan MessageFlags.IsComponentsV2
 * dan memeriksa konsistensi attachment:// agar terhindar dari galat 50035.
 * @param {object} options
 * @returns {object}
 */
function ensureComponentsV2Flags(options) {
  if (!options || typeof options !== "object") return options;
  const comps = options.components;
  if (!Array.isArray(comps) || comps.length === 0) return options;

  const hasV2 = comps.some(
    (c) =>
      c &&
      (c.type === 17 ||
        c.data?.type === 17 ||
        (c.type !== 1 && c.data?.type !== 1)),
  );
  if (hasV2) {
    options.flags = (options.flags || 0) | MessageFlags.IsComponentsV2;
  }

  try {
    if (!options.files) options.files = [];
    const attachedNames = new Set(
      (Array.isArray(options.files) ? options.files : [])
        .map((f) => {
          if (!f) return "";
          if (typeof f === "string") return path.basename(f);
          return f.name || f.attachment?.name || "";
        })
        .filter(Boolean),
    );
    const nauraExpression = require("../../utils/nauraExpression");
    const resolveAttachedExp = (fileName) => {
      const mood = fileName.replace(/^naura_/i, "").replace(/\.[^.]+$/, "");
      return nauraExpression.getAttachment(mood);
    };

    const auditItem = (node) => {
      if (!node || typeof node !== "object") return true;
      const url =
        node.accessory?.media?.url ||
        node.accessory?.data?.media?.url ||
        node.media?.url;
      if (typeof url === "string" && url.startsWith("attachment://")) {
        const fileName = url.slice("attachment://".length);
        if (!attachedNames.has(fileName)) {
          const expObj = resolveAttachedExp(fileName);
          if (expObj?.attachment) {
            options.files.push(expObj.attachment);
            attachedNames.add(fileName);
          } else if (node.accessory) {
            delete node.accessory;
          }
        }
      }
      if (Array.isArray(node.items)) {
        node.items = node.items.filter((item) => {
          const itemUrl = item?.media?.url || item?.data?.media?.url;
          if (
            typeof itemUrl !== "string" ||
            !itemUrl.startsWith("attachment://")
          ) {
            return true;
          }
          const fileName = itemUrl.slice("attachment://".length);
          if (attachedNames.has(fileName)) return true;
          const expObj = resolveAttachedExp(fileName);
          const attachedName =
            expObj?.attachment?.name || expObj?.fileName || null;
          if (expObj?.attachment && attachedName === fileName) {
            options.files.push(expObj.attachment);
            attachedNames.add(fileName);
            return true;
          }
          logger.debug(
            "[interactionGuards:auditItem] Referensi attachment gallery hilang dihapus: " +
              fileName,
          );
          return false;
        });
        if (node.items.length === 0) return false;
      }
      if (Array.isArray(node.components)) {
        node.components = node.components.filter(
          (child) => auditItem(child) !== false,
        );
      }
      return true;
    };

    const auditedComps = [];
    for (const comp of comps) {
      if (auditItem(comp) === false) continue;
      if (comp.data && auditItem(comp.data) === false) delete comp.data;
      auditedComps.push(comp);
    }
    if (auditedComps.length !== comps.length) options.components = auditedComps;
  } catch (_) {}

  return options;
}

module.exports = { ensureComponentsV2Flags };
