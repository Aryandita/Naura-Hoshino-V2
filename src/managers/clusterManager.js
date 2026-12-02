const os = require("os");
const redisManager = require("./redisManager");
/**
 * ClusterManager
 * Memusatkan semua pemanggilan lintas-shard (broadcastEval, shard fetch, dll).
 * Saat ini meng-wrap discord.js ShardingManager asli (via client.shard),
 * namun didesain agar mudah dimigrasi ke discord-hybrid-sharding.
 */
class ClusterManager {
  /**
   * Mengecek apakah instance saat ini adalah Master Shard (Shard 0)
   * Digunakan untuk tugas cron yang hanya boleh berjalan sekali (Backup, QOTD, Giveaway).
   * @param {import('discord.js').Client} client
   * @returns {boolean}
   */
  isMasterShard(client) {
    // Hybrid sharding memiliki cluster client tersendiri, tidak selalu
    // menyediakan client.shard. Hanya cluster 0 menjalankan job global.
    if (client.cluster) return client.cluster.id === 0;
    if (!client.shard) return true;
    return Boolean(client.shard.ids?.includes(0));
  }

  /**
   * Broadcast eval function ke seluruh shard
   * @param {import('discord.js').Client} client
   * @param {Function} script - Fungsi yang akan dieksekusi di setiap shard
   * @param {Object} context - Konteks opsional untuk diteruskan
   * @returns {Promise<Array<any>>}
   */
  async broadcastEval(client, script, context = {}) {
    if (!client.shard) {
      // Fallback simulasi jika bot berjalan tanpa sharding
      return [await script(client, context)];
    }
    return client.shard.broadcastEval(script, { context });
  }

  /**
   * Mengambil nilai dari property (misal: 'guilds.cache.size') dari seluruh shard
   * @param {import('discord.js').Client} client
   * @param {string} property
   * @returns {Promise<Array<any>>}
   */
  async fetchClientValues(client, property) {
    if (!client.shard) {
      const val = property
        .split(".")
        .reduce((curr, prop) => curr?.[prop], client);
      return [val];
    }
    return client.shard.fetchClientValues(property);
  }

  /**
   * Mengambil String ID dari Shard yang sedang aktif
   * @param {import('discord.js').Client} client
   * @returns {string}
   */
  getShardIds(client) {
    return client.shard?.ids?.join(",") || "0";
  }

  /**
   * Mengambil total jumlah shard
   * @param {import('discord.js').Client} client
   * @returns {number}
   */
  getTotalShards(client) {
    return client.shard?.count || 1;
  }

  /**
   * Menyiarkan statistik performa shard ke Redis secara berkala.
   * Digunakan oleh Web Dashboard untuk diagregasi.
   * @param {import('discord.js').Client} client
   */
  startStatsPublisher(client) {
    const STATS_INTERVAL = 3000;
    const statsTimer = setInterval(() => {
      if (
        !client.isReady() ||
        !redisManager.client ||
        !redisManager.client.isReady
      )
        return;

      const totalMem = os.totalmem();
      const usedMem = totalMem - os.freemem();
      const usersCount = client.guilds.cache.reduce(
        (acc, g) => acc + (g.memberCount || 0),
        0,
      );

      const stats = {
        shardId: this.getShardIds(client),
        ramUsed: (usedMem / 1024 / 1024).toFixed(2),
        ramTotal: (totalMem / 1024 / 1024).toFixed(2),
        ping: client.ws.ping,
        guilds: client.guilds.cache.size,
        users: usersCount,
        timestamp: Date.now(),
      };

      // Siarkan ke kanal Pub/Sub khusus statistik
      redisManager.publish("cluster:stats_update", stats).catch(() => {});
    }, STATS_INTERVAL);
    // Rule 1.9: timer level-modul wajib unref agar tidak menahan proses
    // saat graceful shutdown.
    if (statsTimer.unref) statsTimer.unref();
  }
}

module.exports = new ClusterManager();
