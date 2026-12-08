"use strict";

const fs = require("node:fs");
const path = require("node:path");
const acorn = require("acorn");

const dirFilesCache = new Map();
const sourceCache = new Map();
const astCache = new Map();

function collectJsFiles(
  dir,
  { excludeTests = true, excludeDirs = ["node_modules", ".git"] } = {},
) {
  const resolvedDir = path.resolve(dir);
  const excludedSet = new Set(excludeDirs);
  const sortedExcludes = [...excludedSet].sort().join(",");
  const cacheKey = `${resolvedDir}::${Boolean(excludeTests)}::${sortedExcludes}`;

  if (dirFilesCache.has(cacheKey)) {
    return [...dirFilesCache.get(cacheKey)];
  }

  const out = [];
  if (fs.existsSync(resolvedDir)) {
    (function walk(currentDir) {
      for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          if (excludedSet.has(entry.name)) continue;
          walk(fullPath);
        } else if (entry.isFile() && entry.name.endsWith(".js")) {
          if (
            excludeTests &&
            (entry.name.endsWith(".test.js") || entry.name.endsWith(".spec.js"))
          ) {
            continue;
          }
          out.push(fullPath);
        }
      }
    })(resolvedDir);
    out.sort();
  }

  dirFilesCache.set(cacheKey, out);
  return [...out];
}

function readSource(filePath) {
  const resolved = path.resolve(filePath);
  if (sourceCache.has(resolved)) {
    return sourceCache.get(resolved);
  }
  const content = fs.readFileSync(resolved, "utf8");
  sourceCache.set(resolved, content);
  return content;
}

function parseScriptAst(filePath, options = {}) {
  const resolved = path.resolve(filePath);
  const parseOpts = {
    ecmaVersion: 2024,
    sourceType: "script",
    ranges: true,
    locations: true,
    ...options,
  };
  const cacheKey = `${resolved}::${parseOpts.sourceType}::${parseOpts.ecmaVersion}::${Boolean(parseOpts.ranges)}::${Boolean(parseOpts.locations)}`;
  if (astCache.has(cacheKey)) {
    return astCache.get(cacheKey);
  }
  const code = readSource(resolved);
  const ast = acorn.parse(code, parseOpts);
  astCache.set(cacheKey, ast);
  return ast;
}

function walkAst(node, visitor) {
  if (!node || typeof node !== "object") return;
  const ancestors = [];
  (function visit(cur) {
    if (!cur || typeof cur !== "object") return;
    visitor(cur, ancestors);
    ancestors.push(cur);
    for (const key of Object.keys(cur)) {
      if (
        key === "type" ||
        key === "start" ||
        key === "end" ||
        key === "loc" ||
        key === "range"
      ) {
        continue;
      }
      const val = cur[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item.type === "string") visit(item);
        }
      } else if (val && typeof val.type === "string") {
        visit(val);
      }
    }
    ancestors.pop();
  })(node);
}

function clearAstRepoCache() {
  dirFilesCache.clear();
  sourceCache.clear();
  astCache.clear();
}

module.exports = {
  collectJsFiles,
  readSource,
  parseScriptAst,
  walkAst,
  clearAstRepoCache,
};
