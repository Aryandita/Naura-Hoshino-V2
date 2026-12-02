const { Events } = require("discord.js");
const { logger } = require("../managers/logger");
const fs = require("fs");
const path = require("path");
const { isPrologueStagingMode } = require("../config/prologueStagingIsolation");

const STAGING_ALLOWED_READY_HANDLERS = new Set(["presenceRotation.js"]);

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    const stagingMode = isPrologueStagingMode();
    logger.system(
      `Naura Hoshino Online! Terhubung sebagai ${client.user.tag}${stagingMode ? " [PROLOGUE STAGING]" : ""}`,
    );

    // Load and execute all ready handlers dynamically
    const handlersPath = path.join(__dirname, "ready");
    if (fs.existsSync(handlersPath)) {
      const handlerFiles = fs
        .readdirSync(handlersPath)
        .filter((file) => {
          if (!file.endsWith(".js") || file.endsWith(".test.js")) return false;
          if (stagingMode) return STAGING_ALLOWED_READY_HANDLERS.has(file);
          return true;
        });
      for (const file of handlerFiles) {
        try {
          const handler = require(path.join(handlersPath, file));
          if (handler.execute) {
            handler.execute(client);
          }
        } catch (error) {
          logger.error(
            `[READY HANDLER ERROR] Failed to load/execute ${file}:`,
            error,
          );
        }
      }
    }
  },
};
