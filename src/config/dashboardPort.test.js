"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");

test("dashboard port follows hosting allocation and ignores legacy .env override", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-port-test-"));
  const envFile = path.join(dir, ".env");
  t.after(() => {
    fs.unlinkSync(envFile);
    fs.rmdirSync(dir);
  });
  fs.writeFileSync(
    envFile,
    "DASHBOARD_PORT=3060\nSERVER_PORT=3061\nPORT=3062\n",
  );

  const envConfig = require.resolve("./env");
  const systemEnv = Object.fromEntries(
    Object.entries(process.env).filter(([name]) =>
      /^(systemroot|windir|path)$/i.test(name),
    ),
  );
  const script = [
    "const config = require(process.argv[1]);",
    "console.log(JSON.stringify([config.DASHBOARD_PORT, process.env.SERVER_PORT, process.env.PORT]));",
  ].join(" ");
  const scenarios = [
    [{ SERVER_PORT: "3772", PORT: "10000" }, "3772"],
    [{ PORT: "10000" }, "10000"],
    [{ SERVER_PORT: "invalid", PORT: "8080" }, "8080"],
    [{ SERVER_PORT: "3772x", PORT: "65536" }, "3000"],
    [{}, "3000"],
  ];

  for (const [hostingEnv, expected] of scenarios) {
    const port = execFileSync(process.execPath, ["-e", script, envConfig], {
      cwd: dir,
      env: { ...systemEnv, ...hostingEnv },
      encoding: "utf8",
    }).trim();
    assert.deepEqual(
      JSON.parse(port),
      [
        Number(expected),
        hostingEnv.SERVER_PORT ?? null,
        hostingEnv.PORT ?? null,
      ],
      JSON.stringify(hostingEnv),
    );
  }
});
