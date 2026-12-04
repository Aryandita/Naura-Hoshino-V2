const { REST, Routes, Collection } = require("discord.js");
const { logger } = require("./logger");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const glob = require("fast-glob");
const env = require("../config/env");
const countCommandCharacters = require("../utils/commandCharacterCount");

// Penanda deploy disimpan di .cache/ yang sudah masuk .gitignore.
//
// Sengaja berkas, bukan Redis. Pada urutan boot saat ini, load() dijalankan
// sebelum redisManager.connect(), jadi Redis dijamin belum siap di titik ini.
const CACHE_DIR = path.join(__dirname, "..", "..", ".cache");
const DEPLOY_CACHE_FILE_NAME = "commands-deploy.json";
const STAGING_STATE_VERSION = 1;
const STAGING_STATE_STAGES = new Set([
  "preparing",
  "staging_put_uncertain",
  "active",
  "restoring_global_done",
  "restore_uncertain",
]);
const SNOWFLAKE_REGEX = /^\d{17,20}$/;

function assertValidDiscordId(value, label) {
  const str =
    typeof value === "string" ? value.trim() : String(value ?? "").trim();
  if (!SNOWFLAKE_REGEX.test(str)) {
    throw new Error(
      `[DEPLOY] ${label} tidak valid untuk snapshot command (${str || "kosong"}).`,
    );
  }
  return str;
}

function getStagingBackupFile(clientId, guildId, cacheDir = CACHE_DIR) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  return path.join(
    cacheDir,
    `staging-guild-commands-backup-${validClientId}-${validGuildId}.json`,
  );
}

function getLegacyStagingBackupFile(guildId, cacheDir = CACHE_DIR) {
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  return path.join(
    cacheDir,
    `staging-guild-commands-backup-${validGuildId}.json`,
  );
}

function getStagingStateFile(clientId, guildId, cacheDir = CACHE_DIR) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  return path.join(
    cacheDir,
    `staging-guild-state-${validClientId}-${validGuildId}.json`,
  );
}

function getDeployCachePath(cacheDir = CACHE_DIR) {
  return path.join(cacheDir, DEPLOY_CACHE_FILE_NAME);
}

function atomicWriteJsonFile(targetPath, payload, validateWrittenFn = null) {
  const dir = path.dirname(targetPath);
  const tempFile = `${targetPath}.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tempFile, JSON.stringify(payload, null, 2), "utf8");
    if (typeof validateWrittenFn === "function") {
      validateWrittenFn(JSON.parse(fs.readFileSync(tempFile, "utf8")));
    }
    fs.renameSync(tempFile, targetPath);
    const persisted = JSON.parse(fs.readFileSync(targetPath, "utf8"));
    if (typeof validateWrittenFn === "function") {
      validateWrittenFn(persisted);
    }
    return persisted;
  } catch (err) {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch (_) {
      // Abaikan cleanup temp file yang gagal
    }
    throw err;
  }
}

function inspectDeployCache(cacheDir = CACHE_DIR) {
  const cachePath = getDeployCachePath(cacheDir);
  let raw;
  try {
    raw = fs.readFileSync(cachePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { status: "missing", data: null, error: null };
    }
    return { status: "io_error", data: null, error };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { status: "corrupt", data: null, error };
  }

  if (!isPlainObject(parsed)) {
    return {
      status: "corrupt",
      data: null,
      error: new Error("[DEPLOY] Deploy cache bukan objek JSON valid."),
    };
  }

  return { status: "ok", data: parsed, error: null };
}

function writeDeployCacheStrict(data, cacheDir = CACHE_DIR) {
  const cachePath = getDeployCachePath(cacheDir);
  try {
    return atomicWriteJsonFile(cachePath, data, (parsed) => {
      if (!isPlainObject(parsed)) {
        throw new Error("Deploy cache bukan objek JSON.");
      }
    });
  } catch (error) {
    throw new Error(
      `[DEPLOY] Gagal menulis atau memverifikasi penanda deploy cache: ${error.message}`,
    );
  }
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function validateLocalizationsMap(value, fieldLabel) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isPlainObject(value)) {
    throw new Error(`[DEPLOY] ${fieldLabel} harus berupa objek atau null.`);
  }
  const out = {};
  for (const [locale, localizedText] of Object.entries(value)) {
    if (!locale || typeof localizedText !== "string") {
      throw new Error(
        `[DEPLOY] Entri lokalisasi ${fieldLabel}["${locale}"] harus berupa string.`,
      );
    }
    out[locale] = localizedText;
  }
  return out;
}

function validateIntegerArray(value, fieldLabel) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => !Number.isInteger(item))) {
    throw new Error(`[DEPLOY] ${fieldLabel} harus berupa array integer.`);
  }
  return [...value];
}

function sanitizeCommandChoiceForBackup(choice, pathLabel) {
  if (!isPlainObject(choice)) {
    throw new Error(`[DEPLOY] Choice pada ${pathLabel} bukan objek valid.`);
  }
  if (typeof choice.name !== "string" || !choice.name.trim()) {
    throw new Error(
      `[DEPLOY] Choice pada ${pathLabel} tidak memiliki name valid.`,
    );
  }
  if (
    typeof choice.value !== "string" &&
    (typeof choice.value !== "number" || !Number.isFinite(choice.value))
  ) {
    throw new Error(
      `[DEPLOY] Choice "${choice.name}" pada ${pathLabel} memiliki value tidak valid.`,
    );
  }
  const sanitized = {
    name: choice.name,
  };
  const nameLocs = validateLocalizationsMap(
    choice.name_localizations,
    `${pathLabel}.choices["${choice.name}"].name_localizations`,
  );
  if (nameLocs !== undefined) sanitized.name_localizations = nameLocs;
  sanitized.value = choice.value;
  return sanitized;
}

function sanitizeCommandOptionForBackup(opt, pathLabel) {
  if (!isPlainObject(opt)) {
    throw new Error(`[DEPLOY] Option pada ${pathLabel} bukan objek valid.`);
  }
  if (!Number.isInteger(opt.type) || opt.type < 1) {
    throw new Error(
      `[DEPLOY] Option pada ${pathLabel} memiliki type tidak valid.`,
    );
  }
  if (typeof opt.name !== "string" || !opt.name.trim()) {
    throw new Error(
      `[DEPLOY] Option pada ${pathLabel} tidak memiliki name valid.`,
    );
  }
  if (typeof opt.description !== "string" || !opt.description.trim()) {
    throw new Error(
      `[DEPLOY] Option "${opt.name}" pada ${pathLabel} tidak memiliki description valid.`,
    );
  }

  const sanitized = {
    type: opt.type,
    name: opt.name,
  };
  const nameLocs = validateLocalizationsMap(
    opt.name_localizations,
    `${pathLabel}.${opt.name}.name_localizations`,
  );
  if (nameLocs !== undefined) sanitized.name_localizations = nameLocs;

  sanitized.description = opt.description;
  const descLocs = validateLocalizationsMap(
    opt.description_localizations,
    `${pathLabel}.${opt.name}.description_localizations`,
  );
  if (descLocs !== undefined) sanitized.description_localizations = descLocs;

  if (opt.required !== undefined) {
    if (typeof opt.required !== "boolean") {
      throw new Error(
        `[DEPLOY] required pada option "${opt.name}" harus boolean.`,
      );
    }
    sanitized.required = opt.required;
  }
  if (opt.choices !== undefined) {
    if (!Array.isArray(opt.choices)) {
      throw new Error(
        `[DEPLOY] choices pada option "${opt.name}" harus array.`,
      );
    }
    sanitized.choices = opt.choices.map((c) =>
      sanitizeCommandChoiceForBackup(c, `${pathLabel}.${opt.name}`),
    );
  }
  if (opt.options !== undefined) {
    if (!Array.isArray(opt.options)) {
      throw new Error(
        `[DEPLOY] sub-options pada option "${opt.name}" harus array.`,
      );
    }
    sanitized.options = opt.options.map((subOpt, subIdx) =>
      sanitizeCommandOptionForBackup(
        subOpt,
        `${pathLabel}.${opt.name}[${subIdx}]`,
      ),
    );
  }
  const channelTypes = validateIntegerArray(
    opt.channel_types,
    `${pathLabel}.${opt.name}.channel_types`,
  );
  if (channelTypes !== undefined) sanitized.channel_types = channelTypes;

  for (const boundField of ["min_value", "max_value"]) {
    if (opt[boundField] !== undefined) {
      if (
        typeof opt[boundField] !== "number" ||
        !Number.isFinite(opt[boundField])
      ) {
        throw new Error(
          `[DEPLOY] ${boundField} pada option "${opt.name}" harus angka valid.`,
        );
      }
      sanitized[boundField] = opt[boundField];
    }
  }
  for (const lenField of ["min_length", "max_length"]) {
    if (opt[lenField] !== undefined) {
      if (!Number.isInteger(opt[lenField]) || opt[lenField] < 0) {
        throw new Error(
          `[DEPLOY] ${lenField} pada option "${opt.name}" harus integer >= 0.`,
        );
      }
      sanitized[lenField] = opt[lenField];
    }
  }
  if (opt.autocomplete !== undefined) {
    if (typeof opt.autocomplete !== "boolean") {
      throw new Error(
        `[DEPLOY] autocomplete pada option "${opt.name}" harus boolean.`,
      );
    }
    sanitized.autocomplete = opt.autocomplete;
  }
  return sanitized;
}

function sanitizeCommandForBackup(cmd, index = 0) {
  if (!isPlainObject(cmd)) {
    throw new Error(`[DEPLOY] Entri command #${index} bukan objek valid.`);
  }
  if (typeof cmd.name !== "string" || !cmd.name.trim()) {
    throw new Error(
      `[DEPLOY] Entri command #${index} tidak memiliki name valid.`,
    );
  }
  if (
    cmd.type !== undefined &&
    (!Number.isInteger(cmd.type) || cmd.type < 1 || cmd.type > 4)
  ) {
    throw new Error(
      `[DEPLOY] Command "${cmd.name}" memiliki type tidak valid.`,
    );
  }
  const effectiveType = cmd.type === undefined ? 1 : cmd.type;
  if (effectiveType === 1 || effectiveType === 4) {
    if (typeof cmd.description !== "string" || !cmd.description.trim()) {
      throw new Error(
        `[DEPLOY] Command "${cmd.name}" tidak memiliki description valid.`,
      );
    }
  } else if (
    cmd.description !== undefined &&
    typeof cmd.description !== "string"
  ) {
    throw new Error(
      `[DEPLOY] Command "${cmd.name}" memiliki description non-string.`,
    );
  }

  const sanitized = {
    name: cmd.name,
  };
  const nameLocs = validateLocalizationsMap(
    cmd.name_localizations,
    `commands["${cmd.name}"].name_localizations`,
  );
  if (nameLocs !== undefined) sanitized.name_localizations = nameLocs;

  if (cmd.description !== undefined) {
    sanitized.description = cmd.description;
  }
  const descLocs = validateLocalizationsMap(
    cmd.description_localizations,
    `commands["${cmd.name}"].description_localizations`,
  );
  if (descLocs !== undefined) sanitized.description_localizations = descLocs;

  if (cmd.type !== undefined) sanitized.type = cmd.type;

  if (cmd.options !== undefined) {
    if (!Array.isArray(cmd.options)) {
      throw new Error(
        `[DEPLOY] options pada command "${cmd.name}" wajib berupa array.`,
      );
    }
    sanitized.options = cmd.options.map((opt, optIdx) =>
      sanitizeCommandOptionForBackup(
        opt,
        `commands["${cmd.name}"].options[${optIdx}]`,
      ),
    );
  }

  if (cmd.default_member_permissions !== undefined) {
    if (
      cmd.default_member_permissions !== null &&
      typeof cmd.default_member_permissions !== "string"
    ) {
      throw new Error(
        `[DEPLOY] default_member_permissions pada command "${cmd.name}" harus string atau null.`,
      );
    }
    sanitized.default_member_permissions = cmd.default_member_permissions;
  }

  for (const boolField of ["default_permission", "nsfw"]) {
    if (cmd[boolField] !== undefined) {
      if (typeof cmd[boolField] !== "boolean") {
        throw new Error(
          `[DEPLOY] ${boolField} pada command "${cmd.name}" harus boolean.`,
        );
      }
      sanitized[boolField] = cmd[boolField];
    }
  }

  if (cmd.dm_permission !== undefined) {
    if (cmd.dm_permission !== null && typeof cmd.dm_permission !== "boolean") {
      throw new Error(
        `[DEPLOY] dm_permission pada command "${cmd.name}" harus boolean atau null.`,
      );
    }
    sanitized.dm_permission = cmd.dm_permission;
  }

  const integrationTypes = validateIntegerArray(
    cmd.integration_types,
    `commands["${cmd.name}"].integration_types`,
  );
  if (integrationTypes !== undefined)
    sanitized.integration_types = integrationTypes;

  const contexts = validateIntegerArray(
    cmd.contexts,
    `commands["${cmd.name}"].contexts`,
  );
  if (contexts !== undefined) sanitized.contexts = contexts;

  if (cmd.handler !== undefined) {
    if (!Number.isInteger(cmd.handler)) {
      throw new Error(
        `[DEPLOY] handler pada command "${cmd.name}" harus integer.`,
      );
    }
    sanitized.handler = cmd.handler;
  }

  return sanitized;
}

