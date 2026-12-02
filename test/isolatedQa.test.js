"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createTestEnvironment } = require("../scripts/run-isolated-tests");

test("isolated QA forwards system variables and discards app configuration", () => {
  assert.deepEqual(
    createTestEnvironment({
      Path: "test-path",
      CI: "true",
      NODE_ENV: "production",
      DATABASE_URL: "fixture-database",
      REDIS_URL: "fixture-redis",
      NODE_OPTIONS: "fixture-node-options",
    }),
    {
      Path: "test-path",
      CI: "true",
      NODE_ENV: "test",
      NAURA_ISOLATED_TESTS: "1",
    },
  );
});

test("isolated QA ignores dotenv and uses an in-memory SQLite database", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "naura-qa-test-"));
  const envFile = path.join(cwd, ".env");
  try {
    fs.writeFileSync(envFile, "REDIS_URL=redis://fixture.invalid:6379\n");
    const configPath = require.resolve("../src/config/env");
    const databasePath = require.resolve("../src/config/database");
    const result = execFileSync(
      process.execPath,
      [
        "-e",
        `const env = require(${JSON.stringify(configPath)});
        const { sequelize } = require(${JSON.stringify(databasePath)});
        console.log(JSON.stringify({
          redis: env.REDIS_URL ?? "",
          dialect: sequelize.getDialect(),
          storage: sequelize.options.storage,
        }));`,
      ],
      {
        cwd,
        encoding: "utf8",
        env: createTestEnvironment({ SystemRoot: process.env.SystemRoot }),
      },
    );
    assert.deepEqual(JSON.parse(result.trim().split("\n").at(-1)), {
      redis: "",
      dialect: "sqlite",
      storage: ":memory:",
    });
    assert.deepEqual(fs.readdirSync(cwd), [".env"]);
  } finally {
    fs.unlinkSync(envFile);
    fs.rmdirSync(cwd);
  }
});
