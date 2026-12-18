"use strict";

const { Op } = require("sequelize");

const DISCORD_SNOWFLAKE_RE = /^\d{17,20}$/;
const DISCORD_EPOCH_MS = 1420070400000n;

// Snowflake tiruan yang sering dipakai sebagai data dummy pada unit test
const KNOWN_TEST_SNOWFLAKES = new Set([
  "998877665544332211",
  "112233445566778899",
  "123456789012345678",
  "987654321098765432",
  "111111111111111111",
  "999999999999999991",
  "100000000000000000",
  "000000000000000000",
]);

/**
 * Menentukan apakah suatu userId merupakan ID sintetis / sisa uji coba.
 */
function isSyntheticTestUserId(userId) {
  if (!userId) return true;
  const uid = String(userId).trim();
  if (!DISCORD_SNOWFLAKE_RE.test(uid)) return true;
  if (KNOWN_TEST_SNOWFLAKES.has(uid)) return true;
  if (/^(\d)\1{11,}/.test(uid)) return true;

  try {
    const ts = (BigInt(uid) >> 22n) + DISCORD_EPOCH_MS;
    if (ts < DISCORD_EPOCH_MS || ts > BigInt(Date.now() + 86400000)) {
      return true;
    }
  } catch {
    return true;
  }

  return false;
}

/**
 * Menentukan apakah suatu userId merupakan ID Discord asli yang valid.
 */
function isRealDiscordUserId(userId) {
  return !isSyntheticTestUserId(userId);
}

/**
 * Membangun klausa WHERE Sequelize untuk menyaring ID pengguna Discord asli lintas Postgres & SQLite.
 */
function buildRealUserIdSequelizeWhere(sequelize, columnName = "userId") {
  const notInList = Array.from(KNOWN_TEST_SNOWFLAKES);
  const notInClause = { [columnName]: { [Op.notIn]: notInList } };
  if (!sequelize || typeof sequelize.literal !== "function") {
    return notInClause;
  }

  const safeColName = String(columnName).replace(/[^a-zA-Z0-9_]/g, "");
  if (!safeColName) return notInClause;
  const col = `"${safeColName}"`;

  const dialect =
    typeof sequelize.getDialect === "function"
      ? String(sequelize.getDialect() || "postgres").toLowerCase()
      : "postgres";

  const regexClause =
    dialect === "postgres"
      ? sequelize.literal(`${col} ~ '^[0-9]{17,20}$'`)
      : sequelize.literal(
          `length(${col}) BETWEEN 17 AND 20 AND ${col} NOT GLOB '*[^0-9]*'`,
        );

  return {
    [Op.and]: [regexClause, notInClause],
  };
}

module.exports = {
  DISCORD_SNOWFLAKE_RE,
  KNOWN_TEST_SNOWFLAKES,
  isSyntheticTestUserId,
  isRealDiscordUserId,
  buildRealUserIdSequelizeWhere,
};