function computeStagingBackupChecksum({
  version = 2,
  savedAt,
  clientId,
  guildId,
  count,
  commands,
}) {
  return signatureOf({
    version,
    savedAt,
    clientId,
    guildId,
    count,
    commands,
  });
}

function validateBackupBaseFields(
  payload,
  { expectedClientId, expectedGuildId } = {},
) {
  const validExpectedClientId = assertValidDiscordId(
    expectedClientId,
    "expectedClientId",
  );
  const validExpectedGuildId = assertValidDiscordId(
    expectedGuildId,
    "expectedGuildId",
  );

  if (!isPlainObject(payload)) {
    throw new Error("[DEPLOY] Payload snapshot backup bukan objek JSON valid.");
  }

  const payloadClientId = assertValidDiscordId(
    payload.clientId,
    "payload.clientId",
  );
  if (payloadClientId !== validExpectedClientId) {
    throw new Error(
      `[DEPLOY] Identitas aplikasi snapshot backup (${payloadClientId}) tidak cocok dengan CLIENT_ID aktif (${validExpectedClientId}).`,
    );
  }

  const payloadGuildId = assertValidDiscordId(
    payload.guildId,
    "payload.guildId",
  );
  if (payloadGuildId !== validExpectedGuildId) {
    throw new Error(
      `[DEPLOY] Identitas guild snapshot backup (${payloadGuildId}) tidak cocok dengan GUILD_ID aktif (${validExpectedGuildId}).`,
    );
  }

  if (
    typeof payload.savedAt !== "string" ||
    !payload.savedAt.trim() ||
    Number.isNaN(Date.parse(payload.savedAt))
  ) {
    throw new Error("[DEPLOY] Field savedAt pada snapshot backup tidak valid.");
  }

  if (!Array.isArray(payload.commands)) {
    throw new Error(
      "[DEPLOY] Field commands pada snapshot backup wajib berupa array.",
    );
  }

  const commands = payload.commands.map((cmd, idx) =>
    sanitizeCommandForBackup(cmd, idx),
  );

  return {
    validExpectedClientId,
    validExpectedGuildId,
    savedAt: payload.savedAt,
    commands,
  };
}

