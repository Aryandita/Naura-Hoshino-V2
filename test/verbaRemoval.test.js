"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const env = require("../src/config/env");
const { AiEnsembleRouter, TASK_TYPES } = require("../src/ai/aiEnsembleRouter");

const ROOT = path.join(__dirname, "..");
const SCAN_DIRS = ["src", "plugin", "dashboard", "test"];
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "public",
  "assets",
  "playwright-report",
]);

function collectTextFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectTextFiles(fullPath, out);
    } else if (
      entry.isFile() &&
      /\.(js|mjs|cjs|json|html|css|md)$/i.test(entry.name) &&
      entry.name !== "verbaRemoval.test.js"
    ) {
      out.push(fullPath);
    }
  }
  return out;
}

test("Zero sisa integrasi legacy AI pihak ketiga (api + env + helper) di codebase", () => {
  const legacyWord = ["ver", "ba"].join("");
  const legacyDomain = ["api", legacyWord, "ink"].join("\\.");
  const legacyEnvPrefix = legacyWord.toUpperCase() + "_[A-Z0-9_]+";
  const legacySlug = legacyWord + "Slug";
  const legacyFn =
    "generateWith" + legacyWord[0].toUpperCase() + legacyWord.slice(1);
  const legacyServiceLabel = "Naura Media Engine";

  const combinedPattern = new RegExp(
    `\\b${legacyWord}\\b|${legacyDomain}|${legacyEnvPrefix}|${legacySlug}|${legacyFn}|${legacyServiceLabel}`,
    "i",
  );

  const files = [
    path.join(ROOT, ".env.example"),
    ...SCAN_DIRS.flatMap((dir) => collectTextFiles(path.join(ROOT, dir))),
  ];

  const violations = [];
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (combinedPattern.test(line)) {
        violations.push(
          `${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`,
        );
      }
    });
  }

  assert.deepEqual(
    violations,
    [],
    `Masih ditemukan referensi legacy:\n${violations.join("\n")}`,
  );
});

test("env.js menghapus key legacy dan menyediakan AI_FREE_FALLBACK_DAILY_LIMIT", () => {
  const legacyPrefix = ["VER", "BA_"].join("");
  const legacyKeys = Object.keys(env).filter((k) => k.startsWith(legacyPrefix));
  assert.deepEqual(legacyKeys, []);
  assert.ok(
    Number.isInteger(env.AI_FREE_FALLBACK_DAILY_LIMIT) &&
      env.AI_FREE_FALLBACK_DAILY_LIMIT > 0,
    "AI_FREE_FALLBACK_DAILY_LIMIT harus berupa integer positif",
  );
  assert.equal(env.AI_FREE_FALLBACK_DAILY_LIMIT, 10);
});

test("AiEnsembleRouter memprioritaskan OpenRouter sebagai primary di seluruh task online", () => {
  const router = new AiEnsembleRouter();
  const onlineTasks = [
    TASK_TYPES.GENERAL_CHAT,
    TASK_TYPES.GENERAL_CONVERSATION,
    TASK_TYPES.FAST_RESPONSE,
    TASK_TYPES.TACTICAL_REASONING,
    TASK_TYPES.TRIBUNAL_VERDICT,
    TASK_TYPES.ROLEPLAY_STORY,
    TASK_TYPES.CODE_LOGIC,
    TASK_TYPES.LONG_CONTEXT_DIGEST,
    TASK_TYPES.STRUCTURED_AUTHORING,
  ];

  for (const task of onlineTasks) {
    assert.equal(
      router.routingMap[task][0],
      "openrouter",
      `VIP routingMap[${task}] harus dimulai dari openrouter`,
    );
    assert.equal(
      router.freeRoutingMap[task][0],
      "openrouter",
      `Free freeRoutingMap[${task}] harus dimulai dari openrouter`,
    );
    assert.ok(router.freeRoutingMap[task].includes("gemini"));
    assert.ok(router.freeRoutingMap[task].includes("groq"));
  }
  assert.equal(
    router.routingMap[TASK_TYPES.VISION_MULTIMODAL][0],
    "openrouter",
  );
});
