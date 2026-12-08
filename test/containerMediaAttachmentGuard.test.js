"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { AttachmentBuilder } = require("discord.js");
const {
  collectJsFiles,
  readSource,
  parseScriptAst,
  walkAst,
} = require("./helpers/astRepoCache");
const assetsConfig = require("../src/config/ui/assets");
const { buildContainerV2 } = require("../src/utils/NauraContainerBuilder");

const ROOT_DIR = path.resolve(__dirname, "..");

const BUILDER_CALLEES = new Set([
  "buildContainerV2",
  "buildSuccessContainerV2",
  "buildErrorContainerV2",
  "buildWarningContainerV2",
  "buildLoadingContainerV2",
  "buildInteractiveHubPayload",
]);

const ATTACHMENT_PROPS = new Set([
  "bannerAttachmentName",
  "topBannerAttachmentName",
  "imageAttachment",
  "mediaAttachmentNames",
]);

const MEDIA_PROPS = new Set(["media", "mediaUrl"]);

const IMAGE_EXPRESSION_MOMENTS = new Set([
  "success",
  "error",
  "fail",
  "levelup",
  "reward",
  "achievement",
  "welcome",
  "celebrate",
  "afk",
  "idle",
  "idling",
  "away",
  "resting",
  "angry",
  "confused",
]);

function getCalleeName(callee) {
  if (!callee) return null;
  if (callee.type === "Identifier") return callee.name;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property?.type === "Identifier"
  ) {
    return callee.property.name;
  }
  return null;
}

function getPropKey(prop) {
  if (!prop || prop.type !== "Property") return null;
  if (!prop.computed && prop.key?.type === "Identifier") return prop.key.name;
  if (prop.key?.type === "Literal") return String(prop.key.value);
  return null;
}

function collectBindings(ast) {
  const bindings = new Map();
  walkAst(ast, (node) => {
    if (
      node.type === "VariableDeclarator" &&
      node.id?.type === "Identifier" &&
      node.init
    ) {
      if (!bindings.has(node.id.name)) {
        bindings.set(node.id.name, []);
      }
      bindings.get(node.id.name).push(node.init);
    }
  });
  return bindings;
}

function isNullishNode(node) {
  if (!node) return true;
  if (node.type === "Literal" && node.value == null) return true;
  if (node.type === "Identifier" && node.name === "undefined") return true;
  return false;
}

function isExternalUrlExpr(node, bindings, code, visited = new Set()) {
  if (!node) return true;
  if (isNullishNode(node)) return true;

  if (node.type === "ChainExpression") {
    return isExternalUrlExpr(node.expression, bindings, code, visited);
  }

  if (node.type === "Literal" && typeof node.value === "string") {
    return /^https?:\/\//i.test(node.value);
  }

  if (node.type === "TemplateLiteral") {
    const first = node.quasis?.[0]?.value?.cooked || "";
    return /^https?:\/\//i.test(first);
  }

  if (node.type === "ArrayExpression") {
    return node.elements.every(
      (el) => el && isExternalUrlExpr(el, bindings, code, visited),
    );
  }

  if (node.type === "ConditionalExpression") {
    return (
      isExternalUrlExpr(node.consequent, bindings, code, visited) &&
      isExternalUrlExpr(node.alternate, bindings, code, visited)
    );
  }

  if (node.type === "LogicalExpression") {
    if (node.operator === "||" || node.operator === "??") {
      if (isNullishNode(node.right)) {
        return isExternalUrlExpr(node.left, bindings, code, visited);
      }
      return (
        isExternalUrlExpr(node.left, bindings, code, visited) &&
        isExternalUrlExpr(node.right, bindings, code, visited)
      );
    }
    if (node.operator === "&&") {
      return isExternalUrlExpr(node.right, bindings, code, visited);
    }
  }

  if (node.type === "MemberExpression" && !node.computed) {
    const prop = node.property?.name;
    const objName = node.object?.type === "Identifier" ? node.object.name : "";
    if (
      (prop === "url" || prop === "image" || prop === "postLink") &&
      !/attachment/i.test(objName)
    ) {
      return true;
    }
  }

  if (node.type === "Identifier") {
    if (visited.has(node.name)) return false;
    const nextVisited = new Set(visited);
    nextVisited.add(node.name);
    const inits = bindings.get(node.name);
    if (!inits || inits.length === 0) return false;
    return inits.every((init) => {
      if (init.type === "ConditionalExpression") {
        const testText = code.slice(init.test.start, init.test.end);
        if (/validUrlRegex|https?:/i.test(testText)) return true;
      }
      return isExternalUrlExpr(init, bindings, code, nextVisited);
    });
  }

  return false;
}