function validateStagingCommandBackupPayload(
  payload,
  { expectedClientId, expectedGuildId } = {},
) {
  if (!isPlainObject(payload)) {
    throw new Error("[DEPLOY] Payload snapshot backup bukan objek JSON valid.");
  }
  if (payload.version !== 2) {
    throw new Error(
      `[DEPLOY] Snapshot backup wajib berversi 2 (menemukan ${payload.version === undefined ? "tanpa versi" : payload.version}).`,
    );
  }

  const { validExpectedClientId, validExpectedGuildId, savedAt, commands } =
    validateBackupBaseFields(payload, { expectedClientId, expectedGuildId });

  if (
    !Number.isInteger(payload.count) ||
    payload.count < 0 ||
    payload.count !== commands.length
  ) {
    throw new Error(
      `[DEPLOY] Snapshot backup v2 wajib memiliki count valid yang cocok dengan jumlah commands (${payload.count} vs ${commands.length}).`,
    );
  }

  const checksum = computeStagingBackupChecksum({
    version: 2,
    savedAt,
    clientId: validExpectedClientId,
    guildId: validExpectedGuildId,
    count: commands.length,
    commands,
  });

  if (
    typeof payload.checksum !== "string" ||
    !/^[a-f0-9]{64}$/i.test(payload.checksum) ||
    payload.checksum !== checksum
  ) {
    throw new Error(
      "[DEPLOY] Snapshot backup v2 wajib memiliki checksum SHA-256 yang valid dan cocok (hilang, rusak, atau metadata berubah).",
    );
  }

  return {
    version: 2,
    isLegacy: false,
    savedAt,
    clientId: validExpectedClientId,
    guildId: validExpectedGuildId,
    count: commands.length,
    checksum,
    commands,
  };
}

function validateLegacyStagingCommandBackupPayload(
  payload,
  { expectedClientId, expectedGuildId } = {},
) {
  if (!isPlainObject(payload)) {
    throw new Error(
      "[DEPLOY] Payload snapshot backup legacy bukan objek JSON valid.",
    );
  }
  if (payload.version !== undefined && payload.version !== 1) {
    throw new Error(
      `[DEPLOY] Versi snapshot backup legacy hanya menerima v1 atau tanpa versi (menemukan ${payload.version}).`,
    );
  }

  const { validExpectedClientId, validExpectedGuildId, savedAt, commands } =
    validateBackupBaseFields(payload, { expectedClientId, expectedGuildId });

  if (
    payload.count !== undefined &&
    (!Number.isInteger(payload.count) ||
      payload.count < 0 ||
      payload.count !== commands.length)
  ) {
    throw new Error(
      `[DEPLOY] Jumlah count snapshot legacy (${payload.count}) tidak cocok dengan panjang commands (${commands.length}).`,
    );
  }

  if (payload.checksum !== undefined) {
    const legacyChecksum = computeStagingBackupChecksum({
      version: payload.version ?? 1,
      savedAt,
      clientId: validExpectedClientId,
      guildId: validExpectedGuildId,
      count: commands.length,
      commands,
    });
    if (
      typeof payload.checksum !== "string" ||
      payload.checksum !== legacyChecksum
    ) {
      throw new Error(
        "[DEPLOY] Checksum pada snapshot backup legacy tidak cocok.",
      );
    }
  }

  return {
    version: payload.version ?? 1,
    isLegacy: true,
    savedAt,
    clientId: validExpectedClientId,
    guildId: validExpectedGuildId,
    count: commands.length,
    checksum: null,
    commands,
  };
}

function readAndValidateBackupFile(
  filePath,
  expectedClientId,
  expectedGuildId,
  { legacy = false } = {},
) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (readErr) {
    throw new Error(
      `[DEPLOY] Gagal membaca berkas backup guild commands (${path.basename(filePath)}): ${readErr.message}`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (parseErr) {
    throw new Error(
      `[DEPLOY] JSON backup guild commands rusak (${path.basename(filePath)}): ${parseErr.message}`,
    );
  }

  return legacy
    ? validateLegacyStagingCommandBackupPayload(parsed, {
        expectedClientId,
        expectedGuildId,
      })
    : validateStagingCommandBackupPayload(parsed, {
        expectedClientId,
        expectedGuildId,
      });
}

function inspectExistingBackupFile(
  validClientId,
  validGuildId,
  { cacheDir = CACHE_DIR, allowLegacy = false } = {},
) {
  const backupFile = getStagingBackupFile(
    validClientId,
    validGuildId,
    cacheDir,
  );
  if (fs.existsSync(backupFile)) {
    const validated = readAndValidateBackupFile(
      backupFile,
      validClientId,
      validGuildId,
      { legacy: false },
    );
    return {
      found: true,
      targetFile: backupFile,
      isLegacy: false,
      validated,
    };
  }

  const legacyFile = getLegacyStagingBackupFile(validGuildId, cacheDir);
  if (fs.existsSync(legacyFile)) {
    if (!allowLegacy) {
      throw new Error(
        `[DEPLOY] Ditemukan berkas snapshot legacy (${path.basename(legacyFile)}) tanpa opsi allowLegacy=true; ditolak demi menjaga standar validasi v2.`,
      );
    }
    const validated = readAndValidateBackupFile(
      legacyFile,
      validClientId,
      validGuildId,
      { legacy: true },
    );
    return {
      found: true,
      targetFile: legacyFile,
      isLegacy: true,
      validated,
    };
  }

  return {
    found: false,
    targetFile: null,
    isLegacy: false,
    validated: null,
  };
}

function computeStagingStateChecksum({
  version = STAGING_STATE_VERSION,
  clientId,
  guildId,
  stage,
  backupFile = null,
  backupIsLegacy = false,
  startedAt,
  updatedAt,
  lastError = null,
}) {
  return signatureOf({
    version,
    clientId,
    guildId,
    stage,
    backupFile,
    backupIsLegacy: Boolean(backupIsLegacy),
    startedAt,
    updatedAt,
    lastError: lastError ? String(lastError) : null,
  });
}

function validateStagingStatePayload(
  payload,
  { expectedClientId, expectedGuildId } = {},
) {
  const validExpectedClientId = assertValidDiscordId(
    expectedClientId,
    "expectedClientId",
  );
  const validExpectedGuildId = assertValidDiscordId(
    expectedGuildId,
    "expectedGuildId",
  );

  if (!isPlainObject(payload)) {
    throw new Error(
      "[DEPLOY] Payload penanda status staging bukan objek JSON valid.",
    );
  }
  if (payload.version !== STAGING_STATE_VERSION) {
    throw new Error(
      `[DEPLOY] Versi penanda status staging wajib ${STAGING_STATE_VERSION} (menemukan ${payload.version}).`,
    );
  }

  const payloadClientId = assertValidDiscordId(
    payload.clientId,
    "payload.clientId",
  );
  if (payloadClientId !== validExpectedClientId) {
    throw new Error(
      `[DEPLOY] Identitas aplikasi penanda status staging (${payloadClientId}) tidak cocok dengan CLIENT_ID aktif (${validExpectedClientId}).`,
    );
  }

  const payloadGuildId = assertValidDiscordId(
    payload.guildId,
    "payload.guildId",
  );
  if (payloadGuildId !== validExpectedGuildId) {
    throw new Error(
      `[DEPLOY] Identitas guild penanda status staging (${payloadGuildId}) tidak cocok dengan GUILD_ID aktif (${validExpectedGuildId}).`,
    );
  }

  if (
    typeof payload.stage !== "string" ||
    !STAGING_STATE_STAGES.has(payload.stage)
  ) {
    throw new Error(
      `[DEPLOY] Tahap status staging tidak valid (${payload.stage}).`,
    );
  }

  for (const tsField of ["startedAt", "updatedAt"]) {
    if (
      typeof payload[tsField] !== "string" ||
      !payload[tsField].trim() ||
      Number.isNaN(Date.parse(payload[tsField]))
    ) {
      throw new Error(
        `[DEPLOY] Field ${tsField} pada penanda status staging tidak valid.`,
      );
    }
  }

  if (
    payload.backupFile !== null &&
    payload.backupFile !== undefined &&
    typeof payload.backupFile !== "string"
  ) {
    throw new Error(
      "[DEPLOY] Field backupFile pada penanda status staging harus string atau null.",
    );
  }

  const expectedChecksum = computeStagingStateChecksum({
    version: STAGING_STATE_VERSION,
    clientId: validExpectedClientId,
    guildId: validExpectedGuildId,
    stage: payload.stage,
    backupFile: payload.backupFile ?? null,
    backupIsLegacy: Boolean(payload.backupIsLegacy),
    startedAt: payload.startedAt,
    updatedAt: payload.updatedAt,
    lastError: payload.lastError ?? null,
  });

  if (
    typeof payload.checksum !== "string" ||
    !/^[a-f0-9]{64}$/i.test(payload.checksum) ||
    payload.checksum !== expectedChecksum
  ) {
    throw new Error(
      "[DEPLOY] Checksum penanda status staging tidak valid atau metadata berubah.",
    );
  }

  return {
    version: STAGING_STATE_VERSION,
    clientId: validExpectedClientId,
    guildId: validExpectedGuildId,
    stage: payload.stage,
    backupFile: payload.backupFile ?? null,
    backupIsLegacy: Boolean(payload.backupIsLegacy),
    startedAt: payload.startedAt,
    updatedAt: payload.updatedAt,
    lastError: payload.lastError ?? null,
    checksum: expectedChecksum,
  };
}

function inspectStagingStateFile(
  clientId,
  guildId,
  { cacheDir = CACHE_DIR } = {},
) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  const stateFile = getStagingStateFile(validClientId, validGuildId, cacheDir);

  let raw;
  try {
    raw = fs.readFileSync(stateFile, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      return {
        found: false,
        status: "missing",
        targetFile: stateFile,
        state: null,
        error: null,
      };
    }
    return {
      found: true,
      status: "invalid",
      targetFile: stateFile,
      state: null,
      error,
    };
  }

  try {
    const parsed = JSON.parse(raw);
    const validated = validateStagingStatePayload(parsed, {
      expectedClientId: validClientId,
      expectedGuildId: validGuildId,
    });
    return {
      found: true,
      status: "ok",
      targetFile: stateFile,
      state: validated,
      error: null,
    };
  } catch (error) {
    return {
      found: true,
      status: "invalid",
      targetFile: stateFile,
      state: null,
      error,
    };
  }
}

