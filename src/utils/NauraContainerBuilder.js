const { MessageFlags, AttachmentBuilder } = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");
const ui = new Proxy(
  {},
  {
    get: (_, prop) => require("../config/ui")[prop],
  },
);
const designTokens = require("../config/tokens/designTokens");
const nauraExpression = require("./nauraExpression");
const nauraText = require("./nauraText");
const uxHelper = require("./uxHelper");
const languageManager = require("../managers/languageManager");
const {
  MAX_DESCRIPTION_LENGTH,
  MAX_FIELD_LENGTH,
  truncateText,
  enforceComponentBudget,
} = require("./componentBudget");
const {
  replaceContainerUnicodeEmojis,
  normalizeComponentRowEmojis,
} = require("./containerEmojiNormalizer");

// Catatan pemotongan sengaja memakai teks tetap, bukan kunci bahasa.
// Pesan ini hanya muncul saat pemanggil salah ukuran, dan menambah kunci baru
// berarti menambah kewajiban penerjemahan untuk kondisi yang seharusnya tidak
// pernah dilihat pengguna.
const TRUNCATION_NOTICE =
  "-# Sebagian isi dipotong karena melewati batas tampilan Discord.";

const PILLAR_COLORS = Object.freeze({
  // Naura: naura, theme_naura, ekskul, core (0xFFC0CB)
  naura: 0xffc0cb,
  theme_naura: 0xffc0cb,
  ekskul: 0xffc0cb,
  core: 0xffc0cb,

  // Survival: survival, theme_survival, adisha, wilds (0x86EFAC)
  survival: 0x86efac,
  theme_survival: 0x86efac,
  adisha: 0x86efac,
  wilds: 0x86efac,

  // Dashboard: dashboard, theme_dashboard, kontrol, osis, admin, system (0x22D3EE)
  dashboard: 0x22d3ee,
  theme_dashboard: 0x22d3ee,
  kontrol: 0x22d3ee,
  osis: 0x22d3ee,
  admin: 0x22d3ee,
  system: 0x22d3ee,
});

const FOOTER_CATEGORY_PILLAR_MAP = Object.freeze({
  // Survival domain
  survival: 0x86efac,
  theme_survival: 0x86efac,
  adisha: 0x86efac,
  wilds: 0x86efac,

  // Dashboard domain
  dashboard: 0x22d3ee,
  theme_dashboard: 0x22d3ee,
  kontrol: 0x22d3ee,
  osis: 0x22d3ee,
  admin: 0x22d3ee,
  system: 0x22d3ee,

  // Naura domain
  naura: 0xffc0cb,
  theme_naura: 0xffc0cb,
  ekskul: 0xffc0cb,
  core: 0xffc0cb,
  default: 0xffc0cb,
});

