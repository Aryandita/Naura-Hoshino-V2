"use strict";

const fs = require("fs");
const path = require("path");
const { isPrologueStagingMode } = require("../config/prologueStagingIsolation");

const STAGING_ALLOWED_EVENT_FILES = new Set([
  "ready.js",
  "interactionCreate.js",
]);

function loadEvents(client, eventsPath) {
  if (!fs.existsSync(eventsPath)) return 0;

  const stagingMode = isPrologueStagingMode();
  const eventFiles = fs
    .readdirSync(eventsPath, { recursive: true })
    .filter((file) => {
      if (typeof file !== "string" || !file.endsWith(".js")) return false;
      if (file.endsWith(".test.js") || file.endsWith(".spec.js")) return false;
      if (stagingMode) {
        return STAGING_ALLOWED_EVENT_FILES.has(file.replace(/\\/g, "/"));
      }
      return true;
    });

  let loaded = 0;

  for (const relPath of eventFiles) {
    const fullPath = path.join(eventsPath, relPath);
    const event = require(fullPath);
    const eventName = path.basename(relPath, ".js");

    if (typeof event === "function") {
      client.on(eventName, (...args) => event(client, ...args));
      loaded += 1;
    } else if (event.name) {
      const handler = (...args) => event.execute(...args, client);
      if (event.once) client.once(event.name, handler);
      else client.on(event.name, handler);
      loaded += 1;
    }
  }

  return loaded;
}

module.exports = { loadEvents };