function writeStagingState(
  clientId,
  guildId,
  { stage, backupFile, backupIsLegacy, lastError = null } = {},
  { cacheDir = CACHE_DIR } = {},
) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  const stateFile = getStagingStateFile(validClientId, validGuildId, cacheDir);

  let existingState = null;
  const inspected = inspectStagingStateFile(validClientId, validGuildId, {
    cacheDir,
  });
  if (inspected.status === "ok") {
    existingState = inspected.state;
  }

  const now = new Date().toISOString();
  const resolvedBackupFile =
    backupFile !== undefined ? backupFile : (existingState?.backupFile ?? null);
  const resolvedBackupIsLegacy =
    backupIsLegacy !== undefined
      ? Boolean(backupIsLegacy)
      : Boolean(existingState?.backupIsLegacy);
  const startedAt = existingState?.startedAt || now;
  const normalizedError = lastError ? String(lastError) : null;

  const payload = {
    version: STAGING_STATE_VERSION,
    clientId: validClientId,
    guildId: validGuildId,
    stage,
    backupFile: resolvedBackupFile,
    backupIsLegacy: resolvedBackupIsLegacy,
    startedAt,
    updatedAt: now,
    lastError: normalizedError,
    checksum: computeStagingStateChecksum({
      version: STAGING_STATE_VERSION,
      clientId: validClientId,
      guildId: validGuildId,
      stage,
      backupFile: resolvedBackupFile,
      backupIsLegacy: resolvedBackupIsLegacy,
      startedAt,
      updatedAt: now,
      lastError: normalizedError,
    }),
  };

  try {
    return atomicWriteJsonFile(stateFile, payload, (persisted) =>
      validateStagingStatePayload(persisted, {
        expectedClientId: validClientId,
        expectedGuildId: validGuildId,
      }),
    );
  } catch (writeErr) {
    throw new Error(
      `[DEPLOY] Gagal menulis atau memverifikasi penanda status staging (${path.basename(stateFile)}): ${writeErr.message}`,
    );
  }
}

function removeStagingStateIfExists(
  clientId,
  guildId,
  { cacheDir = CACHE_DIR } = {},
) {
  const stateFile = getStagingStateFile(clientId, guildId, cacheDir);
  try {
    fs.unlinkSync(stateFile);
    return true;
  } catch (err) {
    if (err?.code === "ENOENT") return false;
    throw err;
  }
}

function findPendingStagingArtifactsForClient(clientId, cacheDir = CACHE_DIR) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  let entries;
  try {
    entries = fs.readdirSync(cacheDir);
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    return [
      {
        type: "cache_dir_unreadable",
        guildId: null,
        filePath: cacheDir,
        error: err,
      },
    ];
  }

  const statePrefix = `staging-guild-state-${validClientId}-`;
  const backupPrefix = `staging-guild-commands-backup-${validClientId}-`;
  const findings = [];
  for (const name of entries) {
    if (
      name.startsWith(statePrefix) &&
      name.endsWith(".json") &&
      !name.includes(".tmp-")
    ) {
      const guildId = name.slice(statePrefix.length, -".json".length);
      findings.push({
        type: "staging_state",
        guildId,
        filePath: path.join(cacheDir, name),
      });
    } else if (
      name.startsWith(backupPrefix) &&
      name.endsWith(".json") &&
      !name.includes(".tmp-")
    ) {
      const guildId = name.slice(backupPrefix.length, -".json".length);
      findings.push({
        type: "staging_backup",
        guildId,
        filePath: path.join(cacheDir, name),
      });
    }
  }
  return findings;
}

async function backupGuildCommandsBeforeStaging(
  rest,
  clientId,
  guildId,
  options = {},
) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  const cacheDir = options.cacheDir || CACHE_DIR;
  const allowLegacy = options.allowLegacy === true;

  const existingSnapshot = inspectExistingBackupFile(
    validClientId,
    validGuildId,
    {
      cacheDir,
      allowLegacy,
    },
  );
  if (existingSnapshot.found) {
    return {
      backedUp: false,
      alreadyExists: true,
      isLegacy: existingSnapshot.isLegacy,
      count: existingSnapshot.validated.count,
      backupFile: existingSnapshot.targetFile,
    };
  }

  if (!rest || typeof rest.get !== "function") {
    throw new Error(
      "[DEPLOY] REST client tidak valid untuk membaca guild commands.",
    );
  }

  const existing = await rest.get(
    Routes.applicationGuildCommands(validClientId, validGuildId),
    { query: new URLSearchParams({ with_localizations: "true" }) },
  );
  if (!Array.isArray(existing)) {
    throw new Error(
      "[DEPLOY] Respons GET guild commands pra-staging dari Discord bukan array.",
    );
  }

  const commands = existing.map((cmd, idx) =>
    sanitizeCommandForBackup(cmd, idx),
  );
  const savedAt = new Date().toISOString();
  const payload = {
    version: 2,
    savedAt,
    clientId: validClientId,
    guildId: validGuildId,
    count: commands.length,
    checksum: computeStagingBackupChecksum({
      version: 2,
      savedAt,
      clientId: validClientId,
      guildId: validGuildId,
      count: commands.length,
      commands,
    }),
    commands,
  };

  const backupFile = getStagingBackupFile(
    validClientId,
    validGuildId,
    cacheDir,
  );
  try {
    atomicWriteJsonFile(backupFile, payload, (persisted) =>
      validateStagingCommandBackupPayload(persisted, {
        expectedClientId: validClientId,
        expectedGuildId: validGuildId,
      }),
    );
  } catch (writeErr) {
    throw new Error(
      `[DEPLOY] Gagal menulis atau memverifikasi berkas backup guild commands (${path.basename(backupFile)}): ${writeErr.message}`,
    );
  }

  return {
    backedUp: true,
    alreadyExists: false,
    isLegacy: false,
    count: commands.length,
    backupFile,
  };
}

