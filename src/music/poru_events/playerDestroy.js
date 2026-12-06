const { clearTransitionTimers } = require("./autoplayUtils");

module.exports = {
  name: "playerDestroy",
  execute(manager, player) {
    if (!player) return;
    player.destroyed = true;
    if (player.standbyTimeout) {
      clearTimeout(player.standbyTimeout);
      player.standbyTimeout = null;
    }
    if (player._socketReconnectTimer) {
      clearTimeout(player._socketReconnectTimer);
      player._socketReconnectTimer = null;
    }
    if (player._voiceKickReconnectTimer) {
      clearTimeout(player._voiceKickReconnectTimer);
      player._voiceKickReconnectTimer = null;
    }
    clearTransitionTimers(player);
    manager.cleanupGuildState?.(player.guildId);
  },
};
