"use strict";

const { execFileSync } = require("node:child_process");

const GIT_TOKEN_KEYS = [
  "GITHUB_TOKEN",
  "GIT_TOKEN",
  "GH_TOKEN",
  "github_token",
  "git_token",
];

function createGitAccess(defaultUrl, settings = process.env) {
  const configuredUrl = (settings.GIT_ADDRESS || defaultUrl)
    .replace(/^["']|["']$/g, "")
    .trim();
  const url = new URL(
    /^https?:\/\//i.test(configuredUrl)
      ? configuredUrl
      : `https://${configuredUrl}`,
  );
  if (url.search || url.hash) {
    throw new Error("URL remote Git tidak boleh memiliki query atau fragmen.");
  }
  const token = (GIT_TOKEN_KEYS.map((key) => settings[key]).find(Boolean) || "")
    .replace(/^["']|["']$/g, "")
    .trim();
  const username =
    !token && url.password && url.username
      ? decodeURIComponent(url.username)
      : "x-access-token";
  const password = token || decodeURIComponent(url.password || url.username);
  url.username = "";
  url.password = "";

  const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "" };
  for (const key of GIT_TOKEN_KEYS) delete gitEnv[key];
  delete gitEnv.GIT_ADDRESS;
  const remoteUrl = url.href;
  if (!password) return { remoteUrl, gitEnv, fetchEnv: gitEnv };
  if (url.protocol !== "https:") {
    throw new Error("Autentikasi Git membutuhkan URL HTTPS.");
  }

  const configIndex = Number(gitEnv.GIT_CONFIG_COUNT || 0);
  const authorization = Buffer.from(`${username}:${password}`, "utf8").toString(
    "base64",
  );
  const fetchEnv = {
    ...gitEnv,
    GIT_CONFIG_COUNT: String(configIndex + 1),
    [`GIT_CONFIG_KEY_${configIndex}`]: `http.${url.origin}${url.pathname}.extraHeader`,
    [`GIT_CONFIG_VALUE_${configIndex}`]: `Authorization: Basic ${authorization}`,
    GIT_TRACE_REDACT: "1",
  };
  return { remoteUrl, gitEnv, fetchEnv };
}

function setGitOrigin(remoteUrl, options) {
  try {
    execFileSync("git", ["remote", "set-url", "origin", remoteUrl], {
      ...options,
      stdio: "ignore",
    });
  } catch {
    execFileSync("git", ["remote", "add", "origin", remoteUrl], options);
  }
}

module.exports = { createGitAccess, setGitOrigin };