function hasAdditiveFilesSpread(rhsNode, varName) {
  let found = false;
  walkAst(rhsNode, (n) => {
    if (n.type === "SpreadElement") {
      const arg = n.argument;
      if (
        arg?.type === "MemberExpression" &&
        arg.object?.type === "Identifier" &&
        arg.object.name === varName &&
        arg.property?.type === "Identifier" &&
        arg.property.name === "files"
      ) {
        found = true;
      } else if (
        arg?.type === "LogicalExpression" &&
        arg.left?.type === "MemberExpression" &&
        arg.left.object?.type === "Identifier" &&
        arg.left.object.name === varName &&
        arg.left.property?.type === "Identifier" &&
        arg.left.property.name === "files"
      ) {
        found = true;
      }
    }
  });
  return found;
}

function isSameFilesExpr(rhsNode, builderFilesNode) {
  if (!rhsNode || !builderFilesNode) return false;
  if (
    rhsNode.type === "Identifier" &&
    builderFilesNode.type === "Identifier" &&
    rhsNode.name === builderFilesNode.name
  ) {
    return true;
  }
  return false;
}

function getBuilderMediaMeta(callNode) {
  const optArg = callNode.arguments?.[0];
  if (!optArg || optArg.type !== "ObjectExpression") return null;
  let hasMediaProp = false;
  let hasBanner = false;
  let hasExpressionImage = false;
  let hasIconUrl = false;
  let filesValueNode = null;

  for (const prop of optArg.properties) {
    const key = getPropKey(prop);
    if (!key) continue;
    if (ATTACHMENT_PROPS.has(key) || MEDIA_PROPS.has(key)) {
      hasMediaProp = true;
    }
    if (key === "withBanner") {
      if (!(prop.value?.type === "Literal" && prop.value.value === false)) {
        hasBanner = true;
      }
    }
    if (key === "iconURL") {
      if (!isNullishNode(prop.value)) {
        hasIconUrl = true;
      }
    }
    if (key === "files") {
      filesValueNode = prop.value;
    }
    if (key === "expression") {
      if (
        prop.value?.type === "Literal" &&
        typeof prop.value.value === "string"
      ) {
        if (
          IMAGE_EXPRESSION_MOMENTS.has(prop.value.value.trim().toLowerCase())
        ) {
          hasExpressionImage = true;
        }
      } else {
        hasExpressionImage = true;
      }
    }
  }

  const attachesExpressionImg = hasExpressionImage && !hasIconUrl;
  if (!hasMediaProp && !hasBanner && !attachesExpressionImg) {
    return null;
  }

  return {
    filesValueNode,
    attachesExpressionImg,
  };
}

function scanBuilderGuardrails() {
  const files = [
    ...collectJsFiles(path.join(ROOT_DIR, "src")),
    ...collectJsFiles(path.join(ROOT_DIR, "plugin")),
  ];

  const missingFilesProp = [];
  const forbiddenImageUrlProp = [];
  const postBuildOverrides = [];

  for (const filePath of files) {
    const rel = path.relative(ROOT_DIR, filePath).replace(/\\/g, "/");
    const code = readSource(filePath);
    const ast = parseScriptAst(filePath);

    const bindings = collectBindings(ast);

    function scanScope(rootNode) {
      const localMediaVars = new Map();

      function visit(node) {
        if (!node || typeof node !== "object") return;
        if (
          node !== rootNode &&
          (node.type === "FunctionDeclaration" ||
            node.type === "FunctionExpression" ||
            node.type === "ArrowFunctionExpression")
        ) {
          scanScope(node);
          return;
        }

        if (
          node.type === "VariableDeclarator" &&
          node.id?.type === "Identifier" &&
          node.init
        ) {
          const initCall =
            node.init.type === "AwaitExpression"
              ? node.init.argument
              : node.init;
          if (
            initCall?.type === "CallExpression" &&
            BUILDER_CALLEES.has(getCalleeName(initCall.callee))
          ) {
            const meta = getBuilderMediaMeta(initCall);
            if (meta) {
              localMediaVars.set(node.id.name, meta);
            }
          }
        }

        if (node.type === "CallExpression") {
          const calleeName = getCalleeName(node.callee);
          if (BUILDER_CALLEES.has(calleeName)) {
            const optArg = node.arguments?.[0];
            if (optArg && optArg.type === "ObjectExpression") {
              const propMap = new Map();
              let hasSpread = false;
              for (const p of optArg.properties) {
                if (p.type === "SpreadElement") {
                  hasSpread = true;
                } else if (p.type === "Property") {
                  const k = getPropKey(p);
                  if (k) propMap.set(k, p);
                }
              }

              if (propMap.has("imageURL")) {
                forbiddenImageUrlProp.push(
                  `${rel}:${propMap.get("imageURL").loc.start.line} (${calleeName})`,
                );
              }

              const hasFiles = propMap.has("files") || hasSpread;
              if (!hasFiles) {
                for (const propKey of ATTACHMENT_PROPS) {
                  if (!propMap.has(propKey)) continue;
                  const valNode = propMap.get(propKey).value;
                  if (!isExternalUrlExpr(valNode, bindings, code)) {
                    missingFilesProp.push(
                      `${rel}:${node.loc.start.line} (${calleeName} -> ${propKey})`,
                    );
                  }
                }

                for (const propKey of MEDIA_PROPS) {
                  if (!propMap.has(propKey)) continue;
                  const valNode = propMap.get(propKey).value;
                  if (!isExternalUrlExpr(valNode, bindings, code)) {
                    missingFilesProp.push(
                      `${rel}:${node.loc.start.line} (${calleeName} -> ${propKey})`,
                    );
                  }
                }
              }
            }
          }
        }

        if (
          node.type === "AssignmentExpression" &&
          node.left?.type === "MemberExpression" &&
          !node.left.computed &&
          node.left.object?.type === "Identifier" &&
          localMediaVars.has(node.left.object.name) &&
          node.left.property?.type === "Identifier" &&
          node.left.property.name === "files"
        ) {
          const varName = node.left.object.name;
          const meta = localMediaVars.get(varName);
          if (
            !hasAdditiveFilesSpread(node.right, varName) &&
            (meta.attachesExpressionImg ||
              !isSameFilesExpr(node.right, meta.filesValueNode))
          ) {
            postBuildOverrides.push(
              `${rel}:${node.loc.start.line} (${varName}.files = ...)`,
            );
          }
        }

        if (node.type === "ObjectExpression") {
          let spreadVar = null;
          let filesProp = null;
          for (const p of node.properties) {
            if (
              p.type === "SpreadElement" &&
              p.argument?.type === "Identifier" &&
              localMediaVars.has(p.argument.name)
            ) {
              spreadVar = p.argument.name;
            } else if (p.type === "Property" && getPropKey(p) === "files") {
              filesProp = p;
            }
          }
          if (spreadVar && filesProp) {
            const meta = localMediaVars.get(spreadVar);
            if (
              !hasAdditiveFilesSpread(filesProp.value, spreadVar) &&
              (meta.attachesExpressionImg ||
                !isSameFilesExpr(filesProp.value, meta.filesValueNode))
            ) {
              postBuildOverrides.push(
                `${rel}:${filesProp.loc.start.line} ({ ...${spreadVar}, files: ... })`,
              );
            }
          }
        }

        for (const key of Object.keys(node)) {
          if (
            key === "type" ||
            key === "start" ||
            key === "end" ||
            key === "loc" ||
            key === "range"
          ) {
            continue;
          }
          const val = node[key];
          if (Array.isArray(val)) {
            for (const item of val) visit(item);
          } else if (val && typeof val.type === "string") {
            visit(val);
          }
        }
      }

      visit(rootNode);
    }

    scanScope(ast);
  }

  return { missingFilesProp, forbiddenImageUrlProp, postBuildOverrides };
}