async function restoreOrClearGuildCommands(
  rest,
  clientId,
  guildId,
  options = {},
) {
  const validClientId = assertValidDiscordId(clientId, "clientId");
  const validGuildId = assertValidDiscordId(guildId, "guildId");
  if (!rest || typeof rest.put !== "function") {
    throw new Error(
      "[DEPLOY] REST client tidak valid untuk memulihkan guild commands.",
    );
  }

  const cacheDir = options.cacheDir || CACHE_DIR;
  const allowLegacy = options.allowLegacy === true;
  const allowEmptyClear = options.allowEmptyClear === true;
  const rollbackStaging = options.rollbackStaging === true;
  const deferArtifactCleanup = options.deferArtifactCleanup === true;

  const cacheInspection = inspectDeployCache(cacheDir);
  const deployCache =
    cacheInspection.status === "ok" ? cacheInspection.data : null;
  const cacheWasStaging = Boolean(
    deployCache &&
    (deployCache.clientId === undefined ||
      deployCache.clientId === validClientId) &&
    (deployCache.guildId === undefined ||
      deployCache.guildId === validGuildId) &&
    (deployCache.stagingActive === true ||
      (typeof deployCache.scope === "string" &&
        deployCache.scope.startsWith("staging-guild:"))),
  );
  const stateInspection = inspectStagingStateFile(validClientId, validGuildId, {
    cacheDir,
  });

  const snapshot = inspectExistingBackupFile(validClientId, validGuildId, {
    cacheDir,
    allowLegacy,
  });

  if (snapshot.found) {
    try {
      await rest.put(
        Routes.applicationGuildCommands(validClientId, validGuildId),
        {
          body: snapshot.validated.commands,
        },
      );
    } catch (putErr) {
      if (stateInspection.found) {
        try {
          writeStagingState(
            validClientId,
            validGuildId,
            {
              stage: "restore_uncertain",
              backupFile: path.basename(snapshot.targetFile),
              backupIsLegacy: snapshot.isLegacy,
              lastError: putErr.message,
            },
            { cacheDir },
          );
        } catch (_) {
          // Pertahankan error asli rest.put dan biarkan backup tetap aman di disk.
        }
      }
      throw putErr;
    }

    if (!deferArtifactCleanup) {
      fs.unlinkSync(snapshot.targetFile);
      try {
        removeStagingStateIfExists(validClientId, validGuildId, { cacheDir });
      } catch (stateCleanupErr) {
        logger.warn(
          `[DEPLOY] Guild command dipulihkan, tetapi gagal menghapus penanda status staging: ${stateCleanupErr.message}`,
        );
      }
    }

    return {
      restored: true,
      isLegacy: snapshot.isLegacy,
      count: snapshot.validated.count,
      backupFile: snapshot.targetFile,
      deferredCleanup: deferArtifactCleanup,
    };
  }

  const isRollbackContext =
    rollbackStaging || cacheWasStaging || stateInspection.found;
  const cacheHealthyForEmptyClear =
    cacheInspection.status === "missing" ||
    (cacheInspection.status === "ok" &&
      deployCache.stagingActive !== true &&
      (deployCache.clientId === undefined ||
        deployCache.clientId === validClientId) &&
      (deployCache.guildId === undefined ||
        deployCache.guildId === validGuildId));

  if (isRollbackContext || !allowEmptyClear || !cacheHealthyForEmptyClear) {
    const diagnosticReason =
      cacheInspection.status === "corrupt" ||
      cacheInspection.status === "io_error"
        ? "deploy cache rusak atau tidak terbaca sehingga asal status guild tidak terverifikasi"
        : stateInspection.status === "invalid"
          ? "penanda status staging rusak/tidak cocok dan snapshot backup hilang"
          : "keadaan historis guild command pra-staging tidak dapat direkonstruksi otomatis; pemulihan manual diperlukan";
    throw new Error(
      `[DEPLOY] Snapshot backup command guild ${validGuildId} untuk aplikasi ${validClientId} tidak ditemukan (${diagnosticReason}); pembersihan kosong dibatalkan fail-closed tanpa mengirim PUT.`,
    );
  }

  await rest.put(Routes.applicationGuildCommands(validClientId, validGuildId), {
    body: [],
  });
  return { restored: false, clearedEmpty: true, count: 0, backupFile: null };
}

// Command yang TIDAK didaftarkan sebagai slash command, tetapi tetap dimuat
// ke dalam Collection (prefix, alias, /help, dan pemanggilan dari hub tetap jalan).
//
// Alasannya: Discord membatasi 100 CHAT_INPUT + 15 USER + 15 MESSAGE per scope,
// dan bulk overwrite menolak array di atas 130 entri dengan BASE_TYPE_MAX_LENGTH
// "Must be 130 or fewer in length". Bot ini mendaftarkan 132 command, sehingga
// SELURUH deploy gagal dan tidak ada satu pun slash command yang terdaftar.
//
// Setiap entri di bawah sudah diverifikasi punya jalur akses lain, jadi tidak
// ada fitur yang hilang:
// - "hub": modulnya dipanggil langsung oleh handler hub (hubSelects/hubModals),
//   jadi tetap tersedia lewat /fun, /tool, /ai, /minigame.
// - "subcommand:/x": command induk /x me-require file handler yang persis sama.
//
// Catatan: command yang punya subcommand sendiri (mystery, persona, story,
// voice, holo-arcade, minigame) SENGAJA tidak dimasukkan, karena handler hub
// memanggil execute() yang membaca getSubcommand() dan akan gagal tanpa
// registrasi slash.
const SLASH_DEPLOY_EXCLUDE = new Map([
  // Terjangkau dari hub /fun, /tool, /ai, /arcade (13)
  ["akinator", "hub:/arcade"],
  ["color", "hub:/tool"],
  ["diceroll", "hub:/fun"],
  ["fortune", "hub:/fun"],
  ["hangman", "hub:/arcade"],
  ["meme", "hub:/fun"],
  ["minesweeper", "hub:/arcade"],
  ["password", "hub:/tool"],
  ["qr", "hub:/tool"],
  ["quote", "hub:/fun"],
  ["sensei", "hub:/ai"],
  ["shorten", "hub:/tool"],
  // Sudah jadi subcommand di hub yang me-require file handler yang sama (10)
  ["anime", "subcommand:/media"],
  ["movie", "subcommand:/media"],
  ["github", "subcommand:/dev"],
  ["npm", "subcommand:/dev"],
  ["run", "subcommand:/dev"],
  ["nickname", "subcommand:/moderation"],
  ["slowmode", "subcommand:/moderation"],
  ["steal", "subcommand:/moderation"],
  ["lockdown", "subcommand:/moderation"],
  ["voicemod", "subcommand:/moderation"],
  // Duplikat fungsi atau dikonsolidasikan ke command induk (4)
  ["language", "subcommand:/core"],
  ["user", "subcommand:/whois"],
  ["worldclock", "subcommand:/time"],
  ["minigame", "subcommand:/arcade"],
]);

function signatureOf(payload) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

class CommandHandler {
  constructor(client, commandsPath, options = {}) {
    this.client = client;
    this.commandsPath = commandsPath;
    this.cacheDir = options?.cacheDir || CACHE_DIR;
    this.rest = options?.rest || null;
    this.env = options?.env || env;

    if (!client.commands) client.commands = new Collection();

    // Alias tidak lagi ikut masuk ke client.commands.
    //
    // Dulu setiap alias disimpan sebagai entri tersendiri di Collection yang
    // sama. Akibatnya satu command bisa muncul belasan kali: `survival`
    // sendirian menyumbang 13 entri lewat alias defaultnya. Apa pun yang
    // menghitung atau melakukan iterasi atas client.commands, termasuk menu
    // /help dan log jumlah command saat boot, membaca angka yang salah.
    if (!client.aliases) client.aliases = new Collection();

    this.commands = client.commands;
    this.aliases = client.aliases;
  }

  /**
   * Daftarkan satu alias.
   *
   * @returns {boolean} false bila alias ditolak karena bentrok.
   */
  registerAlias(alias, commandName) {
    // Alias tidak boleh menutupi nama command yang asli. Tanpa penjagaan ini,
    // sebuah alias bisa membajak command lain hanya karena urutan pemuatan
    // berkasnya kebetulan berbeda.
    if (this.commands.has(alias)) {
      logger.warn(
        `[ALIAS] "${alias}" dilewati: bentrok dengan nama command asli.`,
      );
      return false;
    }

    const existing = this.aliases.get(alias);
    if (existing && existing !== commandName) {
      logger.warn(
        `[ALIAS] "${alias}" sudah dipakai /${existing}, permintaan dari /${commandName} dilewati.`,
      );
      return false;
    }

    this.aliases.set(alias, commandName);
    return true;
  }

