"use strict";

/**
 * @namespace: src/services/webhookDispatcher.js
 * @type: Service / Webhook Integration
 * @description: Layanan pengiriman event bot ke webhook pihak ketiga (Zapier, Make, Discord webhook, Custom API)
 */

const { logger } = require("../managers/logger");
const http = require("node:http");
const https = require("node:https");
const {
  parsePublicWebhook,
  createPublicLookup,
} = require("../utils/publicWebhook");

const EVENT_TYPES = {
  MEMBER_LEVEL_UP: "member.level_up",
  TICKET_CREATED: "ticket.created",
  LARGE_TRANSACTION: "economy.large_transaction",
  SEASON_TIER_CLAIMED: "season.tier_claimed",
  WORLD_BOSS_DEFEATED: "world_boss.defeated",
};

class WebhookDispatcher {
  /**
   * Kirim event payload ke endpoint eksternal secara non-blocking
   * @param {string} webhookUrl
   * @param {string} eventType
   * @param {object} payload
   * @returns {Promise<boolean>}
   */
  async dispatch(webhookUrl, eventType, payload = {}) {
    const url = parsePublicWebhook(webhookUrl);
    if (!url) return false;

    const body = {
      event: eventType,
      timestamp: new Date().toISOString(),
      source: "Naura Hoshino V2 Ecosystem",
      data: payload,
    };

    try {
      return await new Promise((resolve, reject) => {
        const transport = url.protocol === "https:" ? https : http;
        const request = transport.request(
          url,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "User-Agent": "Naura-Hoshino-WebhookDispatcher/2.1.0",
            },
            lookup: createPublicLookup(),
            agent: false,
            signal: AbortSignal.timeout(4000),
          },
          (response) => {
            response.resume();
            resolve(response.statusCode >= 200 && response.statusCode < 300);
          },
        );
        request.on("error", reject);
        request.end(JSON.stringify(body));
      });
    } catch (err) {
      logger.warn(
        `[WebhookDispatcher] Gagal mengirim event '${eventType}' ke webhook: ${err.message}`,
      );
      return false;
    }
  }
}

module.exports = new WebhookDispatcher();
module.exports.EVENT_TYPES = EVENT_TYPES;
