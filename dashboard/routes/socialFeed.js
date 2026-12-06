"use strict";

const express = require("express");
const redisManager = require("../../src/managers/redisManager");

const FEED_CACHE_KEY = "social:feed:posts";
const DEFAULT_FEED_AVATAR = "/assets/Naura_Expression/Happy.png";

module.exports = (client) => {
  const router = express.Router();
  const feedLikes = new Map();

  router.get("/api/feed", async (req, res) => {
    try {
      if (redisManager.isReady) {
        const cached = await redisManager.getCache(FEED_CACHE_KEY);
        if (cached) {
          const parsed =
            typeof cached === "string" ? JSON.parse(cached) : cached;
          if (Array.isArray(parsed)) {
            return res.json(parsed);
          }
        }
      }

      const EconomyEventOutbox = require("../../src/models/EconomyEventOutbox");
      const events = await EconomyEventOutbox.findAll({
        order: [["createdAt", "DESC"]],
        limit: 10,
      }).catch(() => []);

      const posts = events.map((ev) => {
        const payload =
          typeof ev.payload === "string"
            ? (() => {
                try {
                  return JSON.parse(ev.payload);
                } catch (_) {
                  return {};
                }
              })()
            : ev.payload || {};
        const postId = String(ev.eventId);
        return {
          id: postId,
          author: payload.author || "Naura Hoshino",
          handle: payload.handle || "@naura_hoshino",
          avatar: DEFAULT_FEED_AVATAR,
          content:
            payload.summary ||
            payload.message ||
            payload.type ||
            "Aktivitas ekonomi tercatat.",
          likes: feedLikes.get(postId)?.size || 0,
          timestamp: ev.createdAt
            ? new Date(ev.createdAt).toISOString()
            : new Date().toISOString(),
          tag: payload.category || "System Event",
        };
      });

      return res.json(posts);
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });

  router.post("/api/feed/:id/like", async (req, res) => {
    try {
      const postId = String(req.params.id);
      const userId = req.user?.id || req.ip || "guest_feed";
      if (!feedLikes.has(postId)) {
        feedLikes.set(postId, new Set());
      }
      const userSet = feedLikes.get(postId);
      let liked = false;
      if (userSet.has(userId)) {
        userSet.delete(userId);
      } else {
        userSet.add(userId);
        liked = true;
      }
      return res.json({ success: true, liked, newLikes: userSet.size });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  });

  return router;
};
