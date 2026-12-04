const { logger } = require("../../managers/logger");
const {
  lavalinkClusterManager,
} = require("../../managers/lavalinkClusterManager");
const {
  isUpstreamGatewayError,
} = require("../../managers/lavalink/circuitBreaker");

function hasHealthyPeerNode(manager, failingNodeName) {
  const nodes = manager?.poru?.nodes;
  if (!nodes || typeof nodes.values !== "function") return false;
  for (const candidate of nodes.values()) {
    if (!candidate || candidate.name === failingNodeName) continue;
    const connected = Boolean(candidate.isConnected ?? candidate.connected);
    if (
      connected &&
      !lavalinkClusterManager.isNodeQuarantined(candidate.name)
    ) {
      return true;
    }
  }
  return false;
}

module.exports = {
  async execute(manager, node, reason) {
    const nodeName = node?.name || "Unknown";
    const reasonText =
      reason?.code ||
      reason?.reason ||
      (typeof reason === "string" ? reason : "Unknown");

    const gatewayError = isUpstreamGatewayError(reasonText);
    const alreadyQuarantined =
      lavalinkClusterManager.isNodeQuarantined(nodeName);

    if (gatewayError || alreadyQuarantined) {
      logger.warn(
        `[Lavalink] Node "${nodeName}" terputus (${reasonText}). Karantina aktif.`,
      );
    } else {
      console.warn(
        `\x1b[43m\x1b[30m ⚠️ NODE DISCONNECT \x1b[0m Node ${nodeName} disconnected. Reason: ${reasonText}`,
      );
    }

    lavalinkClusterManager.recordNodeError(node?.name, reasonText);

    if (
      (gatewayError || lavalinkClusterManager.isNodeQuarantined(nodeName)) &&
      node?.reconnectAttempt &&
      hasHealthyPeerNode(manager, nodeName)
    ) {
      clearTimeout(node.reconnectAttempt);
      node.reconnectAttempt = null;
    }

    // Migrasi otomatis seluruh player yang terikat ke node yang disconnect
    if (manager?.poru?.players) {
      const affectedPlayers = [...manager.poru.players.values()].filter(
        (p) => p.node === node || p.node?.name === node?.name,
      );

      for (const player of affectedPlayers) {
        lavalinkClusterManager
          .migratePlayer(manager.poru, player, node, reasonText)
          .catch((err) => {
            logger.error(
              `[nodeDisconnect] Gagal memigrasikan player ${player.guildId}:`,
              err,
            );
          });
      }
    }
  },
};
