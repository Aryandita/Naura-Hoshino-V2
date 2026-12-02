"use strict";

const eventBus = require("../../src/core/eventBus");

const ROOM_PREFIXES = {
  guild: "guild:",
  user: "user:",
  economy: "economy:",
  survival: "survival:",
  music: "music:",
  global: "global",
};

class RealtimeBridge {
  constructor(io, client) {
    this.io = io;
    this.client = client;
    this.presenceMap = new Map();
    this._eventBusHandlers = [];
    this._setupEventBusListeners();
    this._setupSocketHandlers();
  }

  _setupEventBusListeners() {
    if (!Array.isArray(this._eventBusHandlers)) {
      this._eventBusHandlers = [];
    }
    const broadcastEvents = [
      "economy:transaction",
      "economy:transfer",
      "survival:worldboss:spawn",
      "survival:worldboss:defeated",
      "survival:territory:claimed",
      "music:track:start",
      "music:track:end",
      "system:announcement",
      "cache:invalidated",
    ];

    for (const eventName of broadcastEvents) {
      const handler = (data, options) => {
        return this._handleEventBusEvent(eventName, data, options);
      };
      this._eventBusHandlers.push([eventName, handler]);
      eventBus.on(eventName, handler);
    }
  }

  _handleEventBusEvent(eventName, data, options = {}) {
    if (eventName.startsWith("economy:")) {
      const rooms = [
        ...new Set(
          [data?.userId, data?.from, data?.to]
            .filter((id) => typeof id === "string" && id)
            .map((id) => `${ROOM_PREFIXES.user}${id}`),
        ),
      ];
      if (rooms.length)
        return this._emitPrivate(
          rooms,
          eventName,
          { ...data, timestamp: Date.now() },
          options,
        );
      return;
    }
    const room = this._resolveRoom(eventName, data);
    if (
      room &&
      (room.startsWith(ROOM_PREFIXES.user) ||
        room.startsWith(ROOM_PREFIXES.guild))
    ) {
      void this._emitPrivate([room], eventName, {
        ...data,
        timestamp: Date.now(),
      });
      return;
    }
    if (room) {
      this.io.to(room).emit(eventName, {
        ...data,
        timestamp: Date.now(),
      });
    } else {
      this.io.emit(eventName, {
        ...data,
        timestamp: Date.now(),
      });
    }
  }

  _resolveRoom(eventName, data) {
    if (eventName.startsWith("economy:")) {
      return data.userId
        ? `${ROOM_PREFIXES.user}${data.userId}`
        : ROOM_PREFIXES.economy;
    }
    if (eventName.startsWith("survival:")) {
      if (data.guildId) return `${ROOM_PREFIXES.guild}${data.guildId}`;
      return ROOM_PREFIXES.survival;
    }
    if (eventName.startsWith("music:")) {
      return data.guildId ? `${ROOM_PREFIXES.guild}${data.guildId}` : null;
    }
    return null;
  }

  _setupSocketHandlers() {
    this.io.on("connection", (socket) => {
      const user = socket.request?.session?.passport?.user;
      const userId = typeof user?.id === "string" ? user.id : null;
      const guildIds = Array.isArray(user?.guilds)
        ? user.guilds
            .map((guild) => guild?.id)
            .filter((id) => typeof id === "string")
        : [];
      const generations = new Map();
      const joinIfAllowed = async (room) => {
        const generation = generations.get(room) || 0;
        const allowed = await this._canSubscribe(socket, room);
        if (
          !allowed ||
          socket.connected === false ||
          (generations.get(room) || 0) !== generation
        )
          return false;
        socket.join(room);
        return true;
      };

      if (userId) {
        socket.join(`${ROOM_PREFIXES.user}${userId}`);
        this._updatePresence(userId, socket.id, true);
      }

      void (async () => {
        for (const guildId of guildIds) {
          const room = `${ROOM_PREFIXES.guild}${guildId}`;
          await joinIfAllowed(room);
        }
      })();

      socket.join(ROOM_PREFIXES.global);

      socket.on("subscribe", async (rooms) => {
        const allowedRooms = [];
        for (const room of Array.isArray(rooms) ? rooms : []) {
          if (await joinIfAllowed(room)) allowedRooms.push(room);
        }
        socket.emit("subscribed", { rooms: allowedRooms });
      });

      socket.on("unsubscribe", (rooms) => {
        const roomList = Array.isArray(rooms) ? rooms : [rooms];
        for (const room of roomList) {
          generations.set(room, (generations.get(room) || 0) + 1);
          socket.leave(room);
        }
        socket.emit("unsubscribed", { rooms: roomList });
      });

      socket.on("presence:update", (status) => {
        if (userId) {
          this._updatePresence(userId, socket.id, true, status);
        }
      });

      socket.on("disconnect", () => {
        if (userId) {
          this._updatePresence(userId, socket.id, false);
        }
      });
    });
  }

