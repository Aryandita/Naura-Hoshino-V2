"use strict";

const session = require("express-session");
const defaultRedisManager = require("../../src/managers/redisManager");

/**
 * Store sesi Express berbasis RedisManager agar sesi dashboard tidak
 * bergantung pada MemoryStore di mode production dan tetap aman dengan
 * fallback in-memory bila Redis sedang tidak tersedia.
 */
class RedisSessionStore extends session.Store {
  constructor(options = {}) {
    super();
    this.redis = options.redis || defaultRedisManager;
    this.prefix = options.prefix || "naura:sess:";
    const parsedDefault = Number(options.defaultTtlSeconds);
    this.defaultTtlSeconds =
      Number.isFinite(parsedDefault) && parsedDefault > 0
        ? Math.ceil(parsedDefault)
        : 86400;
  }

  _key(sid) {
    return `${this.prefix}${sid}`;
  }

  _getTtlSeconds(sess) {
    if (sess && sess.cookie && sess.cookie.expires) {
      const expiresMs = new Date(sess.cookie.expires).getTime();
      if (Number.isFinite(expiresMs)) {
        return Math.max(1, Math.ceil((expiresMs - Date.now()) / 1000));
      }
    }
    if (
      sess &&
      sess.cookie &&
      sess.cookie.maxAge !== undefined &&
      sess.cookie.maxAge !== null
    ) {
      const maxAgeMs = Number(sess.cookie.maxAge);
      if (Number.isFinite(maxAgeMs)) {
        return Math.max(1, Math.ceil(maxAgeMs / 1000));
      }
    }
    return this.defaultTtlSeconds;
  }

  get(sid, callback) {
    this.redis
      .getCache(this._key(sid))
      .then((data) => {
        if (callback) callback(null, data || null);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  }

  set(sid, sess, callback) {
    const ttlSeconds = this._getTtlSeconds(sess);
    this.redis
      .setCache(this._key(sid), sess, ttlSeconds)
      .then(() => {
        if (callback) callback(null);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  }

  destroy(sid, callback) {
    this.redis
      .deleteCache(this._key(sid))
      .then(() => {
        if (callback) callback(null);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  }

  touch(sid, sess, callback) {
    this.set(sid, sess, callback);
  }
}

module.exports = { RedisSessionStore };
