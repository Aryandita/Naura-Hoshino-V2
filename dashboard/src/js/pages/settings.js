(function () {
  "use strict";

  const guildId = new URLSearchParams(location.search).get("guildId");
  const form = document.getElementById("liveGuildSettings");
  if (!form || !/^\d{17,20}$/.test(guildId || "")) return;

  const status = document.getElementById("settingsGuildStatus");
  const selector = document.getElementById("settingsGuildDropdown");
  const saveButton = form.querySelector("button[type=submit]");
  const features = form.querySelector("fieldset");
  const toggles = Array.from(features.querySelectorAll("input[type=checkbox]"));
  const endpoint = "/api/guilds/" + guildId + "/config";
  selector.add(new Option(guildId, guildId, true, true));
  selector.addEventListener("change", () => {
    location.assign("/settings?guildId=" + encodeURIComponent(selector.value));
  });

  fetch("/api/guilds/manageable")
    .then((res) => (res.ok ? res.json() : {}))
    .then(({ guilds = [] }) => {
      for (const guild of guilds) {
        if (guild.id !== guildId && /^\d{17,20}$/.test(guild.id)) {
          selector.add(new Option(guild.name, guild.id));
        }
      }
    })
    .catch(() => {});

  async function readSettings() {
    try {
      const response = await fetch(endpoint);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const { config } = data;
      selector.options[0].textContent = config.guildName;
      form.elements.prefix.value = config.prefix;
      for (const field of toggles)
        field.checked = Boolean(config.features[field.name]);
      features.disabled = false;
      saveButton.disabled = false;
      status.textContent = "";
    } catch (error) {
      status.textContent = error.message || "Gagal memuat konfigurasi server.";
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    try {
      const updates = {
        prefix: form.elements.prefix.value.trim(),
        features: Object.fromEntries(
          toggles.map((field) => [field.name, field.checked]),
        ),
      };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error);
      status.textContent = "Pengaturan server disimpan.";
    } catch (error) {
      status.textContent =
        error.message || "Gagal menyimpan konfigurasi server.";
    } finally {
      saveButton.disabled = false;
    }
  });

  readSettings();
})();