describe("Container V2 Media & Attachment Guardrail", () => {
  it("seluruh pemanggilan buildContainerV2* yang menyertakan lampiran lokal wajib meneruskan files", () => {
    const { missingFilesProp, forbiddenImageUrlProp, postBuildOverrides } =
      scanBuilderGuardrails();

    assert.deepEqual(
      forbiddenImageUrlProp,
      [],
      `Ditemukan properti terlarang imageURL pada buildContainerV2*:\n${forbiddenImageUrlProp.join("\n")}`,
    );
    assert.deepEqual(
      missingFilesProp,
      [],
      `Ditemukan buildContainerV2* dengan lampiran media/banner tanpa array files:\n${missingFilesProp.join("\n")}`,
    );
    assert.deepEqual(
      postBuildOverrides,
      [],
      `Ditemukan override payload.files pasca-build pada container bermedia/ekspresi:\n${postBuildOverrides.join("\n")}`,
    );
  });

  it("seluruh path aset pada src/config/ui/assets.js benar-benar ada di disk", () => {
    const groups = [
      ["banners", assetsConfig.banners],
      ["characters", assetsConfig.characters],
      ["backgrounds", assetsConfig.backgrounds],
      ["survivalBackgrounds", assetsConfig.survivalBackgrounds],
    ];
    const missing = [];
    for (const [groupName, map] of groups) {
      assert.ok(
        map && typeof map === "object",
        `${groupName} harus berupa objek`,
      );
      for (const [key, relPath] of Object.entries(map)) {
        const abs = path.resolve(ROOT_DIR, relPath);
        if (!fs.existsSync(abs)) {
          missing.push(`${groupName}.${key} -> ${relPath}`);
        }
      }
    }
    assert.deepEqual(
      missing,
      [],
      `Path aset hilang di disk:\n${missing.join("\n")}`,
    );
  });

  it("buildContainerV2 aman menerima AttachmentBuilder pada bannerAttachmentName (resolveMediaUrl hardened)", () => {
    const fakeAtt = new AttachmentBuilder(Buffer.from("png"), {
      name: "test-card.png",
    });
    const payload = buildContainerV2({
      title: "Uji AttachmentBuilder",
      description: "Verifikasi resolveMediaUrl",
      bannerAttachmentName: fakeAtt,
      files: [fakeAtt],
    });
    assert.ok(JSON.stringify(payload).includes("attachment://test-card.png"));
  });
});