  async load(autoDeploy = false, deployOptions = {}) {
    const commandsArray = [];
    const commandNames = new Set();
    const pendingAliases = [];
    const excludedFromSlash = [];
    const {
      isPrologueStagingMode,
    } = require("../config/prologueStagingIsolation");
    const stagingMode = isPrologueStagingMode(this.env);

    try {
      // Menggunakan fast-glob untuk pencarian rekursif
      // Tanda backslash pada Windows akan diubah ke forward slash oleh fast-glob (disarankan)
      const searchPattern = path.posix.join(
        this.commandsPath.split(path.sep).join("/"),
        "**/*.js",
      );
      const commandFiles = await glob(searchPattern, {
        ignore: [
          "**/subcommands/**",
          "**/helpers/**",
          "**/*.test.js",
          "**/*.spec.js",
        ],
      });

      for (const filePath of commandFiles) {
        const normalizedPath = filePath.replace(/\\/g, "/");
        if (
          normalizedPath.includes("/subcommands/") ||
          normalizedPath.includes("/helpers/") ||
          normalizedPath.endsWith(".test.js") ||
          normalizedPath.endsWith(".spec.js")
        ) {
          continue;
        }
        if (stagingMode && !normalizedPath.endsWith("/survival/survival.js")) {
          continue;
        }

        try {
          const absPath = path.resolve(filePath);
          delete require.cache[require.resolve(absPath)];
          const command = require(absPath);

          if (command.isSubcommand) continue;

          // Pastikan file tersebut adalah command yang valid
          if (
            ("data" in command || "name" in command) &&
            "execute" in command
          ) {
            const cmdName = command.data ? command.data.name : command.name;

            if (commandNames.has(cmdName)) {
              logger.warn(
                `[COMMANDS] Duplikat command "/${cmdName}" pada file ${path.basename(filePath)}. File dilewati.`,
              );
              continue;
            }

            commandNames.add(cmdName);

            // Menentukan kategori berdasarkan nama folder tempat file itu berada
            // Misalnya plugin/music/subfolder/cmd.js -> kategorinya 'music'
            const relativePath = path.relative(this.commandsPath, filePath);
            const category = relativePath.split(path.sep)[0];
            command.category = command.category || category;

            this.commands.set(cmdName, command);

            // Alias didaftarkan belakangan, setelah semua nama command
            // asli dikenal. Kalau diproses sekarang, pemeriksaan bentrok
            // tidak bisa melihat command yang belum sempat dimuat.
            if (command.aliases && Array.isArray(command.aliases)) {
              pendingAliases.push([cmdName, command.aliases]);
            }

            if (command.data) {
              // Command tetap masuk Collection (prefix/alias/help jalan),
              // tapi tidak dikirim ke Discord bila sudah punya jalur akses lain.
              if (stagingMode && cmdName !== "survival") {
                excludedFromSlash.push([
                  cmdName,
                  "prologue-staging-only-survival",
                ]);
              } else if (SLASH_DEPLOY_EXCLUDE.has(cmdName)) {
                excludedFromSlash.push([
                  cmdName,
                  SLASH_DEPLOY_EXCLUDE.get(cmdName),
                ]);
              } else {
                const json = command.data.toJSON();
                // Apps Anywhere (User-Installable Apps): Izinkan perintah personal dijalankan di mana saja
                const USER_INSTALLABLE_COMMANDS = new Set([
                  "profile",
                  "ask",
                  "weather",
                  "card",
                  "translate",
                  "calculator",
                  "coinflip",
                  "8ball",
                ]);
                if (USER_INSTALLABLE_COMMANDS.has(cmdName)) {
                  if (!json.integration_types) json.integration_types = [0, 1];
                  if (!json.contexts) json.contexts = [0, 1, 2];
                }
                commandsArray.push(json);
              }
            }
          }
        } catch (err) {
          logger.error(
            `[COMMANDS] Gagal memuat file command ${path.basename(filePath)}: ${err.message}`,
          );
        }
      }

      // Muat Context Menu Commands (Pintasan Klik Kanan)
      if (!stagingMode) {
        try {
          const {
            getContextMenuCommands,
          } = require("../interactions/contextMenus");
          const contextMenus = getContextMenuCommands();
          for (const cm of contextMenus) {
            commandsArray.push(cm);
          }
        } catch (err) {
          logger.warn(
            `[COMMANDS] Gagal memuat context menu commands: ${err.message}`,
          );
        }
      }

      // Register default hybrid short aliases
      const defaultAliases = {
        survival: [
          "s",
          "surv",
          "w",
          "work",
          "f",
          "fish",
          "m",
          "mine",
          "c",
          "chop",
          "inv",
          "i",
          "bag",
          "shop",
          "bank",
          "craft",
        ],
        music: [
          "p",
          "play",
          "q",
          "queue",
          "np",
          "nowplaying",
          "skip",
          "stop",
          "pause",
          "resume",
          "vol",
          "volume",
          "loop",
          "shuffle",
          "lyrics",
          "ly",
        ],
        rank: ["r", "level", "lvl"],
        leaderboard: ["lb", "top"],
        ai: ["chat", "img", "imagine"],
        daily: ["claim"],
        pay: ["transfer"],
        setup: ["settings", "config"],
      };

      for (const [cmdName, aliases] of Object.entries(defaultAliases)) {
        if (this.commands.has(cmdName)) pendingAliases.push([cmdName, aliases]);
      }

      let aliasCount = 0;
      for (const [cmdName, aliases] of pendingAliases) {
        const cmd = this.commands.get(cmdName);
        if (!cmd) continue;
        if (!Array.isArray(cmd.aliases)) cmd.aliases = [];

        for (const alias of aliases) {
          if (!this.registerAlias(alias, cmdName)) continue;
          aliasCount += 1;

          // Alias default dulu hanya masuk ke Collection, tidak pernah ke
          // cmd.aliases. Padahal resolusi prefix punya jalur cadangan yang
          // membaca cmd.aliases. Sekarang keduanya konsisten.
          if (!cmd.aliases.includes(alias)) cmd.aliases.push(alias);
        }
      }

      logger.info(
        `[COMMANDS] Memuat ${this.commands.size} command dan ${aliasCount} alias.`,
      );

      if (excludedFromSlash.length > 0) {
        logger.info(
          `[COMMANDS] ${excludedFromSlash.length} command tidak didaftarkan sebagai slash ` +
            `(tetap aktif via prefix/hub): ${excludedFromSlash.map(([n, why]) => `${n} [${why}]`).join(", ")}`,
        );
      }

      try {
        const commandRegistry = require("../services/commandRegistry");
        commandRegistry.buildRegistry(this.client);
      } catch (regErr) {
        logger.warn(
          `[COMMANDS] Gagal menginisialisasi CommandRegistry: ${regErr.message}`,
        );
      }

      // ==========================================
      // 🚀 AUTO DEPLOY SLASH COMMANDS
      // ==========================================
      if (commandsArray.length > 0 && autoDeploy) {
        return await this.deploy(commandsArray, deployOptions);
      }
      return commandsArray.length > 0;
    } catch (error) {
      logger.error("[COMMANDS] Gagal memuat atau deploy command:", error);
      if (stagingMode) {
        throw error;
      }
      return false;
    }
  }

