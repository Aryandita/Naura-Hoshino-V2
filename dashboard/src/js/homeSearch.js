const normalize = (value) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function findDashboardPages(links, query, origin) {
  const phrase = normalize(query);
  if (!phrase) return [];
  const terms = phrase.split(" ");
  const matches = [];

  for (const link of links) {
    if (
      link.closest("[data-dashboard-role]")?.hidden ||
      link.style.display === "none"
    )
      continue;
    const url = new URL(link.href, origin);
    if (url.origin !== origin || !["http:", "https:"].includes(url.protocol))
      continue;
    const label = link.textContent.trim();
    const category =
      link
        .closest(".bot-console__nav-group")
        ?.querySelector(".bot-console__nav-heading")
        ?.textContent.trim() || "";
    const title = normalize(label);
    const haystack = normalize(
      [label, link.dataset.search || "", category].join(" "),
    );
    if (!terms.every((term) => haystack.includes(term))) continue;
    const rank =
      title === phrase
        ? 0
        : title.startsWith(phrase)
          ? 1
          : title.includes(phrase)
            ? 2
            : 3;
    matches.push({
      href: url.pathname + url.search + url.hash,
      label,
      category,
      rank,
    });
  }

  return matches.sort((a, b) => a.rank - b.rank);
}

export function bindHomeSearch() {
  const scope = document.getElementById("homeSearch");
  const navigation = document.querySelector(
    "#consoleSidebar .bot-console__nav",
  );
  if (!scope || !navigation) return;

  const input = document.getElementById("homeSearchInput");
  const panel = document.getElementById("homeSearchResults");
  const status = document.getElementById("homeSearchStatus");
  const list = panel.querySelector("ul");
  const empty = panel.querySelector(".home-search__empty");

  function close() {
    panel.hidden = true;
    status.textContent = "";
  }

  function render() {
    if (!input.value.trim()) {
      close();
      return;
    }
    const pages = findDashboardPages(
      navigation.querySelectorAll("a[href]"),
      input.value,
      location.origin,
    );
    const rows = pages.slice(0, 8).map(({ href, label, category }) => {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.className = "home-search__result";
      link.href = href;
      const title = document.createElement("span");
      title.textContent = label;
      link.append(title);
      if (category) {
        const group = document.createElement("span");
        group.className = "home-search__category";
        group.textContent = category;
        link.append(group);
      }
      row.append(link);
      return row;
    });

    list.replaceChildren(...rows);
    empty.hidden = rows.length > 0;
    panel.hidden = false;
    status.textContent = rows.length
      ? rows.length + " halaman ditemukan."
      : empty.textContent;
  }

  input.addEventListener("input", render);
  input.addEventListener("focus", render);
  scope.addEventListener("focusout", (event) => {
    if (!scope.contains(event.relatedTarget)) close();
  });
  scope.addEventListener("keydown", (event) => {
    if (panel.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      input.focus();
      close();
    } else if (event.key === "ArrowDown" && event.target === input) {
      const first = list.querySelector("a");
      if (first) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!scope.contains(event.target)) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey)
      return;
    if (
      event.target.closest?.("input, textarea, select, [contenteditable]") ||
      input.closest("[inert]")
    )
      return;
    event.preventDefault();
    input.focus();
  });
  const observer = new MutationObserver(() => {
    if (!panel.hidden) render();
  });
  observer.observe(navigation, {
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "hidden", "style"],
  });
}
