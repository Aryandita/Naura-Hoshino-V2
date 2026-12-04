(function () {
  "use strict";

  const moderatorPaths = new Set([
    "/automod",
    "/settings",
    "/welcomer",
    "/automations",
    "/moderation/tickets",
  ]);
  const ownerPaths = new Set(["/admin", "/owner", "/overview", "/topology"]);

  function initialize() {
    const groups = document.querySelectorAll("[data-dashboard-role]");
    const links = Array.from(document.querySelectorAll("a[href]")).flatMap(
      (link) => {
        const url = new URL(link.href, location.href);
        if (url.origin !== location.origin) return [];
        const route = url.pathname.toLowerCase().replace(/\/+$/, "");
        const role = moderatorPaths.has(route)
          ? "moderator"
          : ownerPaths.has(route)
            ? "owner"
            : null;
        if (!role) return [];
        const originalDisplay = link.style.display;
        link.style.display = "none";
        return [{ link, url, role, originalDisplay }];
      },
    );
    if (!links.length && !groups.length) return;

    const current = new URL(location.href);
    const route = current.pathname.toLowerCase().replace(/\/+$/, "");
    const accessUrl = new URL("/auth/dashboard-access", current);
    if (moderatorPaths.has(route) && current.searchParams.has("guildId")) {
      accessUrl.searchParams.set(
        "guildId",
        current.searchParams.get("guildId"),
      );
    }
    fetch(accessUrl, { credentials: "same-origin", cache: "no-store" })
      .then((response) => (response.ok ? response.json() : {}))
      .then(({ guildId, owner }) => {
        const access = {
          moderator: typeof guildId === "string" && /^\d{17,20}$/.test(guildId),
          owner: owner === true,
        };
        for (const { link, url, role, originalDisplay } of links) {
          if (!access[role]) continue;
          if (role === "moderator" && !url.searchParams.has("guildId")) {
            url.searchParams.set("guildId", guildId);
            link.href = url.pathname + url.search + url.hash;
          }
          link.style.display = originalDisplay;
        }
        for (const group of groups)
          group.hidden = !access[group.dataset.dashboardRole];
      })
      .catch(() => {});
  }

  if (typeof window !== "undefined") {
    window.__nauraRefreshAccessNav = initialize;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
