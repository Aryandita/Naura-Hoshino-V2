"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const rootDir = path.resolve(__dirname, "..");
const systemVariable =
  /^(path|pathext|systemroot|windir|comspec|tmp|temp|tmpdir|lang|lc_all|tz|ci)$/i;
const testFiles = ["src", "dashboard", "test", "tests"]
  .filter((dir) => fs.existsSync(path.join(rootDir, dir)))
  .map((dir) => `${dir}/**/*.test.js`);

function createTestEnvironment(parent = process.env) {
  return {
    ...Object.fromEntries(
      Object.entries(parent).filter(([name]) => systemVariable.test(name)),
    ),
    NODE_ENV: "test",
    NAURA_ISOLATED_TESTS: "1",
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const useDefaultFiles = args[0] === "--all" || args.length === 0;
  if (args[0] === "--all") args.shift();
  const defaultArgs = [
    "--test-timeout=60000",
    `--test-concurrency=${Math.min(4, os.availableParallelism())}`,
  ];
  const result = spawnSync(
    process.execPath,
    ["--test", ...defaultArgs, ...args, ...(useDefaultFiles ? testFiles : [])],
    {
      cwd: path.resolve(__dirname, ".."),
      env: createTestEnvironment(),
      stdio: "inherit",
    },
  );
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}

module.exports = { createTestEnvironment };