  async _canSubscribe(socket, room) {
    if (typeof room !== "string") return false;
    if (room === ROOM_PREFIXES.global) return true;
    if (room === ROOM_PREFIXES.economy) return true;
    if (room === ROOM_PREFIXES.survival) return true;

    if (!(await this._refreshSession(socket))) return false;
    const user = socket.request?.session?.passport?.user;
    const userId = typeof user?.id === "string" ? user.id : null;
    if (room.startsWith(ROOM_PREFIXES.user)) {
      return Boolean(userId && room === `${ROOM_PREFIXES.user}${userId}`);
    }

    if (room.startsWith(ROOM_PREFIXES.guild)) {
      const guildId = room.slice(ROOM_PREFIXES.guild.length);
      if (
        !userId ||
        !Array.isArray(user.guilds) ||
        !user.guilds.some((guild) => guild?.id === guildId)
      )
        return false;
      const guild = this.client?.guilds?.cache?.get(guildId);
      if (!guild) return false;
      try {
        return Boolean(
          await guild.members.fetch({ user: userId, force: true }),
        );
      } catch (_) {
        return false;
      }
    }

    return false;
  }

  async _refreshSession(socket) {
    const session = socket.request?.session;
    if (typeof session?.reload !== "function") return false;
    return new Promise((resolve) => {
      try {
        session.reload((error) => resolve(!error));
      } catch (_) {
        resolve(false);
      }
    });
  }

  async _emitPrivate(rooms, eventName, data, options = {}) {
    try {
      const sockets = await this.io.in(rooms).fetchSockets();
      for (const socket of sockets) {
        for (const room of rooms) {
          if (
            socket.rooms.has(room) &&
            (await this._canSubscribe(socket, room)) &&
            socket.connected !== false &&
            socket.rooms.has(room)
          ) {
            socket.emit(eventName, data);
            break;
          }
        }
      }
    } catch (error) {
      if (options.strict) throw error;
      // Gagal memverifikasi sesi atau membership harus menolak pengiriman.
    }
  }

  _updatePresence(userId, socketId, online, status = "online") {
    if (online) {
      this.presenceMap.set(userId, {
        socketId,
        status,
        lastSeen: Date.now(),
      });
      this.io.to(`${ROOM_PREFIXES.user}${userId}`).emit("presence:self", {
        status,
        lastSeen: Date.now(),
      });
    } else {
      this.presenceMap.delete(userId);
    }
  }

  getPresence(userId) {
    return this.presenceMap.get(userId) || null;
  }

  getOnlineUsers() {
    return Array.from(this.presenceMap.keys());
  }

  emitToUser(userId, event, data) {
    return this._emitPrivate([`${ROOM_PREFIXES.user}${userId}`], event, data);
  }

  emitToGuild(guildId, event, data) {
    return this._emitPrivate([`${ROOM_PREFIXES.guild}${guildId}`], event, data);
  }

  broadcastGlobal(event, data) {
    this.io.emit(event, data);
  }

  invalidateCache(key, reason) {
    this.io.emit("cache:invalidated", { key, reason, timestamp: Date.now() });
  }

  destroy() {
    if (Array.isArray(this._eventBusHandlers)) {
      for (const [eventName, handler] of this._eventBusHandlers) {
        eventBus.removeListener(eventName, handler);
      }
      this._eventBusHandlers = [];
    }
    this.presenceMap?.clear();
  }
}

module.exports = RealtimeBridge;
