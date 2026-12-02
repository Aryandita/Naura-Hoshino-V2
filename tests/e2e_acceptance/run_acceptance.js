#!/usr/bin/env node
"use strict";

const { spawn } = require("node:child_process");
const path = require("node:path");
const { createTestEnvironment } = require("../../scripts/run-isolated-tests");

const ROOT_DIR = path.resolve(__dirname, "../..");
const ACCEPTANCE_DIR = __dirname;

const TIER_FILES = {
  1: {
    tier: 1,
    name: "Tier 1: Feature Coverage (30)",
    file: "tier1_features.acceptance.js",
  },
  2: {
    tier: 2,
    name: "Tier 2: Boundaries & Corner Cases (30)",
    file: "tier2_boundaries.acceptance.js",
  },
  3: {
    tier: 3,
    name: "Tier 3: Cross-Feature Combinations (10)",
    file: "tier3_combinations.acceptance.js",
  },
  4: {
    tier: 4,
    name: "Tier 4: Real-World Scenarios (6)",
    file: "tier4_scenarios.acceptance.js",
  },
};

const VALID_SUITES = new Set(["all", "f1", "f2", "f3", "f4", "f5"]);

function parseArgs(argv) {
  let tier = "all";
  let suite = "all";
  let json = false;

  for (const arg of argv) {
    if (arg.startsWith("--tier=")) {
      tier = arg.slice("--tier=".length).toLowerCase();
    } else if (arg.startsWith("--suite=")) {
      suite = arg.slice("--suite=".length).toLowerCase();
    } else if (arg === "--json") {
      json = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (tier !== "all" && !["1", "2", "3", "4"].includes(tier)) {
    throw new Error(`Invalid --tier=${tier}. Expected 1|2|3|4|all`);
  }
  if (!VALID_SUITES.has(suite)) {
    throw new Error(`Invalid --suite=${suite}. Expected all|f1|f2|f3|f4|f5`);
  }

  return { tier, suite, json };
}

function parseTapCounts(output) {
  const getNum = (re) => {
    const m = output.match(re);
    return m ? parseInt(m[1], 10) : 0;
  };
  return {
    tests: getNum(/^# tests (\d+)/m) || getNum(/ℹ tests (\d+)/),
    pass: getNum(/^# pass (\d+)/m) || getNum(/ℹ pass (\d+)/),
    fail: getNum(/^# fail (\d+)/m) || getNum(/ℹ fail (\d+)/),
    skipped: getNum(/^# skipped (\d+)/m) || getNum(/ℹ skipped (\d+)/),
  };
}

function extractCanvaPending(output) {
  const lines = [];
  for (const line of output.split(/\r?\n/)) {
    if (line.includes("CANVA_BLOCKER_PENDING")) {
      lines.push(line.trim());
    }
  }
  return lines;
}

function runTier(entry, suite, streamOutput) {
  const filePath = path.join(ACCEPTANCE_DIR, entry.file);
  const args = ["--test", "--test-timeout=600000"];
  if (suite !== "all") {
    args.push(`--test-name-pattern=\\[${suite.toUpperCase()}\\]`);
  }
  args.push(filePath);

  const env = {
    ...createTestEnvironment(),
    USE_SQLITE: "true",
  };
  if (process.env.REQUIRE_CANVA_ASSETS !== undefined) {
    env.REQUIRE_CANVA_ASSETS = process.env.REQUIRE_CANVA_ASSETS;
  }
  if (process.env.RUN_DASHBOARD_BUILD !== undefined) {
    env.RUN_DASHBOARD_BUILD = process.env.RUN_DASHBOARD_BUILD;
  }

  const startMs = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT_DIR,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stdout += text;
      if (streamOutput) process.stdout.write(text);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      if (streamOutput) process.stderr.write(text);
    });

    child.on("close", (code) => {
      const durationMs = Date.now() - startMs;
      const counts = parseTapCounts(stdout);
      const canvaPending = extractCanvaPending(stdout);
      const exitCode = code ?? 1;

      resolve({
        tier: entry.tier,
        name: entry.name,
        file: entry.file,
        exitCode,
        passed: exitCode === 0 && counts.fail === 0,
        ...counts,
        canvaPendingCount: canvaPending.length,
        durationMs,
        stdout,
        stderr,
      });
    });
  });
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[run_acceptance] ${err.message}`);
    process.exit(2);
    return;
  }

  const selectedTiers =
    opts.tier === "all"
      ? [TIER_FILES[1], TIER_FILES[2], TIER_FILES[3], TIER_FILES[4]]
      : [TIER_FILES[Number(opts.tier)]];

  const results = [];
  for (const entry of selectedTiers) {
    if (!opts.json) {
      console.log(`\n=== Running ${entry.name} (suite=${opts.suite}) ===`);
    }
    const r = await runTier(entry, opts.suite, !opts.json);
    results.push(r);
  }

  const totals = results.reduce(
    (acc, r) => {
      acc.tests += r.tests;
      acc.pass += r.pass;
      acc.fail += r.fail;
      acc.skipped += r.skipped;
      acc.canvaPending += r.canvaPendingCount;
      acc.durationMs += r.durationMs;
      return acc;
    },
    { tests: 0, pass: 0, fail: 0, skipped: 0, canvaPending: 0, durationMs: 0 },
  );

  const allPassed = results.every((r) => r.passed);

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          suite: opts.suite,
          tier: opts.tier,
          allPassed,
          totals,
          tiers: results.map((r) => ({
            tier: r.tier,
            name: r.name,
            file: r.file,
            exitCode: r.exitCode,
            passed: r.passed,
            tests: r.tests,
            pass: r.pass,
            fail: r.fail,
            skipped: r.skipped,
            canvaPendingCount: r.canvaPendingCount,
            durationMs: r.durationMs,
          })),
        },
        null,
        2,
      ),
    );
  } else {
    console.log("\n=== E2E Acceptance Summary ===");
    for (const r of results) {
      const statusLabel = r.passed ? "PASS" : "FAIL";
      console.log(
        `Tier ${r.tier} [${statusLabel}] pass=${r.pass} fail=${r.fail} skipped=${r.skipped} (canvaPending=${r.canvaPendingCount}) ${(r.durationMs / 1000).toFixed(2)}s`,
      );
    }
    console.log(
      `Total: tests=${totals.tests} pass=${totals.pass} fail=${totals.fail} skipped=${totals.skipped} canvaPending=${totals.canvaPending} ${(totals.durationMs / 1000).toFixed(2)}s`,
    );
  }

  process.exit(allPassed ? 0 : 1);
}

main();