  /**
   * Kirim daftar slash command ke Discord, tapi hanya bila daftarnya berubah.
   *
   * Sebelumnya deploy dijalankan pada setiap boot tanpa syarat. Untuk bot yang
   * sering direstart, itu membakar kuota rate limit command Discord tanpa
   * menghasilkan perubahan apa pun, karena payload yang dikirim identik.
   */
  async deploy(commandsArray, options = {}) {
    const runtimeEnv = options?.env || this.env || env;
    const cacheDir = options?.cacheDir || this.cacheDir || CACHE_DIR;
    const clientId = runtimeEnv.CLIENT_ID;

    if (!clientId) {
      // Dulu baris ini `return console.log(...)`, yang mengembalikan
      // undefined dari console.log dan menyamarkan kegagalan sebagai
      // keluaran biasa.
      logger.error("[DEPLOY] CLIENT_ID tidak ada di .env. Deploy dibatalkan.");
      return false;
    }

    const {
      isPrologueStagingMode,
    } = require("../config/prologueStagingIsolation");
    const stagingMode = isPrologueStagingMode(runtimeEnv);
    const forceGuildOnly = stagingMode || Boolean(runtimeEnv.DEPLOY_GUILD_ONLY);

    const rawGuildId = runtimeEnv.GUILD_ID
      ? String(runtimeEnv.GUILD_ID).trim()
      : "";
    const guildId = SNOWFLAKE_REGEX.test(rawGuildId) ? rawGuildId : null;

    if (forceGuildOnly && !guildId) {
      const scopeLabel = stagingMode
        ? "PROLOGUE_STAGING_MODE"
        : "DEPLOY_GUILD_ONLY";
      throw new Error(
        `[DEPLOY] ${scopeLabel} aktif tetapi GUILD_ID Discord valid (17-20 digit) tidak tersedia. Deploy global diblokir.`,
      );
    }

    const isDev = runtimeEnv.NODE_ENV !== "production";
    const deployToGuildOnly = Boolean(forceGuildOnly || (isDev && guildId));
    const deploymentScope = stagingMode
      ? `staging-guild:${guildId}`
      : runtimeEnv.DEPLOY_GUILD_ONLY
        ? `guild-only:${guildId}`
        : isDev && guildId
          ? `guild:${guildId}`
          : "global";

    // Tanda tangan ikut memuat clientId, guildId, dan scope deployment. Tanpa itu,
    // memindahkan bot ke aplikasi lain atau mengganti server pengembangan tidak akan
    // memicu deploy ulang, padahal seharusnya iya.
    const signature = signatureOf({
      clientId,
      guildId,
      scope: deploymentScope,
      commands: commandsArray,
    });
    const force = Boolean(options?.force) || process.argv.includes("--deploy");
    const cacheInspection = inspectDeployCache(cacheDir);
    const cache = cacheInspection.status === "ok" ? cacheInspection.data : {};
    const cacheCorruptOrUnreadable =
      cacheInspection.status === "corrupt" ||
      cacheInspection.status === "io_error";

    const validClientForArtifacts = SNOWFLAKE_REGEX.test(String(clientId))
      ? String(clientId)
      : null;
    const stateInspection =
      validClientForArtifacts && guildId
        ? inspectStagingStateFile(validClientForArtifacts, guildId, {
            cacheDir,
          })
        : { found: false, status: "missing", state: null, error: null };
    const hasStagingStateArtifact = Boolean(stateInspection.found);
    const hasBackupArtifact =
      validClientForArtifacts && guildId
        ? fs.existsSync(
            getStagingBackupFile(validClientForArtifacts, guildId, cacheDir),
          ) || fs.existsSync(getLegacyStagingBackupFile(guildId, cacheDir))
        : false;
    const pendingArtifactsForClient =
      !deployToGuildOnly && validClientForArtifacts
        ? findPendingStagingArtifactsForClient(
            validClientForArtifacts,
            cacheDir,
          )
        : [];

    const cacheWasStaging = Boolean(
      cacheInspection.status === "ok" &&
      (cache.clientId === undefined || cache.clientId === clientId) &&
      (!guildId || cache.guildId === undefined || cache.guildId === guildId) &&
      (Boolean(cache.stagingActive) ||
        (typeof cache.scope === "string" &&
          cache.scope.startsWith("staging-guild:"))),
    );
    const cacheWasDevGuild = Boolean(
      guildId &&
      cacheInspection.status === "ok" &&
      cache.clientId === clientId &&
      cache.guildId === guildId &&
      cache.stagingActive !== true &&
      typeof cache.scope === "string" &&
      (cache.scope === `guild:${guildId}` ||
        cache.scope === `guild-only:${guildId}`),
    );
    const isRollbackMode = Boolean(
      !deployToGuildOnly &&
      (options?.rollbackStaging === true ||
        cacheWasStaging ||
        hasStagingStateArtifact ||
        hasBackupArtifact ||
        pendingArtifactsForClient.length > 0),
    );
    const stagingHasUnsettledState = Boolean(
      stagingMode &&
      (stateInspection.status === "invalid" ||
        (stateInspection.status === "ok" &&
          stateInspection.state.stage !== "active") ||
        !hasStagingStateArtifact ||
        !hasBackupArtifact),
    );
    const mustBypassSignatureSkip = Boolean(
      force ||
      cacheCorruptOrUnreadable ||
      isRollbackMode ||
      (!deployToGuildOnly && cacheWasDevGuild) ||
      stagingHasUnsettledState,
    );

    if (!mustBypassSignatureSkip && cache.signature === signature) {
      logger.info(
        `[DEPLOY] Daftar command tidak berubah sejak ${cache.deployedAt || "deploy terakhir"}. Deploy dilewati.`,
      );
      logger.info(
        "[DEPLOY] Jalankan `npm run deploy` untuk memaksa sinkronisasi.",
      );
      return false;
    }

    const rest =
      options?.rest ||
      this.rest ||
      new REST({ version: "10" }).setToken(runtimeEnv.TOKEN);

    try {
      if (cacheCorruptOrUnreadable) {
        logger.warn(
          `[DEPLOY] Penanda deploy cache (${DEPLOY_CACHE_FILE_NAME}) berstatus ${cacheInspection.status}; signature skip dan dev-guild cleanup diblokir untuk keamanan.`,
        );
      }

      logger.info(
        `[DEPLOY] Sinkronisasi ${commandsArray.length} slash command ke Discord...`,
      );

      // Pre-flight check ukuran payload untuk setiap command (Batas Discord: 8000 karakter)
      for (let i = 0; i < commandsArray.length; i++) {
        const cmd = commandsArray[i];
        const cmdSize = countCommandCharacters(cmd);
        if (cmdSize > 8000) {
          logger.error(
            `[DEPLOY ERROR] Command "/${cmd.name}" (index #${i}) memuat ${cmdSize} karakter, MELEBIHI batas Discord API (8000 karakter)!`,
          );
        } else if (cmdSize >= 7000) {
          logger.warn(
            `[DEPLOY WARNING] Command "/${cmd.name}" (index #${i}) memuat ${cmdSize} karakter mendekati batas maksimal 8000 karakter.`,
          );
        }
      }

      // Pre-flight check jumlah command. Discord membatasi 100 CHAT_INPUT +
      // 15 USER + 15 MESSAGE per scope, dan bulk overwrite menolak array di
      // atas 130 entri dengan BASE_TYPE_MAX_LENGTH "Must be 130 or fewer".
      // Tanpa penjagaan ini seluruh deploy gagal dan bot tampil tanpa satu
      // pun slash command, padahal hanya beberapa yang kelebihan.
      const MAX_TOTAL_COMMANDS = 130;
      const MAX_CHAT_INPUT = 100;
      const chatInputCount = commandsArray.filter(
        (c) => !c.type || c.type === 1,
      ).length;

      if (commandsArray.length > MAX_TOTAL_COMMANDS) {
        logger.error(
          `[DEPLOY ERROR] Total ${commandsArray.length} command dikirim, MELEBIHI batas Discord (${MAX_TOTAL_COMMANDS}). ` +
            `Deploy pasti ditolak. Kurangi jumlah command atau gabungkan beberapa ke dalam subcommand.`,
        );
      }
      if (chatInputCount > MAX_CHAT_INPUT) {
        logger.error(
          `[DEPLOY ERROR] ${chatInputCount} slash command (CHAT_INPUT) terdaftar, MELEBIHI batas Discord (${MAX_CHAT_INPUT}). ` +
            `Gabungkan command sejenis menjadi subcommand dari satu command induk.`,
        );
      }

      // Deploy strategy: Guild-only when PROLOGUE_STAGING_MODE / DEPLOY_GUILD_ONLY / development, Global otherwise.
      // Deploying both simultaneously causes duplicate entries in Discord's command list.
      let deferredRollbackCleanup = null;

      if (deployToGuildOnly) {
        // Staging / Guild-only / Development: deploy to single guild only (no global pollution)
        const modeTag = stagingMode
          ? "staging-prolog"
          : runtimeEnv.DEPLOY_GUILD_ONLY
            ? "guild-only"
            : "dev mode";
        let stagingBackupRes = null;
        if (stagingMode) {
          // Fail closed: hentikan deploy staging sebelum rest.put bila backup, status marker, atau deploy cache gagal
          stagingBackupRes = await backupGuildCommandsBeforeStaging(
            rest,
            clientId,
            guildId,
            {
              cacheDir,
              allowLegacy: options?.allowLegacy === true,
            },
          );
          if (stagingBackupRes.backedUp) {
            logger.info(
              `[DEPLOY] Snapshot ${stagingBackupRes.count} guild command pra-staging disimpan ke ${path.basename(stagingBackupRes.backupFile)}.`,
            );
          }

          writeStagingState(
            clientId,
            guildId,
            {
              stage: "preparing",
              backupFile: path.basename(stagingBackupRes.backupFile),
              backupIsLegacy: Boolean(stagingBackupRes.isLegacy),
              lastError: null,
            },
            { cacheDir },
          );

          // Catat pre-PUT status di deploy cache tanpa signature bersih agar cache lama
          // (scope global) tidak menutupi jejak staging bila PUT gagal/terputus.
          writeDeployCacheStrict(
            {
              clientId,
              guildId,
              scope: deploymentScope,
              stagingActive: true,
              stage: "preparing",
              deployedAt: null,
            },
            cacheDir,
          );
        }

        try {
          await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
            body: commandsArray,
          });
        } catch (putErr) {
          if (stagingMode && stagingBackupRes) {
            try {
              writeStagingState(
                clientId,
                guildId,
                {
                  stage: "staging_put_uncertain",
                  backupFile: path.basename(stagingBackupRes.backupFile),
                  backupIsLegacy: Boolean(stagingBackupRes.isLegacy),
                  lastError: putErr.message,
                },
                { cacheDir },
              );
            } catch (_) {
              // Abaikan error sekunder agar error PUT asli tetap tercatat.
            }
          }
          throw putErr;
        }

        if (stagingMode && stagingBackupRes) {
          writeStagingState(
            clientId,
            guildId,
            {
              stage: "active",
              backupFile: path.basename(stagingBackupRes.backupFile),
              backupIsLegacy: Boolean(stagingBackupRes.isLegacy),
              lastError: null,
            },
            { cacheDir },
          );
        }

        logger.info(
          `[DEPLOY] ${commandsArray.length} command didaftarkan ke guild ${guildId} (${modeTag}).`,
        );
      } else {
        const allowLegacy = options?.allowLegacy === true;
        const allowEmptyClear = options?.allowEmptyClear === true;

        if (isRollbackMode) {
          if (!guildId) {
            throw new Error(
              "[DEPLOY] Rollback staging membutuhkan GUILD_ID Discord yang valid.",
            );
          }
          // Pre-flight fail-closed sebelum mengirim PUT global maupun PUT guild
          const preflightSnapshot = inspectExistingBackupFile(
            clientId,
            guildId,
            {
              cacheDir,
              allowLegacy,
            },
          );
          if (!preflightSnapshot.found) {
            throw new Error(
              `[DEPLOY] Rollback staging dibatalkan: snapshot backup guild ${guildId} tidak ditemukan (keadaan historis guild command tidak dapat direkonstruksi otomatis; pemulihan manual diperlukan); tidak ada PUT yang dikirim.`,
            );
          }
        }

        // Production: deploy globally only (takes up to 1 hour to propagate)
        await rest.put(Routes.applicationCommands(clientId), {
          body: commandsArray,
        });
        logger.info(
          `[DEPLOY] ${commandsArray.length} command didaftarkan secara global.`,
        );

        if (isRollbackMode && guildId) {
          try {
            writeStagingState(
              clientId,
              guildId,
              {
                stage: "restoring_global_done",
                lastError: null,
              },
              { cacheDir },
            );
          } catch (_) {
            // Tetap lanjutkan restore guild selama backup masih utuh.
          }
        }

        const shouldCleanOrRestoreGuild =
          Boolean(guildId) &&
          (isRollbackMode ||
            (!cacheWasStaging &&
              !cacheCorruptOrUnreadable &&
              (allowEmptyClear || cacheWasDevGuild)));

        if (shouldCleanOrRestoreGuild) {
          const restoreRes = await restoreOrClearGuildCommands(
            rest,
            clientId,
            guildId,
            {
              cacheDir,
              allowLegacy,
              allowEmptyClear:
                !isRollbackMode && (allowEmptyClear || cacheWasDevGuild),
              rollbackStaging: isRollbackMode,
              deferArtifactCleanup: isRollbackMode,
            },
          );
          if (restoreRes.restored) {
            logger.info(
              `[DEPLOY] Memulihkan ${restoreRes.count} guild commands pra-staging pada guild ${guildId}.`,
            );
            deferredRollbackCleanup = restoreRes.deferredCleanup
              ? {
                  clientId,
                  guildId,
                  backupFile: restoreRes.backupFile,
                }
              : null;
          } else {
            logger.info(
              `[DEPLOY] Guild commands dev dibersihkan untuk mencegah duplikasi.`,
            );
          }
        } else if (guildId) {
          logger.info(
            `[DEPLOY] Guild commands pada ${guildId} dilewati tanpa PUT kosong (tidak ada snapshot staging ataupun jejak deploy dev-guild yang cocok).`,
          );
        }
      }

