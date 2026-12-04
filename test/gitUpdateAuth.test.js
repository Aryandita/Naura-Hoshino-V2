"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createGitAccess, setGitOrigin } = require("../src/config/gitUpdate");

test("Git stores a clean origin and uses scoped credentials only for fetch", (t) => {
  const tempRoot = path.resolve(tmpdir());
  const cwd = mkdtempSync(path.join(tempRoot, "naura-git-auth-"));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(cwd)), tempRoot);
    rmSync(cwd, { recursive: true, force: true });
  });

  const repo = new URL("https://git.example.invalid/naura/project.git");
  repo.username = "legacy-user";
  repo.password = "fixture-password";
  const { remoteUrl, gitEnv, fetchEnv } = createGitAccess(repo.href, {});
  const expectedUrl = "https://git.example.invalid/naura/project.git";
  assert.equal(remoteUrl, expectedUrl);
  const git = (args, env = gitEnv) =>
    execFileSync("git", args, {
      cwd,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();

  git(["init", "-q"]);
  setGitOrigin("https://git.example.invalid/naura/old.git", {
    cwd,
    env: gitEnv,
  });
  setGitOrigin(remoteUrl, { cwd, env: gitEnv });
  assert.equal(
    git(["config", "--local", "--get", "remote.origin.url"]),
    expectedUrl,
  );
  assert.throws(() =>
    git(
      ["config", "--local", "--get-urlmatch", "http.extraHeader", expectedUrl],
      fetchEnv,
    ),
  );
  assert.equal(
    git(
      ["config", "--get-urlmatch", "http.extraHeader", expectedUrl],
      fetchEnv,
    ),
    "Authorization: Basic " +
      Buffer.from("legacy-user:fixture-password").toString("base64"),
  );
  assert.throws(() =>
    git(
      [
        "config",
        "--get-urlmatch",
        "http.extraHeader",
        "https://git.example.invalid/other.git",
      ],
      fetchEnv,
    ),
  );
});

test("hosting token aliases use HTTPS and public origins work without credentials", () => {
  const publicGit = createGitAccess(
    "git.example.invalid/naura/project.git",
    {},
  );
  assert.equal(publicGit.fetchEnv, publicGit.gitEnv);
  assert.equal(
    publicGit.remoteUrl,
    "https://git.example.invalid/naura/project.git",
  );

  const privateGit = createGitAccess(publicGit.remoteUrl, {
    GIT_TOKEN: "fixture-pat",
  });
  const configIndex = Number(privateGit.fetchEnv.GIT_CONFIG_COUNT) - 1;
  assert.equal(
    privateGit.fetchEnv[`GIT_CONFIG_VALUE_${configIndex}`],
    "Authorization: Basic " +
      Buffer.from("x-access-token:fixture-pat").toString("base64"),
  );
  assert.throws(
    () =>
      createGitAccess("http://git.example.invalid/project.git", {
        GIT_TOKEN: "fixture-pat",
      }),
    /HTTPS/,
  );
});