function parseColorToInt(colorVal) {
  if (typeof colorVal === "number") {
    return Number.isFinite(colorVal) ? colorVal : null;
  }
  if (typeof colorVal === "string") {
    const cleaned = colorVal.trim().replace(/^#|^0x/i, "");
    const parsed = parseInt(cleaned, 16);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function resolvePillarColor(pillar) {
  if (!pillar || typeof pillar !== "string") return null;
  const key = pillar.trim().toLowerCase();

  if (
    Object.prototype.hasOwnProperty.call(PILLAR_COLORS, key) &&
    typeof PILLAR_COLORS[key] === "number"
  ) {
    return PILLAR_COLORS[key];
  }

  if (designTokens && designTokens.PILLARS) {
    for (const [themeKey, p] of Object.entries(designTokens.PILLARS)) {
      if (
        p &&
        ((p.id && p.id.toLowerCase() === key) ||
          themeKey.toLowerCase() === key) &&
        typeof p.discordAccent === "number" &&
        Number.isFinite(p.discordAccent)
      ) {
        return p.discordAccent;
      }
    }
  }

  return null;
}

function resolveFooterCategoryColor(category, fallbackColorInt = 0xffc0cb) {
  const safeFallback =
    typeof fallbackColorInt === "number" && Number.isFinite(fallbackColorInt)
      ? fallbackColorInt
      : 0xffc0cb;
  if (!category || typeof category !== "string") return safeFallback;
  const key = category.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(
    FOOTER_CATEGORY_PILLAR_MAP,
    key,
  ) && typeof FOOTER_CATEGORY_PILLAR_MAP[key] === "number"
    ? FOOTER_CATEGORY_PILLAR_MAP[key]
    : safeFallback;
}

function resolveContainerAccentColor({
  accentColorHex,
  color,
  pillar,
  footerCategory = "core",
  defaultColor = ui.getColor("primary") || designTokens.BRAND.primary.hex,
} = {}) {
  // 1. Explicit accentColorHex / color has highest precedence
  const explicit = parseColorToInt(accentColorHex) ?? parseColorToInt(color);
  if (explicit !== null) {
    return explicit;
  }

  // 2. Explicit pillar parameter
  const pillarColor = resolvePillarColor(pillar);
  if (pillarColor !== null) {
    return pillarColor;
  }

  // 3. Inferred pillar from footerCategory
  const defaultColorInt = parseColorToInt(defaultColor) ?? 0xffc0cb;
  return resolveFooterCategoryColor(footerCategory, defaultColorInt);
}

function textDisplay(content) {
  return { type: 10, content };
}

function separatorComp(divider = true, spacing = 1) {
  return { type: 14, divider, spacing };
}

let loggerRef;
function getLogger() {
  if (loggerRef === undefined) {
    try {
      loggerRef = require("../managers/logger").logger;
    } catch (error) {
      loggerRef = null;
    }
  }
  return loggerRef;
}

function warnMissingTitle(author) {
  const log = getLogger();
  if (!log) return;
  log.warn(
    `[ContainerV2] Judul kosong pada container "${author}". Header sudah dirapikan otomatis, tapi pemanggil ini sebaiknya diberi title.`,
  );
}

function resolveLanguage(langOrContext) {
  if (!langOrContext) return languageManager.default;
  if (typeof langOrContext === "string")
    return languageManager.normalize(langOrContext);
  if (typeof langOrContext === "object" && langOrContext !== null) {
    if (langOrContext.localeLang)
      return languageManager.normalize(langOrContext.localeLang);
    if (langOrContext.locale)
      return languageManager.normalize(langOrContext.locale);
    const userId = langOrContext.user?.id || langOrContext.author?.id;
    if (userId) {
      const cached = languageManager.userCache?.get(userId);
      if (cached && cached.expiresAt > Date.now()) return cached.lang;
    }
  }
  return languageManager.default;
}

function t(lang, key, placeholders) {
  return languageManager.translateSync(lang, key, placeholders);
}

function pick(opts, key) {
  return typeof opts === "object" && opts !== null ? opts[key] : undefined;
}

function resolveMediaUrl(ref) {
  if (!ref) return null;
  if (typeof ref === "object" && typeof ref.name === "string") {
    return `attachment://${ref.name}`;
  }
  if (typeof ref !== "string") return null;
  if (
    ref.startsWith("http://") ||
    ref.startsWith("https://") ||
    ref.startsWith("attachment://")
  ) {
    return ref;
  }
  return `attachment://${ref}`;
}

function isAttachmentPresent(ref, filesList) {
  if (!ref || !ref.startsWith("attachment://")) return true;
  const targetName = ref.slice("attachment://".length);
  if (!Array.isArray(filesList) || filesList.length === 0) return false;
  return filesList.some((item) => {
    if (!item) return false;
    if (typeof item === "string")
      return path.basename(item) === targetName || item === targetName;
    if (item.name && item.name === targetName) return true;
    if (item.attachment && typeof item.attachment === "string") {
      return (
        path.basename(item.attachment) === targetName ||
        item.attachment === targetName
      );
    }
    return false;
  });
}

function resolveAttachmentUrl(ref, filesList, context) {
  if (!ref) return null;
  const resolved = resolveMediaUrl(ref);
  if (!resolved) return null;
  if (!resolved.startsWith("attachment://")) return resolved;
  if (!isAttachmentPresent(resolved, filesList)) {
    const log = getLogger();
    if (log) {
      log.warn(
        `[ContainerV2] ${context || "attachment"} "${ref}" mereferensikan attachment yang tidak ada di array files. Item diabaikan untuk mencegah DiscordAPIError[50035].`,
      );
    }
    return null;
  }
  return resolved;
}

function buildContainerV2(arg1 = {}, arg2) {
  const opts =
    arg2 && typeof arg2 === "object"
      ? arg2
      : arg1 && typeof arg1 === "object"
        ? arg1
        : {};
  const {
    lang,
    interaction,
    pillar,
    footerCategory = "core",
    accentColorHex,
    authorName,
    title,
    iconURL,
    expression,
    expressionImage = "auto",
    expressionEmoji = true,
    expressionAs = "icon",
    description,
    bodySections = [],
    fields = [],
    color,
    topBannerAttachmentName,
    bannerPosition = "bottom",
    media,
    mediaUrl,
    imageAttachment,
    mediaAttachmentNames = [],
    fileAttachmentNames = [],
    files = [],
    selectMenu,
    components,
    allowCleanup = false,
    expiresInSeconds = null,
    preserveUnicodeEmojis = false,
    footerText,
  } = opts;
  let { bannerAttachmentName, buttonsRow } = opts;
  const normalizeBodyText = (value) =>
    preserveUnicodeEmojis || typeof value !== "string"
      ? value
      : replaceContainerUnicodeEmojis(value);
  const hasExplicitLang = Boolean(lang || interaction);
  const activeLang = resolveLanguage(lang || interaction);
  const defaultColor = ui.getColor("primary") || designTokens.BRAND.primary.hex;
  const accentColor = resolveContainerAccentColor({
    accentColorHex,
    color,
    pillar,
    footerCategory,
    defaultColor,
  });
  if (!bannerAttachmentName) {
    bannerAttachmentName = imageAttachment || media || mediaUrl || undefined;
  }
  if (selectMenu || components) {
    const mergedRows = [];
    if (selectMenu) {
      mergedRows.push(
        ...(Array.isArray(selectMenu) ? selectMenu : [selectMenu]),
      );
    }
    if (buttonsRow) {
      mergedRows.push(
        ...(Array.isArray(buttonsRow) ? buttonsRow : [buttonsRow]),
      );
    }
    if (components) {
      mergedRows.push(
        ...(Array.isArray(components) ? components : [components]),
      );
    }
    buttonsRow = mergedRows;
  }
  const containerComponents = [];

  // Indeks komponen yang boleh dikorbankan bila payload melewati batas Discord.
  // Header, gambar, tombol, dan footer tidak pernah masuk daftar ini.
  const droppableIndices = [];

  const cleanAuthor = authorName ? ui.stripCustomEmojis(authorName) : "";
  const cleanFooter = footerText
    ? ui.stripCustomEmojis(footerText)
    : ui.getFooter(footerCategory, hasExplicitLang ? activeLang : null);

  const attachedFiles = Array.isArray(files) ? [...files] : [];
  let headerIconURL = iconURL;
  let expressionGalleryRef = null;
  let headerTitle =
    typeof title === "string" && title.trim().length > 0
      ? normalizeBodyText(title)
      : null;

  // Deskripsi dipangkas lebih dulu. Teks sepanjang ini sudah tidak nyaman dibaca,
  // dan menyisakan ruang untuk header, field, serta footer.
  const bodyDescription = truncateText(
    normalizeBodyText(description),
    MAX_DESCRIPTION_LENGTH,
  );

  // Potret NPC/iconURL menempati slot thumbnail yang sama dengan ekspresi,
  // jadi gambar existing menang mutlak dan blok ekspresi dilewati seluruhnya.
  if (expression && expressionAs !== "none" && !iconURL) {
    const useImage =
      expressionImage === "auto"
        ? nauraExpression.shouldAttachImage(expression)
        : Boolean(expressionImage);

    const face = useImage ? nauraExpression.getAttachment(expression) : null;

    if (face) {
      attachedFiles.push(face.attachment);
      if (expressionAs === "gallery") {
        expressionGalleryRef = face.url;
      } else if (!headerIconURL) {
        headerIconURL = face.url;
      }
    } else if (expressionEmoji) {
      const expressionIcon = nauraExpression.getEmoji(expression);
      if (
        expressionIcon &&
        headerTitle &&
        !headerTitle.includes(expressionIcon)
      ) {
        headerTitle = `${expressionIcon} ${headerTitle}`;
      }
    }
  }

  if (!headerTitle && cleanAuthor) warnMissingTitle(cleanAuthor);

  headerIconURL = resolveAttachmentUrl(
    headerIconURL,
    attachedFiles,
    "headerIconURL",
  );

  const headerLines = [];
  if (cleanAuthor) headerLines.push(`-# ${cleanAuthor}`);
  if (headerTitle) headerLines.push(`## ${headerTitle}`);
  const headerText = headerLines.join("\n");

  if (headerText) {
    if (headerIconURL) {
      containerComponents.push({
        type: 9,
        components: [textDisplay(headerText)],
        accessory: { type: 11, media: { url: headerIconURL } },
      });
    } else {
      containerComponents.push(textDisplay(headerText));
    }

    containerComponents.push(separatorComp(true, 1));
  } else if (headerIconURL && bodyDescription) {
    containerComponents.push({
      type: 9,
      components: [textDisplay(bodyDescription)],
      accessory: { type: 11, media: { url: headerIconURL } },
    });
    containerComponents.push(separatorComp(true, 1));
  }

  // -- Top Banner (jika bannerPosition === 'top' atau ada topBannerAttachmentName) --
  const topRef =
    topBannerAttachmentName ||
    (bannerPosition === "top" ? bannerAttachmentName : null);
  const topMediaUrl = topRef
    ? resolveAttachmentUrl(topRef, attachedFiles, "topBannerAttachmentName")
    : null;
  if (topMediaUrl) {
    containerComponents.push({
      type: 12,
      items: [{ media: { url: topMediaUrl } }],
    });
    containerComponents.push(separatorComp(true, 1));
  }

  const descriptionAlreadyShown =
    !headerText && Boolean(headerIconURL) && Boolean(bodyDescription);
  if (bodyDescription && !descriptionAlreadyShown) {
    containerComponents.push(textDisplay(bodyDescription));
  }

  if (Array.isArray(bodySections) && bodySections.length > 0) {
    for (const sectionText of bodySections) {
      if (typeof sectionText !== "string" || !sectionText.trim()) continue;
      containerComponents.push(separatorComp(true, 1));
      containerComponents.push(
        textDisplay(
          truncateText(normalizeBodyText(sectionText), MAX_DESCRIPTION_LENGTH),
        ),
      );
    }
  }

  if (Array.isArray(fields) && fields.length > 0) {
    fields.forEach((field) => {
      const fieldName = normalizeBodyText(field.name || field.label || "");
      const value = truncateText(
        normalizeBodyText(field.value),
        MAX_FIELD_LENGTH,
      );
      droppableIndices.push(containerComponents.length);
      containerComponents.push(textDisplay(`**${fieldName}**\n${value}`));
    });
  }

  // -- Bottom Banner / Media Gallery --
  const bottomBannerRef =
    bannerPosition !== "top" ? bannerAttachmentName : null;
  const bottomGalleryRefs = [
    bottomBannerRef,
    ...(Array.isArray(mediaAttachmentNames) ? mediaAttachmentNames : []),
    expressionGalleryRef,
  ]
    .filter(Boolean)
    .map((ref) =>
      resolveAttachmentUrl(ref, attachedFiles, "mediaAttachmentNames"),
    )
    .filter(Boolean)
    .slice(0, 10);

  if (bottomGalleryRefs.length > 0) {
    containerComponents.push(separatorComp(true, 1));
    containerComponents.push({
      type: 12,
      items: bottomGalleryRefs.map((ref) => ({
        media: { url: resolveMediaUrl(ref) },
      })),
    });
  }

  if (Array.isArray(fileAttachmentNames)) {
    fileAttachmentNames
      .filter(Boolean)
      .map((name) =>
        resolveAttachmentUrl(name, attachedFiles, "fileAttachmentNames"),
      )
      .filter(Boolean)
      .forEach((url) => {
        containerComponents.push({
          type: 13,
          file: { url },
        });
      });
  }

  let rowsArray = [];
  if (buttonsRow) {
    const rows = Array.isArray(buttonsRow) ? buttonsRow : [buttonsRow];
    rowsArray = rows.reduce((acc, row) => {
      if (row) {
        const rowJson = typeof row.toJSON === "function" ? row.toJSON() : row;
        if (
          rowJson &&
          Array.isArray(rowJson.components) &&
          rowJson.components.length > 0
        ) {
          acc.push(rowJson);
        }
      }
      return acc;
    }, []);
  }

  // Deduplikasi custom_id di seluruh baris interaktif untuk mencegah COMPONENT_CUSTOM_ID_DUPLICATED
  const seenCustomIds = new Set();
  const sanitizedRows = [];
  for (const rowJson of rowsArray) {
    if (!rowJson || !Array.isArray(rowJson.components)) continue;
    const uniqueComps = [];
    for (const comp of rowJson.components) {
      if (comp && comp.custom_id) {
        if (seenCustomIds.has(comp.custom_id)) {
          const log = getLogger();
          if (log) {
            log.warn(
              `[ContainerV2] Duplikat custom_id "${comp.custom_id}" terdeteksi dan diabaikan untuk mencegah DiscordAPIError[50035].`,
            );
          }
          continue;
        }
        seenCustomIds.add(comp.custom_id);
      }
      uniqueComps.push(comp);
    }
    if (uniqueComps.length > 0) {
      sanitizedRows.push(
        normalizeComponentRowEmojis({ ...rowJson, components: uniqueComps }),
      );
    }
  }
  rowsArray = sanitizedRows;

  if (allowCleanup && !seenCustomIds.has("msg_cleanup")) {
    const cleanupBtn = {
      type: 2, // BUTTON
      style: 2, // SECONDARY
      custom_id: "msg_cleanup",
      label: "Bersihkan (+3 SC)",
      emoji: ui.parseEmoji(ui.getEmoji("ui_broom")) || { name: "🧹" },
    };

    let appended = false;
    if (rowsArray.length > 0) {
      const lastRow = rowsArray[rowsArray.length - 1];
      const isButtonRow =
        Array.isArray(lastRow.components) &&
        lastRow.components.every((c) => c.type === 2);
      if (isButtonRow && lastRow.components.length < 5) {
        lastRow.components.push(cleanupBtn);
        appended = true;
      }
    }

    if (!appended) {
      rowsArray.push({
        type: 1, // ACTION_ROW
        components: [cleanupBtn],
      });
    }
    seenCustomIds.add("msg_cleanup");
  }

  if (rowsArray.length > 0) {
    containerComponents.push(separatorComp(false, 1));
    rowsArray.forEach((rowJson) => containerComponents.push(rowJson));
  }

  // -- Indikator Auto-Delete Countdown --
  if (typeof expiresInSeconds === "number" && expiresInSeconds > 0) {
    const expireTimestamp =
      Math.floor(Date.now() / 1000) + Math.round(expiresInSeconds);
    containerComponents.push(
      textDisplay(
        `-# ${ui.getEmoji("ui_stopwatch") || "⏱️"} Pesan ini otomatis terhapus <t:${expireTimestamp}:R> atau klik tombol sapu untuk upah +3 SC.`,
      ),
    );
  }

  containerComponents.push(separatorComp(true, 1));
  containerComponents.push(textDisplay(`-# ${cleanFooter}`));

  // Penjagaan terakhir sebelum payload berangkat. Discord menolak seluruh pesan
  // bila komponen melebihi 40 atau teks melebihi 4000 karakter, dan pesan
  // errornya tidak menunjuk komponen mana yang bersalah.
  const truncationNotice =
    t(activeLang, "container.truncation_notice") || TRUNCATION_NOTICE;
  const budget = enforceComponentBudget(containerComponents, {
    droppableIndices,
    notice: truncationNotice,
  });

  const log = getLogger();
  if (log) {
    const label = headerTitle || cleanAuthor || "tanpa judul";
    if (budget.dropped > 0) {
      log.warn(
        `[ContainerV2] ${budget.dropped} field dipotong pada container "${label}" agar tetap di dalam batas Discord.`,
      );
    }
    if (!budget.withinBudget) {
      log.error(
        `[ContainerV2] Container "${label}" masih melewati batas (${budget.componentCount} komponen, ${budget.textLength} karakter). Pemanggil ini perlu dipecah ke beberapa halaman.`,
      );
    }
  }

  return {
    embeds: [],
    files: attachedFiles,
    flags: MessageFlags.IsComponentsV2,
    components: [
      {
        type: 17,
        accent_color: accentColor,
        components: budget.components,
      },
    ],
  };
}

function resolveSmartBanner(type) {
  const bannerMap = {
    error:
      ui.banners.errorWebp || ui.banners.errorCompressed || ui.banners.error,
    loading:
      ui.banners.loadingWebp ||
      ui.banners.loadingCompressed ||
      ui.banners.loading,
    maintenance:
      ui.banners.maintenanceWebp ||
      ui.banners.maintenanceCompressed ||
      ui.banners.maintenance,
  };

  const rawPath = bannerMap[type];
  if (!rawPath) return null;

  const absolutePath = path.isAbsolute(rawPath)
    ? rawPath
    : path.resolve(process.cwd(), rawPath);

  if (fs.existsSync(absolutePath)) {
    const ext = path.extname(absolutePath) || ".webp";
    const attachmentName = `banner_${type}${ext}`;
    return {
      name: attachmentName,
      file: new AttachmentBuilder(absolutePath, { name: attachmentName }),
    };
  }
  return null;
}

function buildErrorContainerV2(opts) {
  const langContext =
    pick(opts, "lang") || pick(opts, "interaction") || pick(opts, "message");
  const activeLang = resolveLanguage(langContext);
  const footerCategory = pick(opts, "footerCategory") || "core";
  let rawError =
    typeof opts === "string"
      ? opts
      : pick(opts, "errorMessage") ||
        pick(opts, "description") ||
        t(activeLang, "common.error.reason_fallback");

  // Terjemahkan otomatis jika rawError berupa kunci kamus (misal err_sys_XX)
  if (typeof rawError === "string" && rawError.trim()) {
    const trimmed = rawError.trim();
    if (trimmed.startsWith("err_sys_") || /^[a-z0-9_.-]+$/i.test(trimmed)) {
      const translated = t(activeLang, trimmed);
      if (translated && translated !== trimmed) {
        rawError = translated;
      }
    }
  }

  let title = pick(opts, "title") || t(activeLang, "common.error.title");
  if (typeof title === "string" && title.trim()) {
    const trimmedTitle = title.trim();
    if (
      trimmedTitle.startsWith("err_sys_") ||
      /^[a-z0-9_.-]+$/i.test(trimmedTitle)
    ) {
      const translatedTitle = t(activeLang, trimmedTitle);
      if (translatedTitle && translatedTitle !== trimmedTitle) {
        title = translatedTitle;
      }
    }
  }
  const authorName =
    pick(opts, "authorName") ||
    t(activeLang, "container.authors.system_guard") ||
    "Naura System Guard";
  const footerText =
    pick(opts, "footerText") || ui.getFooter(footerCategory, activeLang);
  const errEmoji =
    nauraExpression.getEmoji("error") || ui.getEmoji("error") || "❌";
  const expression =
    pick(opts, "expression") !== undefined ? pick(opts, "expression") : "error";
  const errorMessage =
    typeof opts === "string" ? nauraText.error(rawError, activeLang) : rawError;

  const withBanner = pick(opts, "withBanner");
  let bannerAttachmentName = pick(opts, "bannerAttachmentName");
  const files = [...(pick(opts, "files") || [])];

  if (withBanner && !bannerAttachmentName) {
    const bannerInfo = resolveSmartBanner("error");
    if (bannerInfo) {
      bannerAttachmentName = bannerInfo.name;
      files.push(bannerInfo.file);
    }
  }

  return buildContainerV2({
    lang: activeLang,
    footerCategory,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("danger") ||
      ui.getColor("error") ||
      designTokens.STATUS.dnd.hex,
    authorName,
    title: `${errEmoji} ${title}`,
    description: errorMessage,
    expression,
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionEmoji:
      pick(opts, "expressionEmoji") !== undefined
        ? pick(opts, "expressionEmoji")
        : true,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    bannerAttachmentName,
    files,
    footerText,
  });
}

function buildLoadingContainerV2(opts) {
  const langContext =
    pick(opts, "lang") || pick(opts, "interaction") || pick(opts, "message");
  const activeLang = resolveLanguage(langContext);
  const footerCategory = pick(opts, "footerCategory") || "core";
  const rawLoading =
    typeof opts === "string"
      ? opts
      : pick(opts, "loadingMessage") ||
        pick(opts, "description") ||
        t(activeLang, "common.loading.body");
  const title = pick(opts, "title") || t(activeLang, "common.loading.title");
  const authorName =
    pick(opts, "authorName") ||
    t(activeLang, "container.authors.task_runner") ||
    "Naura Task Runner";
  const footerText =
    pick(opts, "footerText") || ui.getFooter(footerCategory, activeLang);
  const loadEmoji =
    nauraExpression.getEmoji("loading") || ui.getEmoji("loading") || "⏳";
  const expression =
    pick(opts, "expression") !== undefined
      ? pick(opts, "expression")
      : "loading";

  const withBanner = pick(opts, "withBanner");
  let bannerAttachmentName = pick(opts, "bannerAttachmentName");
  const files = [...(pick(opts, "files") || [])];

  if (withBanner && !bannerAttachmentName) {
    const bannerInfo = resolveSmartBanner("loading");
    if (bannerInfo) {
      bannerAttachmentName = bannerInfo.name;
      files.push(bannerInfo.file);
    }
  }

  return buildContainerV2({
    lang: activeLang,
    footerCategory,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("accent-blue") ||
      ui.getColor("primary") ||
      designTokens.STATUS.syncing.hex,
    authorName,
    title: `${loadEmoji} ${title}`,
    description:
      typeof opts === "string"
        ? nauraText.loading(rawLoading, activeLang)
        : rawLoading,
    expression,
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionEmoji:
      pick(opts, "expressionEmoji") !== undefined
        ? pick(opts, "expressionEmoji")
        : true,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    bannerAttachmentName,
    files,
    footerText,
  });
}

function buildMaintenanceContainerV2(opts) {
  const langContext =
    pick(opts, "lang") || pick(opts, "interaction") || pick(opts, "message");
  const activeLang = resolveLanguage(langContext);
  const footerCategory = pick(opts, "footerCategory") || "core";
  const rawMaintenance =
    typeof opts === "string"
      ? opts
      : pick(opts, "maintenanceMessage") ||
        pick(opts, "description") ||
        (activeLang ? t(activeLang, "common.maintenance.body") : null) ||
        "Sistem sedang dalam proses pemeliharaan atau peningkatan performa server. Mohon tunggu sebentar ya!";
  const title = pick(opts, "title") || "Pemeliharaan Sistem";
  const authorName = pick(opts, "authorName") || "Naura Maintenance Center";
  const footerText =
    pick(opts, "footerText") || ui.getFooter(footerCategory, activeLang);
  const warnEmoji =
    nauraExpression.getEmoji("warning") || ui.getEmoji("warning") || "???";
  const expression =
    pick(opts, "expression") !== undefined
      ? pick(opts, "expression")
      : "sleepy";

  const withBanner = pick(opts, "withBanner") !== false;
  let bannerAttachmentName = pick(opts, "bannerAttachmentName");
  const files = [...(pick(opts, "files") || [])];

  if (withBanner && !bannerAttachmentName) {
    const bannerInfo = resolveSmartBanner("maintenance");
    if (bannerInfo) {
      bannerAttachmentName = bannerInfo.name;
      files.push(bannerInfo.file);
    }
  }

  return buildContainerV2({
    lang: activeLang,
    footerCategory,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("warning") ||
      designTokens.STATUS.idle.hex,
    authorName,
    title: `${warnEmoji} ${title}`,
    description: rawMaintenance,
    expression,
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionEmoji:
      pick(opts, "expressionEmoji") !== undefined
        ? pick(opts, "expressionEmoji")
        : true,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    bannerAttachmentName,
    files,
    footerText,
  });
}

function buildSuccessContainerV2(opts) {
  const langContext =
    pick(opts, "lang") || pick(opts, "interaction") || pick(opts, "message");
  const activeLang = resolveLanguage(langContext);
  const footerCategory = pick(opts, "footerCategory") || "core";
  const rawSuccess =
    typeof opts === "string"
      ? opts
      : pick(opts, "successMessage") ||
        pick(opts, "description") ||
        t(activeLang, "common.success.body");
  const title = pick(opts, "title") || t(activeLang, "common.success.title");
  const authorName =
    pick(opts, "authorName") ||
    t(activeLang, "container.authors.companion") ||
    "Naura Assistant";
  const footerText =
    pick(opts, "footerText") || ui.getFooter(footerCategory, activeLang);
  const okEmoji =
    nauraExpression.getEmoji("success") || ui.getEmoji("success") || "?";
  const expression =
    pick(opts, "expression") !== undefined
      ? pick(opts, "expression")
      : "success";

  const bannerAttachmentName = pick(opts, "bannerAttachmentName");
  const files = [...(pick(opts, "files") || [])];

  return buildContainerV2({
    lang: activeLang,
    footerCategory,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("success") ||
      designTokens.STATUS.online.hex,
    authorName,
    title: `${okEmoji} ${title}`,
    description:
      typeof opts === "string"
        ? nauraText.success(rawSuccess, activeLang)
        : rawSuccess,
    expression,
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionEmoji:
      pick(opts, "expressionEmoji") !== undefined
        ? pick(opts, "expressionEmoji")
        : true,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    bannerAttachmentName,
    files,
    footerText,
  });
}

function buildPersonaContainerV2({
  type = "default",
  user = null,
  context = {},
  lang = "id",
  title = null,
  accentColorHex = null,
  fields = [],
  buttonsRow = null,
  footerText = null,
  expression = null,
}) {
  const message = uxHelper.getPersonalityResponse(type, {
    user,
    context,
    lang,
  });
  const defaultExpressionMap = {
    cooldown: "blush",
    error: "confused",
    levelUp: "cheer",
    ikeaAppreciation: "wink",
    peakEndClosure: "happy",
    starterWelcome: "wave",
  };

  const chosenExpression = expression || defaultExpressionMap[type] || "smile";

  const eNaura = ui.getEmoji("about") || "??";
  const eWarn = ui.getEmoji("warning") || "??";
  const eParty = ui.getEmoji("celebrate") || "??";
  const eSparkle = ui.getEmoji("sparkles") || "?";
  const eGift = ui.getEmoji("gift") || "??";

  const defaultTitleMap = {
    cooldown: `${eNaura} Istirahat Dulu Sebentar`,
    error: `${eWarn} Ups, Terjadi Kendala`,
    levelUp: `${eParty} Level Up Milestone!`,
    ikeaAppreciation: `${eSparkle} Kustomisasi Disimpan`,
    peakEndClosure: `${eNaura} Naura Siap Membantu`,
    starterWelcome: `${eGift} Sambutan Spesial Naura`,
  };

  const finalTitle =
    title || defaultTitleMap[type] || `${eNaura} Naura Hoshino`;

  return buildContainerV2({
    accentColorHex:
      accentColorHex ||
      ui.getColor("primary") ||
      designTokens.BRAND.primary.hex,
    title: finalTitle,
    description: message,
    expression: chosenExpression,
    fields,
    buttonsRow,
    footerText: footerText || ui.getFooter("core"),
  });
}

function sanitizeComponentCustomIds(components) {
  if (!Array.isArray(components)) return components;
  const seenIds = new Set();

  function processComp(item) {
    if (!item || typeof item !== "object") return item;
    const raw = typeof item.toJSON === "function" ? item.toJSON() : item;

    // Cegah duplikasi custom_id pada komponen itu sendiri (tombol, select menu,
    // dan komponen induk yang langsung carries custom_id) sebelum memproses anak.
    if (raw && raw.custom_id) {
      if (seenIds.has(raw.custom_id)) {
        const log = getLogger();
        if (log) {
          log.warn(
            `[ContainerV2] Komponen dengan custom_id duplikat "${raw.custom_id}" disaring agar terhindar dari DiscordAPIError[50035].`,
          );
        }
        return null;
      }
      seenIds.add(raw.custom_id);
    }

    if (Array.isArray(raw.components)) {
      const filteredChildren = [];
      for (const child of raw.components) {
        if (!child) continue;
        const processed = processComp(child);
        if (processed) filteredChildren.push(processed);
      }
      return { ...raw, components: filteredChildren };
    }
    return raw;
  }

  const sanitized = [];
  for (const rootItem of components) {
    const processed = processComp(rootItem);
    if (!processed) continue;
    if (
      processed.type === 1 &&
      Array.isArray(processed.components) &&
      processed.components.length === 0
    ) {
      continue;
    }
    sanitized.push(processed);
  }
  return sanitized;
}

function buildDashboardLinkButton(
  pagePath = "",
  label = "?? Buka di Dashboard",
) {
  const { ButtonBuilder, ButtonStyle } = require("discord.js");
  const env = require("../config/env");
  const baseUrl =
    env.DASHBOARD_ORIGIN || `http://localhost:${env.DASHBOARD_PORT || 3000}`;
  const cleanPath = pagePath
    ? pagePath.startsWith("/")
      ? pagePath
      : `/${pagePath}`
    : "";
  const url = `${baseUrl.replace(/\/$/, "")}${cleanPath}`;
  return new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel(label)
    .setURL(url);
}

/**
 * Menonaktifkan seluruh tombol dan select menu secara rekursif tanpa mengubah struktur payload.
 * Mematuhi aturan Gotcha #16 (mempertahankan tampilan kartu aktif saat timeout).
 * @param {Array} components
 * @returns {Array}
 */
function disableComponents(components) {
  if (!Array.isArray(components)) return [];
  return components.map((comp) => {
    const raw =
      typeof comp?.toJSON === "function"
        ? comp.toJSON()
        : JSON.parse(JSON.stringify(comp));
    if (raw.type === 17 && Array.isArray(raw.components)) {
      return {
        ...raw,
        components: disableComponents(raw.components),
      };
    }
    if (raw.type === 1 && Array.isArray(raw.components)) {
      return {
        ...raw,
        components: raw.components.map((c) => ({
          ...c,
          disabled: true,
        })),
      };
    }
    if (raw.type >= 2 && raw.type <= 8) {
      return {
        ...raw,
        disabled: true,
      };
    }
    return raw;
  });
}

/**
 * Membungkus payload Components V2 dan menonaktifkan seluruh kontrol interaktifnya.
 * @param {object} payload
 * @returns {object}
 */
function disableContainerV2(payload) {
  if (!payload || !Array.isArray(payload.components)) return payload;
  return {
    ...payload,
    components: disableComponents(payload.components),
  };
}

/**
 * Menanggapi interaksi secara defensif untuk mencegah DiscordjsError[40060]
 * (Interaction has already been acknowledged) dan timeout 10062
 * (Interaction Not Acknowledged).
 * Memilih metode tanggapan otomatis berdasarkan status interaksi:
 * - replied/deferred ? editReply (sunting pesan yang sudah ada)
 * - komponen pesan belum diakui ? update (perbarui pesan pemicu)
 * - belum ada tanggapan ? reply (kirim balasan baru)
 * followUp digunakan sebagai fallback bila editReply/update tidak tersedia atau gagal.
 * @param {import("discord.js").BaseInteraction} interaction
 * @param {object} payload
 * @returns {Promise<*>}
 */
async function safeReplyOrEdit(interaction, payload) {
  if (!interaction || typeof interaction !== "object") {
    throw new Error("[ContainerV2] safeReplyOrEdit: interaksi tidak valid.");
  }
  const log = getLogger();

  const isMessageComponent =
    (typeof interaction.isButton === "function" && interaction.isButton()) ||
    (typeof interaction.isAnySelectMenu === "function" &&
      interaction.isAnySelectMenu()) ||
    (typeof interaction.isMessageComponent === "function" &&
      interaction.isMessageComponent());

  const tryMethod = async (name) => {
    if (typeof interaction[name] !== "function") return undefined;
    try {
      return await interaction[name](payload);
    } catch (error) {
      if (log) {
        log.warn(
          `[ContainerV2] safeReplyOrEdit: ${name} gagal (${String(
            error && error.message ? error.message : error,
          )}). Mencoba alternatif.`,
        );
      }
      return undefined;
    }
  };

  // Sudah pernah dikirim balasan: sunting pesan tersebut (hindari 40060)
  if (Boolean(interaction.replied)) {
    return (await tryMethod("editReply")) ?? (await tryMethod("followUp"));
  }
  // Ditunda tetapi belum terkirim: sunting reply yang ditunda (hindari 40060)
  if (Boolean(interaction.deferred)) {
    return (await tryMethod("editReply")) ?? (await tryMethod("followUp"));
  }
  // Komponen pesan belum diakui: perbarui pesan pemicu (hindari 10062)
  if (isMessageComponent) {
    return (
      (await tryMethod("update")) ??
      (await tryMethod("reply")) ??
      (await tryMethod("followUp"))
    );
  }
  // Belum ada tanggapan: kirim balasan baru (mengakui interaksi, hindari 10062)
  return (
    (await tryMethod("reply")) ??
    (await tryMethod("followUp")) ??
    (await tryMethod("update"))
  );
}

/**
 * Container Greeting - Sambutan hangat dengan ekspresi Happy
 * @param {object} opts
 * @returns {object}
 */
function buildGreetingContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const userName = pick(opts, "userName") || pick(opts, "user")?.username || "";
  const greetingText =
    pick(opts, "message") ||
    t(activeLang, "container.greeting.body") ||
    `Halo ${userName ? `, ${userName}` : ""}! Naura senang bertemu kamu!`;
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("greeting") || "✨"} Selamat Datang!`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("primary") ||
      designTokens.BRAND.primary.hex,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: greetingText,
    expression: pick(opts, "expression") || "greeting",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Farewell - Perpisahan manis dengan ekspresi Blow kiss
 * @param {object} opts
 * @returns {object}
 */
function buildFarewellContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const farewellText =
    pick(opts, "message") ||
    t(activeLang, "container.farewell.body") ||
    "Sampai jumpa lagi! Naura akan selalu menunggu kamu kembali.";
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("farewell") || "💋"} Sampai Jumpa!`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("accent-pink") ||
      designTokens.BRAND.secondary?.hex ||
      0xffb6c1,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: farewellText,
    expression: pick(opts, "expression") || "farewell",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Curious - Rasa ingin tahu dengan ekspresi Thinking
 * @param {object} opts
 * @returns {object}
 */
function buildCuriousContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const curiousText =
    pick(opts, "message") ||
    t(activeLang, "container.curious.body") ||
    "Hmm, menarik sekali! Ceritakan lebih banyak kepada Naura?";
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("curious") || "🤔"} Penasaran...`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("accent-blue") ||
      designTokens.STATUS.syncing.hex,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: curiousText,
    expression: pick(opts, "expression") || "curious",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : false,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Excited - Antusiasme tinggi dengan ekspresi Cheers
 * @param {object} opts
 * @returns {object}
 */
function buildExcitedContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const excitedText =
    pick(opts, "message") ||
    t(activeLang, "container.excited.body") ||
    "Wah, luar biasa! Naura sangat bersemangat melihat ini!";
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("excited") || "🎉"} Luar Biasa!`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("success") ||
      designTokens.STATUS.online.hex,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: excitedText,
    expression: pick(opts, "expression") || "excited",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionAs: pick(opts, "expressionAs") || "gallery",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Proud - Kebanggaan dengan ekspresi Impressed
 * @param {object} opts
 * @returns {object}
 */
function buildProudContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const userName = pick(opts, "userName") || pick(opts, "user")?.username || "";
  const proudText =
    pick(opts, "message") ||
    t(activeLang, "container.proud.body") ||
    `Naura bangga padamu${userName ? `, ${userName}` : ""}! Kerja kerasmu membuahkan hasil!`;
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("proud") || "⭐"} Naura Bangga!`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("warning") ||
      designTokens.STATUS.idle.hex,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: proudText,
    expression: pick(opts, "expression") || "proud",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Sympathy - Empati dan dukungan dengan ekspresi Shy
 * @param {object} opts
 * @returns {object}
 */
function buildSympathyContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const sympathyText =
    pick(opts, "message") ||
    t(activeLang, "container.sympathy.body") ||
    "Naura mengerti perasaanmu. Jangan khawatir, semuanya akan baik-baik saja.";
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("sympathy") || "💝"} Naura Mengerti...`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") || ui.getColor("accent-pink") || 0xffb6c1,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: sympathyText,
    expression: pick(opts, "expression") || "sympathy",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : false,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Playful - Suasana ceria dan bercanda dengan ekspresi Chirping
 * @param {object} opts
 * @returns {object}
 */
function buildPlayfulContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const playfulText =
    pick(opts, "message") ||
    t(activeLang, "container.playful.body") ||
    "Hehe, seru banget! Ayo kita bersenang-senang bersama!";
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("playful") || "🎵"} Waktu Bermain!`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") ||
      ui.getColor("accent-cyan") ||
      designTokens.BRAND.accent?.hex ||
      0x87ceeb,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: playfulText,
    expression: pick(opts, "expression") || "playful",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : false,
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

/**
 * Container Grateful - Rasa terima kasih dengan ekspresi Blow kiss
 * @param {object} opts
 * @returns {object}
 */
function buildGratefulContainerV2(opts = {}) {
  const langContext = pick(opts, "lang") || pick(opts, "interaction");
  const activeLang = resolveLanguage(langContext);
  const gratefulText =
    pick(opts, "message") ||
    t(activeLang, "container.grateful.body") ||
    "Terima kasih banyak! Naura sangat menghargai dukunganmu!";
  const title =
    pick(opts, "title") ||
    `${nauraExpression.getEmoji("grateful") || "💖"} Terima Kasih!`;

  return buildContainerV2({
    lang: activeLang,
    accentColorHex:
      pick(opts, "accentColorHex") || ui.getColor("accent-gold") || 0xffd700,
    authorName: pick(opts, "authorName") || "Naura Hoshino",
    title,
    description: gratefulText,
    expression: pick(opts, "expression") || "grateful",
    expressionImage:
      pick(opts, "expressionImage") !== undefined
        ? pick(opts, "expressionImage")
        : "auto",
    expressionAs: pick(opts, "expressionAs") || "icon",
    fields: pick(opts, "fields") || [],
    buttonsRow: pick(opts, "buttonsRow"),
    footerText: pick(opts, "footerText") || ui.getFooter("core", activeLang),
    files: pick(opts, "files") || [],
  });
}

module.exports = {
  buildContainerV2,
  resolveContainerAccentColor,
  buildErrorContainerV2,
  buildLoadingContainerV2,
  buildMaintenanceContainerV2,
  buildSuccessContainerV2,
  buildPersonaContainerV2,
  buildGreetingContainerV2,
  buildFarewellContainerV2,
  buildCuriousContainerV2,
  buildExcitedContainerV2,
  buildProudContainerV2,
  buildSympathyContainerV2,
  buildPlayfulContainerV2,
  buildGratefulContainerV2,
  buildDashboardLinkButton,
  sanitizeComponentCustomIds,
  disableComponents,
  disableContainerV2,
  safeReplyOrEdit,
  textDisplay,
  separatorComp,
  ux: uxHelper,
};
