/**
 * npcSystem.js - Interactive 3D mini-chibi NPC & secret Easter Egg manager for AdishaMap3D.
 * Loads /assets/maps/adisha_3d/npc_pack.glb (8 non-skinned articulated archetypes, 4 clips),
 * clones templates with per-NPC color recoloring, drives bridge/island patrol, day/night
 * lanterns & Hoshino Neko visibility, glassmorphism RPG dialog card (Sapa, Ngobrol AI,
 * Hadiah, Toko + diskon relasi), and Easter Egg HUD.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { REGION_3D_LAYOUT, computeBridgeSpan } from "./mapCatalog.js";

const NPC_PACK_URL = "/assets/maps/adisha_3d/npc_pack.glb";
const EGG_STORAGE_KEY = "adisha3d_easter_eggs_v1";
const NIGHT_PRESETS = new Set(["sore", "malam"]);

const ARCHETYPE_NODES = Object.freeze({
  villager: "Arch_Villager",
  guard: "Arch_Guard",
  merchant: "Arch_Merchant",
  scholar: "Arch_Scholar",
  miner: "Arch_Miner",
  neko: "Arch_Neko",
  kitsune: "Arch_Kitsune",
  crystal_golem: "Arch_CrystalGolem",
});

const ARCHETYPE_ICONS = Object.freeze({
  villager: "fa-house-chimney-user",
  guard: "fa-shield-halved",
  merchant: "fa-bag-shopping",
  scholar: "fa-graduation-cap",
  miner: "fa-gem",
  neko: "fa-cat",
  kitsune: "fa-wand-magic-sparkles",
  crystal_golem: "fa-cubes",
});

// Safe walkable local XZ anchors per island (clear of core buildings/cliffs/abutments)
const ISLAND_SPOTS = Object.freeze({
  desa_sukamaju: [
    [-1.4, 2.3],
    [1.8, 1.9],
    [-2.8, 0.2],
    [2.6, -0.4],
  ],
  kota_pratama: [
    [-2.3, 2.2],
    [2.3, -1.8],
    [-2.7, -1.6],
    [0.2, 2.8],
    [2.4, 1.8],
  ],
  hutan_dha_mhai: [
    [1.6, 2.0],
    [-2.2, -1.2],
    [1.9, -1.7],
    [0.2, -2.5],
  ],
  desa_lauh_than: [
    [1.2, 2.1],
    [-1.6, -1.6],
    [2.2, -0.6],
    [-0.9, 2.2],
  ],
  desa_khulkhas: [
    [-1.6, 2.0],
    [1.7, 1.5],
    [-2.1, -1.2],
    [1.2, -2.1],
  ],
  kampus_draken: [
    [-1.7, 2.0],
    [1.8, 1.6],
    [0.4, -2.2],
  ],
  tambang_raksasa: [
    [-1.7, 1.7],
    [0.8, 2.2],
    [-2.2, -0.8],
  ],
});

function loadDiscoveredEggs(validIds) {
  try {
    const raw = localStorage.getItem(EGG_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id) => validIds.has(id)));
  } catch (_) {
    return new Set();
  }
}

function saveDiscoveredEggs(eggSet) {
  try {
    localStorage.setItem(EGG_STORAGE_KEY, JSON.stringify([...eggSet]));
  } catch (_) {}
}

function makeUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatCooldown(ms) {
  const sec = Math.max(1, Math.ceil(ms / 1000));
  if (sec >= 60) return `${Math.ceil(sec / 60)} menit`;
  return `${sec} detik`;
}

function filterClipForNodes(clip, nodeNames) {
  const validTracks = (clip.tracks || []).filter((track) => {
    const targetName = String(track.name || "").split(".")[0];
    return nodeNames.has(targetName);
  });
  if (validTracks.length === 0) return null;
  return new THREE.AnimationClip(clip.name, clip.duration, validTracks);
}

function collectNodeNames(root) {
  const names = new Set();
  root.traverse((obj) => {
    if (obj.name) names.add(obj.name);
  });
  return names;
}

function recolorClone(clone, colors = {}, isCreature = false) {
  const createdMats = [];
  const slotMap = {
    Mat_Skin: colors.skin,
    Mat_Outfit: colors.outfit,
    Mat_Accent: colors.accent,
    Mat_Hair: colors.hair,
    Mat_Hat: colors.hat,
  };

  clone.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const orig = node.material;
    const matName = String(orig.name || "");
    if (matName in slotMap && slotMap[matName]) {
      const m = orig.clone();
      m.color.set(slotMap[matName]);
      node.material = m;
      createdMats.push(m);
    } else if (matName === "Mat_Glow" && isCreature && colors.accent) {
      const m = orig.clone();
      m.color.set(colors.accent);
      if (m.emissive) m.emissive.set(colors.accent);
      m.emissiveIntensity = 1.2;
      node.material = m;
      createdMats.push(m);
    }
    node.castShadow = false;
    node.receiveShadow = true;
  });

  return createdMats;
}

function buildBridgeCurve(fromId, toId) {
  const aLayout = REGION_3D_LAYOUT[fromId];
  const bLayout = REGION_3D_LAYOUT[toId];
  if (!aLayout || !bLayout) return null;
  const isModern = fromId === "kota_pratama" || toId === "kota_pratama";
  const span = computeBridgeSpan(aLayout, bLayout);
  const a = new THREE.Vector3(span.start.x, span.start.y + 0.08, span.start.z);
  const b = new THREE.Vector3(span.end.x, span.end.y + 0.08, span.end.z);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y = Math.max(a.y, b.y) + (isModern ? 0.52 : 0.34) + 0.08;
  return new THREE.CatmullRomCurve3([a, mid, b]);
}

function buildPatrolPoints(regionId, baseLocal, idx) {
  const layout = REGION_3D_LAYOUT[regionId];
  if (!layout) return [];
  const [cx, cz] = layout.center;
  const [bx, bz] = baseLocal;
  const angle = (idx * 1.9) % (Math.PI * 2);
  const step = 0.62;
  const pts = [
    [cx + bx, cz + bz],
    [cx + bx + Math.cos(angle) * step, cz + bz + Math.sin(angle) * step],
    [
      cx + bx + Math.cos(angle + 1.8) * step * 0.75,
      cz + bz + Math.sin(angle + 1.8) * step * 0.75,
    ],
  ];
  const maxR = Math.max(1.8, layout.radius * 0.72);
  return pts.map(([wx, wz]) => {
    const dx = wx - cx;
    const dz = wz - cz;
    const d = Math.hypot(dx, dz);
    if (d > maxR) {
      return [cx + (dx / d) * maxR, cz + (dz / d) * maxR];
    }
    return [wx, wz];
  });
}

function makeIcon(cls) {
  const i = document.createElement("i");
  i.className = cls;
  return i;
}

function buildGuestLoginNotice(message) {
  const box = document.createElement("div");
  box.className = "adisha3d-npc-guest";
  const txt = document.createElement("span");
  txt.textContent = message;
  const link = document.createElement("a");
  link.href = "/auth/discord";
  link.className = "adisha3d-npc-login-btn";
  link.appendChild(makeIcon("fa-brands fa-discord"));
  link.appendChild(document.createTextNode(" Masuk Discord"));
  box.appendChild(txt);
  box.appendChild(link);
  return box;
}

export function createNpcSystem({
  scene,
  overlayEl,
  continent,
  onFocusPoint,
  onOpenDialog,
  onBalanceChange,
} = {}) {
  const rootGroup = new THREE.Group();
  rootGroup.name = "AdishaNpcLayer";
  scene.add(rootGroup);

  const loader = new GLTFLoader();
  const downRaycaster = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);

  let disposed = false;
  let packData = null;
  let pendingNpcs = [];
  let instances = [];
  let hitboxes = [];
  let lanternMats = [];
  let disposables = [];
  let isNightTime = false;
  let activeNpcId = null;
  let activeAbort = null;
  let toastTimer = null;
  let eggHintsOpen = false;
  let currentGreetingIdx = 0;

  // Per-dialog interactive state
  let activeTab = null; // null | "chat" | "gift" | "shop"
  let activeShopCat = null;
  let contextState = null;
  let contextLoading = false;
  let statusNotice = null;
  let chatSending = false;
  let busyAction = false;
  const chatHistoryByNpc = new Map();

  // Shared geometries & materials
  const sharedLanternGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const sharedHaloGeo = new THREE.RingGeometry(0.18, 0.27, 20);
  sharedHaloGeo.rotateX(-Math.PI / 2);
  const sharedHitGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.78, 8);
  const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(sharedLanternGeo, sharedHaloGeo, sharedHitGeo, sharedHitMat);

  // Floating HUD elements
  const eggPillEl = document.createElement("button");
  eggPillEl.type = "button";
  eggPillEl.className = "adisha3d-egg-pill";
  eggPillEl.setAttribute("aria-label", "Status Easter Egg Adisha");
  eggPillEl.appendChild(makeIcon("fa-solid fa-star"));
  eggPillEl.appendChild(document.createTextNode(" "));
  const eggPillSpan = document.createElement("span");
  eggPillSpan.textContent = "Easter Egg: 0/5";
  eggPillEl.appendChild(eggPillSpan);

  const eggHintsEl = document.createElement("div");
  eggHintsEl.className = "adisha3d-egg-hints";
  eggHintsEl.setAttribute("role", "status");

  const toastEl = document.createElement("div");
  toastEl.className = "adisha3d-egg-toast";
  toastEl.setAttribute("role", "status");

  const cardEl = document.createElement("div");
  cardEl.className = "adisha3d-npc-card";
  cardEl.setAttribute("role", "dialog");
  cardEl.setAttribute("aria-label", "Dialog NPC Adisha");

  overlayEl?.appendChild(eggPillEl);
  overlayEl?.appendChild(eggHintsEl);
  overlayEl?.appendChild(toastEl);
  overlayEl?.appendChild(cardEl);

  let discoveredEggs = new Set();
  let easterEggList = [];

  function renderEggPill() {
    const total = easterEggList.length || 5;
    const found = discoveredEggs.size;
    eggPillSpan.textContent = `Easter Egg: ${found}/${total}`;
    eggPillEl.classList.toggle("is-complete", total > 0 && found >= total);
  }

  function renderEggHints() {
    eggHintsEl.replaceChildren();
    if (!eggHintsOpen) {
      eggHintsEl.classList.remove("is-open");
      return;
    }
    const header = document.createElement("div");
    header.className = "adisha3d-egg-hints__title";
    header.textContent =
      discoveredEggs.size >= easterEggList.length && easterEggList.length > 0
        ? "Semua Easter Egg Ditemukan!"
        : "Petunjuk Easter Egg Rahasia";
    eggHintsEl.appendChild(header);

    const list = document.createElement("ul");
    list.className = "adisha3d-egg-hints__list";
    for (const egg of easterEggList) {
      const li = document.createElement("li");
      const found = discoveredEggs.has(egg.id);
      li.className = found ? "is-found" : "";
      li.appendChild(
        makeIcon(found ? "fa-solid fa-circle-check" : "fa-regular fa-circle"),
      );
      const txt = document.createElement("span");
      txt.textContent = found
        ? `${egg.name} (${REGION_3D_LAYOUT[egg.regionId]?.name || egg.regionId})`
        : egg.easterEggHint || "Jelajahi sudut tersembunyi Benua Adisha.";
      li.appendChild(txt);
      list.appendChild(li);
    }
    eggHintsEl.appendChild(list);
    eggHintsEl.classList.add("is-open");
  }

  function showToast(title, body, isGrand = false) {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.replaceChildren();
    toastEl.appendChild(
      makeIcon(isGrand ? "fa-solid fa-trophy" : "fa-solid fa-star"),
    );
    const wrap = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = title;
    const msg = document.createElement("span");
    msg.textContent = body;
    wrap.appendChild(strong);
    wrap.appendChild(msg);
    toastEl.appendChild(wrap);
    toastEl.classList.toggle("is-grand", isGrand);
    toastEl.classList.add("is-visible");
    toastTimer = setTimeout(
      () => {
        toastEl.classList.remove("is-visible");
      },
      isGrand ? 5500 : 3800,
    );
  }

  function closeDialog() {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    activeNpcId = null;
    activeTab = null;
    activeShopCat = null;
    contextState = null;
    contextLoading = false;
    statusNotice = null;
    chatSending = false;
    busyAction = false;
    cardEl.classList.remove("is-visible");
  }

  function getActiveInstance() {
    return instances.find((i) => i.data.id === activeNpcId) || null;
  }

  function setStatus(text, tone = "info") {
    statusNotice = text ? { text, tone } : null;
  }

  function notifyBalance(currency, newBalance) {
    if (
      currency &&
      Number.isFinite(Number(newBalance)) &&
      typeof onBalanceChange === "function"
    ) {
      onBalanceChange({ currency, newBalance: Number(newBalance) });
    }
  }

  async function loadNpcContext(npcId) {
    if (activeAbort) activeAbort.abort();
    const ctrl = new AbortController();
    activeAbort = ctrl;
    contextLoading = true;
    try {
      const res = await fetch(
        `/api/survival/world/npc/${encodeURIComponent(npcId)}/context`,
        { signal: ctrl.signal },
      );
      if (!res.ok) return;
      const data = await res.json();
      if (disposed || activeNpcId !== npcId || ctrl.signal.aborted) return;
      if (data?.success) {
        contextState = data;
        if (!activeShopCat && data.shop?.categories?.length) {
          activeShopCat = data.shop.categories[0].key;
        }
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setStatus("Koneksi detail NPC tertunda, mode sapaan lokal aktif.", "warn");
      }
    } finally {
      if (activeNpcId === npcId && activeAbort === ctrl) {
        contextLoading = false;
        activeAbort = null;
        const inst = getActiveInstance();
        if (inst) renderDialogCard(inst);
      }
    }
  }

  async function handleGreet(inst) {
    const npc = inst.data;
    currentGreetingIdx =
      (currentGreetingIdx + 1) % Math.max(1, npc.greetings.length);
    triggerWave(inst, 7.5);

    if (!contextState?.isLoggedIn || !npc.canGift || busyAction) {
      renderDialogCard(inst);
      return;
    }

    busyAction = true;
    renderDialogCard(inst);
    try {
      const res = await fetch(
        `/api/survival/world/npc/${encodeURIComponent(npc.id)}/greet`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const data = await res.json();
      if (activeNpcId !== npc.id) return;
      if (data?.success) {
        if (data.relationship) {
          contextState = { ...contextState, relationship: data.relationship };
        }
        if (data.onCooldown) {
          setStatus(
            `Sapaan harian sedang jeda (${formatCooldown(data.cooldownRemainingMs || 0)}).`,
            "info",
          );
        } else if (data.affectionDelta > 0) {
          setStatus(
            `Afeksi +${data.affectionDelta} RP bersama ${npc.name}!`,
            "success",
          );
        }
      } else {
        setStatus(data?.error || "Gagal menyapa NPC.", "error");
      }
    } catch (_) {
      setStatus("Gagal terhubung ke server untuk menyapa.", "error");
    } finally {
      busyAction = false;
      if (activeNpcId === npc.id) renderDialogCard(inst);
    }
  }

  async function handleGift(inst, itemId) {
    if (busyAction || !contextState?.isLoggedIn) return;
    const npc = inst.data;
    busyAction = true;
    setStatus("Mengirim hadiah...", "info");
    renderDialogCard(inst);
    try {
      const res = await fetch(
        `/api/survival/world/npc/${encodeURIComponent(npc.id)}/gift`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemId }),
        },
      );
      const data = await res.json();
      if (activeNpcId !== npc.id) return;
      if (data?.success) {
        triggerWave(inst, 7.5);
        if (data.currency && Number.isFinite(Number(data.newBalance))) {
          notifyBalance(data.currency, data.newBalance);
        }
        const deltaStr = data.deltaRp >= 0 ? `+${data.deltaRp}` : `${data.deltaRp}`;
        setStatus(
          `${data.tierLabel} (${deltaStr} RP): "${data.quote}"`,
          data.deltaRp >= 0 ? "success" : "warn",
        );
        await loadNpcContext(npc.id);
      } else {
        setStatus(data?.error || "Gagal mengirim hadiah.", "error");
      }
    } catch (_) {
      setStatus("Gagal terhubung ke server saat memberi hadiah.", "error");
    } finally {
      busyAction = false;
      if (activeNpcId === npc.id) renderDialogCard(inst);
    }
  }

  async function handleBuy(inst, item) {
    if (busyAction || !contextState?.isLoggedIn) return;
    const npc = inst.data;
    busyAction = true;
    setStatus(`Memproses pembelian ${item.name}...`, "info");
    renderDialogCard(inst);
    try {
      const res = await fetch(
        `/api/survival/world/npc/${encodeURIComponent(npc.id)}/shop/buy`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": makeUuid(),
          },
          body: JSON.stringify({
            category: item.category,
            itemId: item.id,
          }),
        },
      );
      const data = await res.json();
      if (activeNpcId !== npc.id) return;
      if (data?.success) {
        triggerWave(inst, 6.0);
        notifyBalance(data.item?.currency || item.currencyCode, data.newBalance);
        setStatus(
          data.message || `Berhasil membeli ${item.name}!`,
          "success",
        );
        await loadNpcContext(npc.id);
      } else {
        setStatus(data?.error || "Pembelian gagal.", "error");
      }
    } catch (_) {
      setStatus("Gagal terhubung ke server saat membeli barang.", "error");
    } finally {
      busyAction = false;
      if (activeNpcId === npc.id) renderDialogCard(inst);
    }
  }

  async function handleSendChat(inst, text) {
    const clean = String(text || "").trim();
    if (!clean || chatSending || !contextState?.isLoggedIn) return;
    const npc = inst.data;
    const log = chatHistoryByNpc.get(npc.id) || [];
    const priorHistory = log.slice(-6).map((m) => ({
      role: m.role,
      content: m.text,
    }));
    log.push({ role: "user", text: clean });
    chatHistoryByNpc.set(npc.id, log);
    chatSending = true;
    renderDialogCard(inst);

    try {
      const res = await fetch(
        `/api/survival/world/npc/${encodeURIComponent(npc.id)}/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: clean, history: priorHistory }),
        },
      );
      const data = await res.json();
      if (activeNpcId !== npc.id) return;
      if (data?.success && data.reply) {
        log.push({
          role: "model",
          text: data.reply,
          fallback: Boolean(data.fallback),
        });
        triggerWave(inst, 5.5);
      } else {
        setStatus(data?.error || "Balasan NPC gagal dimuat.", "error");
      }
    } catch (_) {
      setStatus("Gagal terhubung ke AI chat NPC.", "error");
    } finally {
      chatSending = false;
      if (activeNpcId === npc.id) renderDialogCard(inst);
    }
  }

  function renderChatPanel(inst) {
    const panel = document.createElement("div");
    panel.className = "adisha3d-npc-panel adisha3d-npc-chat";
    if (!contextState?.isLoggedIn) {
      panel.appendChild(
        buildGuestLoginNotice("Masuk Discord untuk mengobrol AI langsung dengan NPC ini."),
      );
      return panel;
    }

    const npc = inst.data;
    const log = chatHistoryByNpc.get(npc.id) || [];
    const msgs = document.createElement("div");
    msgs.className = "adisha3d-npc-chat__log";

    if (log.length === 0) {
      const hint = document.createElement("div");
      hint.className = "adisha3d-npc-chat__empty";
      hint.textContent = `Tanyakan kabar, tips wilayah, atau cerita kepada ${npc.name}.`;
      msgs.appendChild(hint);
    } else {
      for (const m of log.slice(-6)) {
        const bubble = document.createElement("div");
        bubble.className =
          m.role === "user"
            ? "adisha3d-npc-bubble is-user"
            : "adisha3d-npc-bubble is-npc";
        bubble.textContent = m.text;
        msgs.appendChild(bubble);
      }
    }
    if (chatSending) {
      const typing = document.createElement("div");
      typing.className = "adisha3d-npc-bubble is-npc is-typing";
      typing.textContent = `${npc.name} sedang mengetik...`;
      msgs.appendChild(typing);
    }
    panel.appendChild(msgs);

    const chips = document.createElement("div");
    chips.className = "adisha3d-npc-chat__chips";
    const quickPrompts = npc.shopKey
      ? ["Ada barang menarik hari ini?", "Apa kabar wilayah ini?"]
      : ["Apa rahasia menarik di sini?", "Ceritakan sedikit tentang dirimu!"];
    for (const q of quickPrompts) {
      const cbtn = document.createElement("button");
      cbtn.type = "button";
      cbtn.className = "adisha3d-npc-chip";
      cbtn.textContent = q;
      cbtn.disabled = chatSending;
      cbtn.addEventListener("click", () => handleSendChat(inst, q));
      chips.appendChild(cbtn);
    }
    panel.appendChild(chips);

    const form = document.createElement("form");
    form.className = "adisha3d-npc-chat__form";
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 300;
    input.placeholder = `Tulis pesan untuk ${npc.name}...`;
    input.className = "adisha3d-npc-chat__input";
    input.disabled = chatSending;

    const sendBtn = document.createElement("button");
    sendBtn.type = "submit";
    sendBtn.className = "adisha3d-npc-chat__send";
    sendBtn.disabled = chatSending;
    sendBtn.setAttribute("aria-label", "Kirim pesan");
    sendBtn.appendChild(makeIcon("fa-solid fa-paper-plane"));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      handleSendChat(inst, input.value);
      input.value = "";
    });
    form.appendChild(input);
    form.appendChild(sendBtn);
    panel.appendChild(form);
    return panel;
  }

  function renderGiftPanel(inst) {
    const panel = document.createElement("div");
    panel.className = "adisha3d-npc-panel adisha3d-npc-gift";
    if (!contextState?.isLoggedIn) {
      panel.appendChild(
        buildGuestLoginNotice("Masuk Discord untuk memberi hadiah dan menaikkan afeksi NPC."),
      );
      return panel;
    }

    const gs = contextState.giftState || {
      giftsToday: 0,
      maxDailyGifts: 3,
      items: [],
    };
    const meta = document.createElement("div");
    meta.className = "adisha3d-npc-panel__meta";
    meta.textContent = `Hadiah hari ini: ${gs.giftsToday}/${gs.maxDailyGifts}`;
    panel.appendChild(meta);

    const list = document.createElement("div");
    list.className = "adisha3d-npc-list";
    for (const item of gs.items || []) {
      const row = document.createElement("div");
      row.className = "adisha3d-npc-row";
      const info = document.createElement("div");
      info.className = "adisha3d-npc-row__info";
      const title = document.createElement("div");
      title.className = "adisha3d-npc-row__name";
      title.textContent =
        item.cost > 0 ? `${item.name} (${item.cost} ${item.currency})` : `${item.name} x${item.amount}`;
      const sub = document.createElement("div");
      sub.className = "adisha3d-npc-row__sub";
      const rpLabel = item.rp >= 0 ? `+${item.rp}` : `${item.rp}`;
      sub.textContent = `${item.tierLabel} (${rpLabel} RP)`;
      info.appendChild(title);
      info.appendChild(sub);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "adisha3d-npc-row__btn";
      btn.textContent = "Beri";
      btn.disabled = busyAction || gs.giftsToday >= gs.maxDailyGifts;
      btn.addEventListener("click", () => handleGift(inst, item.id));

      row.appendChild(info);
      row.appendChild(btn);
      list.appendChild(row);
    }
    panel.appendChild(list);
    return panel;
  }

  function renderShopPanel(inst) {
    const panel = document.createElement("div");
    panel.className = "adisha3d-npc-panel adisha3d-npc-shop";
    const shop = contextState?.shop;
    if (!shop) {
      const loading = document.createElement("div");
      loading.className = "adisha3d-npc-chat__empty";
      loading.textContent = contextLoading
        ? "Memuat etalase toko..."
        : "Etalase toko belum tersedia.";
      panel.appendChild(loading);
      return panel;
    }

    const headMeta = document.createElement("div");
    headMeta.className = "adisha3d-npc-panel__meta";
    headMeta.textContent =
      shop.discountPercent > 0
        ? `${shop.name} (Diskon relasi ${shop.discountPercent}%)`
        : shop.name;
    panel.appendChild(headMeta);

    if (shop.categories.length > 1) {
      const catBar = document.createElement("div");
      catBar.className = "adisha3d-npc-cats";
      for (const cat of shop.categories) {
        const cbtn = document.createElement("button");
        cbtn.type = "button";
        cbtn.className =
          cat.key === activeShopCat
            ? "adisha3d-npc-cat is-active"
            : "adisha3d-npc-cat";
        cbtn.textContent = cat.label.split("&")[0].trim();
        cbtn.addEventListener("click", () => {
          activeShopCat = cat.key;
          renderDialogCard(inst);
        });
        catBar.appendChild(cbtn);
      }
      panel.appendChild(catBar);
    }

    const visibleItems = (shop.items || []).filter(
      (it) => !activeShopCat || it.category === activeShopCat,
    );
    const list = document.createElement("div");
    list.className = "adisha3d-npc-list";
    for (const item of visibleItems) {
      const row = document.createElement("div");
      row.className = "adisha3d-npc-row";
      const info = document.createElement("div");
      info.className = "adisha3d-npc-row__info";
      const title = document.createElement("div");
      title.className = "adisha3d-npc-row__name";
      title.textContent = item.name;
      const priceLine = document.createElement("div");
      priceLine.className = "adisha3d-npc-row__sub";
      if (item.discountPercent > 0 && item.finalPrice < item.basePrice) {
        const oldSpan = document.createElement("s");
        oldSpan.textContent = `${item.basePrice}`;
        priceLine.appendChild(oldSpan);
        priceLine.appendChild(document.createTextNode(" "));
      }
      const curSpan = document.createElement("strong");
      curSpan.textContent = `${item.finalPrice} ${item.currencyCode}`;
      priceLine.appendChild(curSpan);
      info.appendChild(title);
      info.appendChild(priceLine);

      row.appendChild(info);
      if (contextState?.isLoggedIn) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "adisha3d-npc-row__btn is-buy";
        btn.textContent = "Beli";
        btn.disabled = busyAction;
        btn.addEventListener("click", () => handleBuy(inst, item));
        row.appendChild(btn);
      }
      list.appendChild(row);
    }
    panel.appendChild(list);

    if (!contextState?.isLoggedIn) {
      panel.appendChild(
        buildGuestLoginNotice("Mode pratinjau toko. Masuk Discord untuk membeli barang."),
      );
    }
    return panel;
  }

  function renderDialogCard(inst) {
    const npc = inst.data;
    const greeting =
      npc.greetings[currentGreetingIdx % Math.max(1, npc.greetings.length)] ||
      "Halo! Senang bertemu denganmu di Benua Adisha.";

    cardEl.replaceChildren();
    cardEl.classList.toggle("is-expanded", Boolean(activeTab));

    const head = document.createElement("div");
    head.className = "adisha3d-npc-card__head";

    if (npc.portraitUrl) {
      const img = document.createElement("img");
      img.src = npc.portraitUrl;
      img.alt = npc.name;
      img.className = "adisha3d-npc-portrait";
      img.loading = "lazy";
      head.appendChild(img);
    } else {
      const badge = document.createElement("div");
      badge.className = "adisha3d-npc-badge";
      badge.style.background = npc.colors?.outfit || "#334155";
      badge.style.borderColor = npc.colors?.accent || "#7dd3fc";
      badge.appendChild(
        makeIcon(`fa-solid ${ARCHETYPE_ICONS[npc.archetype] || "fa-user"}`),
      );
      head.appendChild(badge);
    }

    const meta = document.createElement("div");
    meta.className = "adisha3d-npc-card__meta";

    const nameRow = document.createElement("div");
    nameRow.className = "adisha3d-npc-card__name";
    nameRow.textContent = npc.name;
    meta.appendChild(nameRow);

    const roleRow = document.createElement("div");
    roleRow.className = "adisha3d-npc-card__role";
    roleRow.textContent = `${npc.title} · ${REGION_3D_LAYOUT[npc.regionId]?.name || npc.regionId}`;
    meta.appendChild(roleRow);

    const tagsRow = document.createElement("div");
    tagsRow.className = "adisha3d-npc-card__tags";
    if (npc.isEasterEgg) {
      const tag = document.createElement("span");
      tag.className = "adisha3d-npc-card__egg";
      tag.appendChild(makeIcon("fa-solid fa-star"));
      tag.appendChild(document.createTextNode(" Easter Egg"));
      tagsRow.appendChild(tag);
    }
    if (npc.canMarry) {
      const rtag = document.createElement("span");
      rtag.className = "adisha3d-npc-card__romance";
      rtag.appendChild(makeIcon("fa-solid fa-heart"));
      rtag.appendChild(document.createTextNode(" Romansa"));
      tagsRow.appendChild(rtag);
    }
    if (tagsRow.childNodes.length > 0) meta.appendChild(tagsRow);
    head.appendChild(meta);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "adisha3d-npc-card__close";
    closeBtn.setAttribute("aria-label", "Tutup dialog");
    closeBtn.appendChild(makeIcon("fa-solid fa-xmark"));
    closeBtn.addEventListener("click", closeDialog);
    head.appendChild(closeBtn);
    cardEl.appendChild(head);

    // Relationship bar (logged in + giftable NPCs)
    if (contextState?.isLoggedIn && npc.canGift && contextState.relationship) {
      const rel = contextState.relationship;
      const pct = Math.max(0, Math.min(100, rel.affection));
      const relBox = document.createElement("div");
      relBox.className = "adisha3d-npc-rel";

      const relTop = document.createElement("div");
      relTop.className = "adisha3d-npc-rel__top";
      const relTitle = document.createElement("span");
      relTitle.textContent = `${rel.title} (${rel.affection}/100 RP)`;
      relTop.appendChild(relTitle);
      if (rel.discountPercent > 0) {
        const dBadge = document.createElement("span");
        dBadge.className = "adisha3d-npc-rel__discount";
        dBadge.textContent = `Diskon ${rel.discountPercent}%`;
        relTop.appendChild(dBadge);
      }
      const track = document.createElement("div");
      track.className = "adisha3d-npc-rel__track";
      const fill = document.createElement("div");
      fill.className = "adisha3d-npc-rel__fill";
      fill.style.width = `${pct}%`;
      track.appendChild(fill);
      relBox.appendChild(relTop);
      relBox.appendChild(track);
      cardEl.appendChild(relBox);
    }

    const quote = document.createElement("p");
    quote.className = "adisha3d-npc-card__quote";
    quote.textContent = `"${greeting}"`;
    cardEl.appendChild(quote);

    if (statusNotice) {
      const note = document.createElement("div");
      note.className = `adisha3d-npc-notice is-${statusNotice.tone}`;
      note.textContent = statusNotice.text;
      cardEl.appendChild(note);
    }

    // Contextual action buttons row
    const actions = document.createElement("div");
    actions.className = "adisha3d-npc-card__actions";

    const greetBtn = document.createElement("button");
    greetBtn.type = "button";
    greetBtn.className = "adisha3d-npc-card__btn";
    greetBtn.disabled = busyAction;
    greetBtn.appendChild(makeIcon("fa-solid fa-hand"));
    greetBtn.appendChild(document.createTextNode(" Sapa"));
    greetBtn.addEventListener("click", () => handleGreet(inst));
    actions.appendChild(greetBtn);

    const chatBtn = document.createElement("button");
    chatBtn.type = "button";
    chatBtn.className =
      activeTab === "chat"
        ? "adisha3d-npc-card__btn is-active"
        : "adisha3d-npc-card__btn";
    chatBtn.appendChild(makeIcon("fa-solid fa-comment-dots"));
    chatBtn.appendChild(document.createTextNode(" Ngobrol AI"));
    chatBtn.addEventListener("click", () => {
      activeTab = activeTab === "chat" ? null : "chat";
      renderDialogCard(inst);
    });
    actions.appendChild(chatBtn);

    if (npc.canGift) {
      const giftBtn = document.createElement("button");
      giftBtn.type = "button";
      giftBtn.className =
        activeTab === "gift"
          ? "adisha3d-npc-card__btn is-active"
          : "adisha3d-npc-card__btn";
      giftBtn.appendChild(makeIcon("fa-solid fa-gift"));
      giftBtn.appendChild(document.createTextNode(" Hadiah"));
      giftBtn.addEventListener("click", () => {
        activeTab = activeTab === "gift" ? null : "gift";
        renderDialogCard(inst);
      });
      actions.appendChild(giftBtn);
    }

    if (npc.shopKey) {
      const shopBtn = document.createElement("button");
      shopBtn.type = "button";
      shopBtn.className =
        activeTab === "shop"
          ? "adisha3d-npc-card__btn is-active"
          : "adisha3d-npc-card__btn";
      shopBtn.appendChild(makeIcon("fa-solid fa-shop"));
      shopBtn.appendChild(document.createTextNode(" Toko"));
      shopBtn.addEventListener("click", () => {
        activeTab = activeTab === "shop" ? null : "shop";
        renderDialogCard(inst);
      });
      actions.appendChild(shopBtn);
    }
    cardEl.appendChild(actions);

    if (activeTab === "chat") cardEl.appendChild(renderChatPanel(inst));
    else if (activeTab === "gift") cardEl.appendChild(renderGiftPanel(inst));
    else if (activeTab === "shop") cardEl.appendChild(renderShopPanel(inst));

    cardEl.classList.add("is-visible");
  }

  function playAction(inst, name, fade = 0.25) {
    const next = inst.actions[name] || inst.actions.Idle;
    if (!next || inst.currentAction === next) return;
    const prev = inst.currentAction;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prev) prev.crossFadeTo(next, fade, true);
    inst.currentAction = next;
  }

  function triggerWave(inst, pauseSec = 8.0) {
    inst.waveUntil = performance.now() * 0.001 + pauseSec;
    playAction(inst, "Wave", 0.18);
  }

  function onEggPillClick(e) {
    e.stopPropagation();
    eggHintsOpen = !eggHintsOpen;
    renderEggHints();
  }
  eggPillEl.addEventListener("click", onEggPillClick);

  function clearInstances() {
    closeDialog();
    for (const inst of instances) {
      inst.mixer.stopAllAction();
      inst.mixer.uncacheRoot(inst.model);
      for (const m of inst.ownedMats) m.dispose();
      rootGroup.remove(inst.group);
    }
    instances = [];
    hitboxes = [];
    lanternMats = [];
  }

  function trySnapRoof(inst) {
    const island = continent?.regionIslands?.[inst.data.regionId];
    if (!island) return false;
    const baseY = continent.getSurfaceHeight(inst.data.regionId);
    const origin = new THREE.Vector3(
      inst.group.position.x,
      baseY + 4.5,
      inst.group.position.z,
    );
    downRaycaster.set(origin, downDir);
    const hits = downRaycaster
      .intersectObjects([island.group], true)
      .filter(
        (h) =>
          h.object !== island.collider &&
          h.object !== island.foam &&
          h.object !== island.focusRing &&
          h.object.visible,
      );
    const roofHit = hits.find(
      (h) => h.point.y >= baseY + 0.35 && h.point.y <= baseY + 2.8,
    );
    if (roofHit) {
      inst.group.position.y = roofHit.point.y;
      inst.roofSnapped = true;
      return true;
    }
    return false;
  }

  function spawnNpcs(list) {
    clearInstances();
    if (!packData || !Array.isArray(list) || list.length === 0) return;

    easterEggList = list.filter((n) => n.isEasterEgg);
    const validEggIds = new Set(easterEggList.map((n) => n.id));
    discoveredEggs = loadDiscoveredEggs(validEggIds);
    renderEggPill();
    renderEggHints();

    const perIslandCounter = {};
    const templateMap = packData.templates;
    const clipMap = packData.clips;

    list.forEach((npc, globalIdx) => {
      const archKey = ARCHETYPE_NODES[npc.archetype] ? npc.archetype : "villager";
      const template = templateMap[archKey];
      if (!template) return;

      const clone = template.clone(true);
      const isCreature =
        archKey === "neko" ||
        archKey === "kitsune" ||
        archKey === "crystal_golem";
      const ownedMats = recolorClone(clone, npc.colors, isCreature);

      const group = new THREE.Group();
      group.name = `NPC_${npc.id}`;
      group.add(clone);

      if (npc.isEasterEgg) {
        const haloMat = new THREE.MeshBasicMaterial({
          color: npc.colors?.accent || 0xf472b6,
          transparent: true,
          opacity: isNightTime ? 0.55 : 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(sharedHaloGeo, haloMat);
        halo.position.y = 0.03;
        group.add(halo);
        ownedMats.push(haloMat);
      }

      let lanternMesh = null;
      if (!isCreature) {
        const lanternMat = new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xfbbf24,
          emissiveIntensity: isNightTime ? 1.8 : 0.0,
          roughness: 0.3,
        });
        lanternMesh = new THREE.Mesh(sharedLanternGeo, lanternMat);
        lanternMesh.position.set(-0.18, 0.24, 0.14);
        lanternMesh.visible = isNightTime;
        group.add(lanternMesh);
        lanternMats.push({ mesh: lanternMesh, mat: lanternMat });
        ownedMats.push(lanternMat);
      }

      const hitMesh = new THREE.Mesh(sharedHitGeo, sharedHitMat);
      hitMesh.position.y = 0.34;
      hitMesh.userData = { kind: "npc", npcId: npc.id };
      group.add(hitMesh);

      let bridgeCurve = null;
      let patrolPts = null;
      const baseYaw = (globalIdx * 1.15) % (Math.PI * 2);
      const layout = REGION_3D_LAYOUT[npc.regionId];
      const baseSurfaceY = continent.getSurfaceHeight(npc.regionId);

      if (Array.isArray(npc.bridgeRoute) && npc.bridgeRoute.length === 2) {
        bridgeCurve = buildBridgeCurve(npc.bridgeRoute[0], npc.bridgeRoute[1]);
        if (bridgeCurve) {
          const p0 = bridgeCurve.getPoint(0.25);
          group.position.copy(p0);
        }
      } else {
        const localIdx = perIslandCounter[npc.regionId] || 0;
        perIslandCounter[npc.regionId] = localIdx + 1;
        const spots = ISLAND_SPOTS[npc.regionId] || [[0, 1.5]];
        const chosenLocal = Array.isArray(npc.localPos)
          ? npc.localPos
          : spots[localIdx % spots.length];

        if (layout) {
          group.position.set(
            layout.center[0] + chosenLocal[0],
            baseSurfaceY + (npc.useRoofSnap ? 0.65 : 0),
            layout.center[1] + chosenLocal[1],
          );
        }
        if (npc.defaultAnim === "Walk" && !npc.useRoofSnap) {
          patrolPts = buildPatrolPoints(npc.regionId, chosenLocal, localIdx);
        }
      }

      group.rotation.y = baseYaw;
      rootGroup.add(group);

      const nodeNames = collectNodeNames(clone);
      const mixer = new THREE.AnimationMixer(clone);
      const actions = {};
      for (const [clipName, srcClip] of Object.entries(clipMap)) {
        const filtered = filterClipForNodes(srcClip, nodeNames);
        if (filtered) {
          const act = mixer.clipAction(filtered);
          act.setLoop(THREE.LoopRepeat, Infinity);
          actions[clipName] = act;
        }
      }

      const startAnim =
        bridgeCurve || patrolPts
          ? "Walk"
          : actions[npc.defaultAnim]
            ? npc.defaultAnim
            : "Idle";
      const startAct = actions[startAnim] || actions.Idle;
      if (startAct) {
        startAct.time =
          (globalIdx * 0.37) % Math.max(0.5, startAct.getClip().duration);
        startAct.play();
      }

      const visibleNow = npc.activeTime === "night" ? isNightTime : true;
      group.visible = visibleNow;
      hitMesh.userData.active = visibleNow;

      instances.push({
        data: npc,
        group,
        model: clone,
        hitMesh,
        lanternMesh,
        ownedMats,
        mixer,
        actions,
        currentAction: startAct || null,
        startAnim,
        bridgeCurve,
        bridgeT: 0.25,
        bridgeDir: 1,
        patrolPts,
        patrolIdx: 1,
        patrolSpeed: 0.42 + (globalIdx % 4) * 0.08,
        waveUntil: 0,
        roofSnapped: !npc.useRoofSnap,
        roofRetryCount: 0,
      });
      hitboxes.push(hitMesh);
    });
  }

  loader
    .loadAsync(NPC_PACK_URL)
    .then((gltf) => {
      if (disposed) return;
      const templates = {};
      for (const [key, nodeName] of Object.entries(ARCHETYPE_NODES)) {
        const found = gltf.scene.getObjectByName(nodeName);
        if (found) templates[key] = found;
      }
      const clips = {};
      for (const clip of gltf.animations || []) {
        clips[clip.name] = clip;
      }
      packData = { templates, clips };
      if (pendingNpcs.length > 0) {
        spawnNpcs(pendingNpcs);
      }
    })
    .catch((err) => {
      console.warn(
        "[AdishaMap3D] Gagal memuat npc_pack.glb:",
        err?.message || err,
      );
    });

  function setNpcs(npcList) {
    pendingNpcs = Array.isArray(npcList) ? npcList : [];
    if (packData) {
      spawnNpcs(pendingNpcs);
    }
  }

  function setTimePreset(preset) {
    isNightTime = NIGHT_PRESETS.has(preset);
    for (const { mesh, mat } of lanternMats) {
      mesh.visible = isNightTime;
      mat.emissiveIntensity = isNightTime ? 1.9 : 0.0;
    }
    for (const inst of instances) {
      if (inst.data.activeTime === "night") {
        inst.group.visible = isNightTime;
        inst.hitMesh.userData.active = isNightTime;
        if (!isNightTime && activeNpcId === inst.data.id) {
          closeDialog();
        }
      }
    }
  }

  function getRaycastTargets() {
    return hitboxes.filter((h) => h.userData.active !== false);
  }

  function selectNpc(npcId, camera) {
    const inst = instances.find((i) => i.data.id === npcId);
    if (!inst || !inst.group.visible) return false;

    activeNpcId = npcId;
    activeTab = null;
    activeShopCat = null;
    contextState = null;
    statusNotice = null;
    chatSending = false;
    busyAction = false;
    currentGreetingIdx = Math.floor(
      Math.random() * Math.max(1, inst.data.greetings.length),
    );
    triggerWave(inst, 8.5);

    if (camera) {
      const dx = camera.position.x - inst.group.position.x;
      const dz = camera.position.z - inst.group.position.z;
      inst.group.rotation.y = Math.atan2(dx, dz);
    }

    if (typeof onFocusPoint === "function") {
      onFocusPoint(
        inst.group.position.x,
        inst.group.position.y + 0.25,
        inst.group.position.z,
        7.2,
      );
    }

    if (inst.data.isEasterEgg && !discoveredEggs.has(inst.data.id)) {
      discoveredEggs.add(inst.data.id);
      saveDiscoveredEggs(discoveredEggs);
      renderEggPill();
      renderEggHints();
      const total = easterEggList.length || 5;
      if (discoveredEggs.size >= total) {
        showToast(
          "Kolektor Legendaris Adisha!",
          `Semua ${total}/${total} Easter Egg rahasia berhasil ditemukan!`,
          true,
        );
      } else {
        showToast(
          `Easter Egg Ditemukan! (${discoveredEggs.size}/${total})`,
          `Kamu menemukan ${inst.data.name}.`,
          false,
        );
      }
    }

    renderDialogCard(inst);
    loadNpcContext(npcId);
    if (typeof onOpenDialog === "function") {
      onOpenDialog(inst.data);
    }
    return true;
  }

  function update(delta, camera) {
    const nowSec = performance.now() * 0.001;
    const tmpVec = new THREE.Vector3();

    for (const inst of instances) {
      if (!inst.group.visible) continue;

      if (!inst.roofSnapped && inst.roofRetryCount < 180) {
        inst.roofRetryCount += 1;
        if (inst.roofRetryCount % 20 === 0) trySnapRoof(inst);
      }

      const waving = nowSec < inst.waveUntil;
      if (waving) {
        if (camera && activeNpcId === inst.data.id) {
          const targetYaw = Math.atan2(
            camera.position.x - inst.group.position.x,
            camera.position.z - inst.group.position.z,
          );
          let diff = targetYaw - inst.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          inst.group.rotation.y += diff * Math.min(1, delta * 5.0);
        }
      } else {
        if (inst.currentAction === inst.actions.Wave) {
          playAction(inst, inst.startAnim, 0.3);
        }

        if (inst.bridgeCurve) {
          const speed = 0.075;
          inst.bridgeT += inst.bridgeDir * speed * delta;
          if (inst.bridgeT >= 0.92) {
            inst.bridgeT = 0.92;
            inst.bridgeDir = -1;
          } else if (inst.bridgeT <= 0.08) {
            inst.bridgeT = 0.08;
            inst.bridgeDir = 1;
          }
          const pt = inst.bridgeCurve.getPoint(inst.bridgeT);
          const tan = inst.bridgeCurve.getTangent(inst.bridgeT);
          inst.group.position.copy(pt);
          inst.group.rotation.y = Math.atan2(
            tan.x * inst.bridgeDir,
            tan.z * inst.bridgeDir,
          );
        } else if (inst.patrolPts && inst.patrolPts.length >= 2) {
          const [tx, tz] = inst.patrolPts[inst.patrolIdx];
          tmpVec.set(
            tx - inst.group.position.x,
            0,
            tz - inst.group.position.z,
          );
          const dist = tmpVec.length();
          if (dist < 0.08) {
            inst.patrolIdx = (inst.patrolIdx + 1) % inst.patrolPts.length;
          } else {
            tmpVec.normalize();
            inst.group.position.x += tmpVec.x * inst.patrolSpeed * delta;
            inst.group.position.z += tmpVec.z * inst.patrolSpeed * delta;
            const desiredYaw = Math.atan2(tmpVec.x, tmpVec.z);
            let diff = desiredYaw - inst.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            inst.group.rotation.y += diff * Math.min(1, delta * 4.5);
          }
        }
      }

      inst.mixer.update(delta);
    }
  }

  function dispose() {
    disposed = true;
    if (toastTimer) clearTimeout(toastTimer);
    eggPillEl.removeEventListener("click", onEggPillClick);
    eggPillEl.remove();
    eggHintsEl.remove();
    toastEl.remove();
    cardEl.remove();
    clearInstances();
    for (const d of disposables) d?.dispose?.();
    disposables = [];
    scene.remove(rootGroup);
  }

  return {
    setNpcs,
    setTimePreset,
    getRaycastTargets,
    selectNpc,
    closeDialog,
    update,
    dispose,
  };
}
