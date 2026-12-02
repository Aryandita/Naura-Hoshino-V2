"use strict";

const dns = require("node:dns");
const ipaddr = require("ipaddr.js");

function isPublicAddress(address) {
  try {
    let ip = ipaddr.parse(address);
    if (ip.kind() === "ipv6" && ip.isIPv4MappedAddress())
      ip = ip.toIPv4Address();
    if (ip.range() !== "unicast") return false;
    // Hanya alamat IPv6 global unicast; menolak NAT64 dan alamat khusus lain.
    return ip.kind() === "ipv4" || ip.match(ipaddr.parse("2000::"), 3);
  } catch (_) {
    return false;
  }
}

function parsePublicWebhook(value) {
  if (typeof value !== "string" || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.hash
    )
      return null;
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (ipaddr.isValid(hostname) && !isPublicAddress(hostname)) return null;
    return url;
  } catch (_) {
    return null;
  }
}

/** Resolusi dilakukan oleh koneksi itu sendiri agar alamat tidak bisa diganti setelah validasi. */
function createPublicLookup(resolve = dns.lookup) {
  return (hostname, options, callback) => {
    resolve(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) return callback(error);
      const publicAddresses = addresses.filter(({ address }) =>
        isPublicAddress(address),
      );
      if (!publicAddresses.length)
        return callback(new Error("Alamat webhook bukan alamat publik"));
      if (options?.all) return callback(null, publicAddresses);
      return callback(
        null,
        publicAddresses[0].address,
        publicAddresses[0].family,
      );
    });
  };
}

module.exports = { isPublicAddress, parsePublicWebhook, createPublicLookup };