      // Selalu tulis deploy cache SEBELUM menghapus backup & penanda staging agar
      // kegagalan menulis cache tidak pernah menghilangkan jejak backup/rollback.
      writeDeployCacheStrict(
        {
          signature,
          clientId,
          guildId,
          scope: deploymentScope,
          stagingActive: Boolean(stagingMode),
          stage: stagingMode ? "active" : "clean",
          count: commandsArray.length,
          deployedAt: new Date().toISOString(),
        },
        cacheDir,
      );

      if (deferredRollbackCleanup) {
        fs.unlinkSync(deferredRollbackCleanup.backupFile);
        removeStagingStateIfExists(
          deferredRollbackCleanup.clientId,
          deferredRollbackCleanup.guildId,
          { cacheDir },
        );
      }

      return true;
    } catch (error) {
      if (error.rawError && error.rawError.errors) {
        for (const [key, val] of Object.entries(error.rawError.errors)) {
          // "_errors" adalah galat level dokumen (mis. array command terlalu
          // panjang), bukan index command. Sebelumnya key ini di-parseInt
          // menjadi NaN sehingga log menyebut "index #_errors (/unknown)"
          // dan menyembunyikan penyebab sebenarnya.
          if (key === "_errors") {
            logger.error(
              `[DEPLOY DETAIL] Galat pada keseluruhan payload (bukan satu command tertentu): ${JSON.stringify(val)}`,
            );
            continue;
          }
          const idx = parseInt(key, 10);
          const offendingCmd = Number.isNaN(idx) ? null : commandsArray[idx];
          logger.error(
            `[DEPLOY DETAIL] Galat pada command index #${key} (/${offendingCmd?.name || "unknown"}):`,
            JSON.stringify(val),
          );
        }
      }
      // Penanda sengaja tidak dianggap bersih saat gagal, supaya boot berikutnya
      // mencoba recovery/deploy lagi.
      logger.error("[DEPLOY] Gagal menyinkronkan slash command:", error);
      return false;
    }
  }
}

module.exports = {
  CommandHandler,
  SLASH_DEPLOY_EXCLUDE,
  getStagingBackupFile,
  getLegacyStagingBackupFile,
  getStagingStateFile,
  getDeployCachePath,
  inspectDeployCache,
  inspectStagingStateFile,
  writeDeployCacheStrict,
  sanitizeCommandForBackup,
  computeStagingBackupChecksum,
  computeStagingStateChecksum,
  validateStagingCommandBackupPayload,
  validateLegacyStagingCommandBackupPayload,
  validateStagingStatePayload,
  backupGuildCommandsBeforeStaging,
  restoreOrClearGuildCommands,
};
