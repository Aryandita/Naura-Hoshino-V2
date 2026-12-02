const { logger } = require("../../managers/logger");
const {
  lavalinkClusterManager,
} = require("../../managers/lavalinkClusterManager");
const {
  extractHttpStatusCode,
  isUpstreamGatewayError,
} = require("../../managers/lavalink/circuitBreaker");

const GATEWAY_LOG_COOLDOWN_MS = 60000;
const lastGatewayWarnByNode = new Map();

function hasHealthyPeerNode(manager, failingNodeName) {
  const nodes = manager?.poru?.nodes;
  if (!nodes || typeof nodes.values !== "function") return false;
  for (const candidate of nodes.values()) {
    if (!candidate || candidate.name === failingNodeName) continue;
    const connected = Boolean(candidate.isConnected ?? candidate.connected);
    if (connected && !lavalinkClusterManager.isNodeQuarantined(candidate.name)) {
      return true;
    }
  }
  return false;
}

module.exports = {
  async execute(manager, node, error) {
    const nodeName = node?.name || "Unknown";
    const errorMessage = error?.message || error || "Unknown error";

    if (isUpstreamGatewayError(error)) {
      const status = extractHttpStatusCode(error);
      lavalinkClusterManager.recordNodeError(nodeName, error);

      if (node?.reconnectAttempt && hasHealthyPeerNode(manager, nodeName)) {
        clearTimeout(node.reconnectAttempt);
        node.reconnectAttempt = null;
      }

      const now = Date.now();
      const lastWarn = lastGatewayWarnByNode.get(nodeName) || 0;
      if (now - lastWarn >= GATEWAY_LOG_COOLDOWN_MS) {
        lastGatewayWarnByNode.set(nodeName, now);
        logger.warn(
          `[Lavalink] Node "${nodeName}" menerima HTTP ${status || "502/Gateway"} dari reverse proxy upstream (${errorMessage}). Node dikarantina sementara.`,
        );
      }
      return;
    }

    if (lavalinkClusterManager.isNodeQuarantined(nodeName)) {
      logger.debug(
        `[Lavalink] Node terkarantina "${nodeName}" mengalami galat lanjutan: ${errorMessage}`,
      );
    } else {
      logger.error(
        `\x1b[41m\x1b[37m ⚠️ NODE ERROR \x1b[0m Node ${nodeName} encountered an error: ${errorMessage}`,
      );
    }

    // Rekam error pada circuit breaker untuk karantina otomatis jika frekuensi tinggi
    lavalinkClusterManager.recordNodeError(nodeName, error);
  },
};
