const { clearTransitionTimers } = require("./autoplayUtils");

module.exports = {
  name: "playerDestroy",
  execute(manager, player) {
    if (!player) return;
    clearTransitionTimers(player);
    manager.cleanupGuildState?.(player.guildId);
  },
};
