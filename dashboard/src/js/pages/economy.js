/**
 * Economy Page - Economy Server
 * Saldo PD, Bank Vault, Transaksi, Pasar, Analitik Moneter, Kurs, Pajak
 */

class EconomyPage {
  constructor() {
    this.socket = null;
    this.currentGuild = null;
    this.analyticsChart = null;
    this.init();
  }

  init() {
    this.connectSocket();
    this.initCharts();
    this.loadGuilds();
    this.loadBalance();
    this.loadTreasurySummary();
    this.loadEndgameSummary();
    this.setupEventListeners();
  }

  connectSocket() {
    if (typeof io !== "function") return;
    this.socket = io({
      transports: ["websocket", "polling"],
      reconnection: true,
    });

    this.socket.on("connect", () => {
      this.socket.emit("subscribe", { rooms: ["economy"] });
    });

    this.socket.on("economy:balance", (data) => this.updateBalance(data));
    this.socket.on("economy:transactions", (data) =>
      this.updateTransactions(data),
    );
  }

  initCharts() {
    if (typeof Chart === "undefined") return;
    const ctx = document.getElementById("econAnalyticsChart");
    if (ctx) {
      this.analyticsChart = new Chart(ctx, {
        type: "line",
        data: {
          labels: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"],
          datasets: [
            {
              label: "In (PD)",
              data: [0, 0, 0, 0, 0, 0, 0],
              borderColor: "#22c55e",
              backgroundColor: "rgba(34,197,94,0.1)",
              fill: true,
              tension: 0.4,
              pointRadius: 0,
            },
            {
              label: "Out (PD)",
              data: [0, 0, 0, 0, 0, 0, 0],
              borderColor: "#ef4444",
              backgroundColor: "rgba(239,68,68,0.1)",
              fill: true,
              tension: 0.4,
              pointRadius: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { color: "rgba(255,255,255,0.05)" },
              ticks: { color: "#94a3b8" },
            },
            y: {
              grid: { color: "rgba(255,255,255,0.05)" },
              ticks: { color: "#94a3b8" },
            },
          },
        },
      });
    }
  }

  loadGuilds() {
    fetch("/api/guilds/manageable")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const select = document.getElementById("economyGuildDropdown");
        if (!select) return;
        const guilds = data?.guilds || [];
        select.innerHTML =
          '<option value="">Pilih Server</option>' +
          guilds
            .map(
              (g) =>
                `<option value="${this.escapeHtml(g.id)}">${this.escapeHtml(g.name)}</option>`,
            )
            .join("");
        if (data?.activeGuildId) {
          select.value = data.activeGuildId;
          this.currentGuild = data.activeGuildId;
          this.loadBalance();
        }
      })
      .catch((err) => console.warn("[Economy] Failed to load guilds:", err));
  }

  loadBalance() {
    const tbody = document.getElementById("econTxTable");
    fetch("/api/user/economy", { credentials: "same-origin" })
      .then(async (r) => {
        if (r.status === 401) {
          if (tbody && tbody.textContent.includes("Memuat riwayat")) {
            tbody.innerHTML =
              '<tr><td colspan="7" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Masuk dengan Discord untuk melihat saldo &amp; riwayat transaksi Anda.</td></tr>';
          }
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (data && data.success) {
          this.updateBalance({
            nc: data.wallet || 0,
            bank: data.bank || 0,
          });
          const userScEl = document.getElementById("statUserSC");
          if (userScEl) {
            userScEl.textContent = Number(
              data.sukamajuCoins || 0,
            ).toLocaleString("id-ID");
          }
          const userVbEl = document.getElementById("statUserVB");
          if (userVbEl) {
            userVbEl.textContent = Number(
              data.scholarshipVouchers || 0,
            ).toLocaleString("id-ID");
          }
          const userBaVal = Number(
            data.adishaDiamonds ?? data.storyEndgame?.adishaDiamonds ?? 0,
          ).toLocaleString("id-ID");
          const userBaEl = document.getElementById("statUserBA");
          if (userBaEl) userBaEl.textContent = userBaVal;
          const userBaCardEl = document.getElementById("statUserBACard");
          if (userBaCardEl) userBaCardEl.textContent = userBaVal;
          const userMpEl = document.getElementById("statUserMP");
          if (userMpEl) {
            userMpEl.textContent = Number(
              data.medaliPermainan || 0,
            ).toLocaleString("id-ID");
          }
          if (tbody && tbody.textContent.includes("Memuat riwayat")) {
            tbody.innerHTML =
              '<tr><td colspan="7" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Belum ada transaksi tercatat pada sesi ini.</td></tr>';
          }
        } else if (tbody && tbody.textContent.includes("Memuat riwayat")) {
          tbody.innerHTML =
            '<tr><td colspan="7" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Riwayat transaksi belum tersedia.</td></tr>';
        }
      })
      .catch(() => {
        if (tbody && tbody.textContent.includes("Memuat riwayat")) {
          tbody.innerHTML =
            '<tr><td colspan="7" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Gagal memuat riwayat transaksi.</td></tr>';
        }
      });
  }

  loadTreasurySummary() {
    fetch("/api/treasury/summary")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.success || !data.allocation) return;
        const alloc = data.allocation;
        const totalEl = document.getElementById("statTaxCollected");
        if (totalEl && data.pools_nsf) {
          totalEl.textContent = Number(
            data.pools_nsf.treasury_total || 0,
          ).toLocaleString("id-ID");
        }
        const pairs = [
          ["infrastructure", "sinkInfra", "sinkInfraVal", "sinkInfraLabel"],
          ["lottery", "sinkLottery", "sinkLotteryVal", "sinkLotteryLabel"],
          ["subsidy", "sinkSubsidy", "sinkSubsidyVal", "sinkSubsidyLabel"],
          ["merchant", "sinkMerchant", "sinkMerchantVal", "sinkMerchantLabel"],
        ];
        pairs.forEach(([key, barId, valId, labelId]) => {
          const item = alloc[key];
          if (!item) return;
          const bar = document.getElementById(barId);
          const val = document.getElementById(valId);
          const lbl = document.getElementById(labelId);
          const pct = Number(item.pct || 0);
          if (bar) bar.style.width = `${pct}%`;
          if (val)
            val.textContent = `${Number(item.value || 0).toLocaleString("id-ID")} ${key === "infrastructure" ? "PD" : "SC"}`;
          if (lbl) lbl.textContent = `${item.label} (${pct}%)`;
        });
      })
      .catch(() => {});
  }

  loadEndgameSummary() {
    fetch("/api/realtime/economy", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const d = json && json.data;
        if (!d) return;
        const totalBaEl = document.getElementById("statTotalBA");
        const totalLicEl = document.getElementById("statTotalLicenses");
        const totalProjEl = document.getElementById("statTotalBaProjects");
        const totalPasarEl = document.getElementById("statTotalPasar");
        if (totalBaEl) {
          totalBaEl.textContent = Number(
            d.totalAdishaDiamonds || 0,
          ).toLocaleString("id-ID");
        }
        if (totalLicEl) {
          totalLicEl.textContent = Number(
            d.totalLicensesIssued || 0,
          ).toLocaleString("id-ID");
        }
        if (totalProjEl) {
          totalProjEl.textContent = `${Number(d.totalBaProjectsCompleted || 0).toLocaleString("id-ID")} proyek komunitas`;
        }
        if (totalPasarEl) {
          totalPasarEl.textContent = Number(
            d.totalPekanPasarContributions || 0,
          ).toLocaleString("id-ID");
        }
      })
      .catch(() => {});
  }

  updateBalance(data) {
    const ncEl = document.getElementById("statNC");
    const bankEl = document.getElementById("statBank");
    if (ncEl) ncEl.textContent = (data.nc || 0).toLocaleString("id-ID");
    if (bankEl) bankEl.textContent = (data.bank || 0).toLocaleString("id-ID");
  }

  updateTransactions(transactions) {
    const tbody = document.getElementById("econTxTable");
    if (!tbody) return;

    if (!transactions.length) {
      tbody.innerHTML =
        '<tr><td colspan="7" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Tidak ada transaksi</td></tr>';
      return;
    }

    const filter = document.getElementById("econTxFilter")?.value || "all";
    const search =
      document.getElementById("econTxSearch")?.value?.toLowerCase() || "";

    const filtered = transactions.filter((tx) => {
      if (filter !== "all" && tx.type !== filter) return false;
      if (search && !tx.description?.toLowerCase().includes(search))
        return false;
      return true;
    });

    tbody.innerHTML =
      filtered
        .slice(0, 20)
        .map(
          (tx) => `
      <tr style="transition:background var(--duration-fast) var(--ease-out);">
        <td style="font-family:var(--font-mono); font-size:var(--text-xs); color:var(--text-muted);">${new Date(tx.timestamp).toLocaleString("id-ID")}</td>
        <td><span class="badge badge-${this.getTxBadgeClass(tx.type)}" style="font-size:var(--text-xs);">${tx.type}</span></td>
        <td style="font-size:var(--text-sm); color:var(--text-primary);">${this.escapeHtml(tx.counterparty || "-")}</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs); color:${tx.direction === "in" ? "var(--color-success)" : "var(--color-error)"};">${tx.direction === "in" ? "+" : "-"}${(tx.amount || 0).toLocaleString()} PD</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs); color:var(--text-muted);">${(tx.fee || 0).toLocaleString()} PD</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${(tx.balanceAfter || 0).toLocaleString()} PD</td>
        <td><span class="badge badge-success" style="font-size:var(--text-xs);">${tx.status || "completed"}</span></td>
      </tr>
    `,
        )
        .join("") ||
      '<tr><td colspan="7" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Tidak ada transaksi match</td></tr>';
  }

  getTxBadgeClass(type) {
    const classes = {
      transfer: "primary",
      deposit: "success",
      withdraw: "warning",
      shop: "info",
      daily: "success",
      work: "info",
    };
    return classes[type] || "neutral";
  }

  setupEventListeners() {
    const guildSelect = document.getElementById("economyGuildDropdown");
    guildSelect?.addEventListener("change", (e) => {
      this.currentGuild = e.target.value;
      if (this.currentGuild) this.loadBalance();
    });

    const txFilter = document.getElementById("econTxFilter");
    const txSearch = document.getElementById("econTxSearch");
    txFilter?.addEventListener("change", () => this.loadBalance());
    txSearch?.addEventListener("input", () => this.loadBalance());

    document
      .getElementById("economyBtnRefresh")
      ?.addEventListener("click", () => this.loadBalance());
    document
      .getElementById("econBtnTransfer")
      ?.addEventListener("click", () => this.openTransferModal());
    document
      .getElementById("econBtnDeposit")
      ?.addEventListener("click", () => this.openDepositModal());
    document
      .getElementById("econBtnWithdraw")
      ?.addEventListener("click", () => this.openWithdrawModal());
    document
      .getElementById("econBtnDaily")
      ?.addEventListener("click", () => this.claimDaily());
    document
      .getElementById("econBtnWork")
      ?.addEventListener("click", () => this.startWork());
    document
      .getElementById("econBtnShop")
      ?.addEventListener(
        "click",
        () => (window.location.href = "/marketplace"),
      );
    document
      .getElementById("economyBtnDeposit")
      ?.addEventListener("click", () => this.openDepositModal());
    document
      .getElementById("econBtnConvert")
      ?.addEventListener("click", () => this.convertBridge());
  }

  openTransferModal() {
    NauraOS.showModal({
      title: "Transfer PD",
      content: `
        <div style="display:flex; flex-direction:column; gap:var(--space-4);">
          <div class="form-group">
            <label class="form-label">Penerima</label>
            <input type="text" id="modalTransferUser" class="form-input" placeholder="Username atau ID Discord" aria-label="Penerima">
          </div>
          <div class="form-group">
            <label class="form-label">Jumlah (PD)</label>
            <input type="number" id="modalTransferAmount" class="form-input" placeholder="1000" min="10" aria-label="Jumlah">
          </div>
          <div class="form-group">
            <label class="form-label">Catatan</label>
            <textarea id="modalTransferNote" class="form-textarea" rows="3" placeholder="Opsional" aria-label="Catatan"></textarea>
          </div>
        </div>
      `,
      actions: [
        { label: "Batal", variant: "btn-ghost", onClick: () => {} },
        {
          label: "Transfer",
          variant: "btn-primary",
          onClick: () => this.executeTransfer(),
        },
      ],
    });
  }

  executeTransfer() {
    const user = document.getElementById("modalTransferUser")?.value;
    const amount = parseInt(
      document.getElementById("modalTransferAmount")?.value,
    );
    if (!user || !amount || amount < 10) {
      NauraOS.showToast({
        title: "Error",
        message: "Isi penerima dan jumlah yang valid (min 10 PD)",
        type: "error",
      });
      return;
    }

    fetch("/api/economy/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: user,
        amount,
        note: document.getElementById("modalTransferNote")?.value || "",
        requestId:
          typeof crypto !== "undefined" &&
          typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `tx-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          NauraOS.showToast({
            title: "Berhasil",
            message: `Transfer ${amount} PD ke ${user}`,
            type: "success",
          });
          this.loadBalance();
        } else {
          NauraOS.showToast({
            title: "Gagal",
            message: data.error,
            type: "error",
          });
        }
      })
      .catch((err) => {
        NauraOS.showToast({
          title: "Error",
          message: "Gagal melakukan transfer",
          type: "error",
        });
      });
  }

  openDepositModal() {
    NauraOS.showModal({
      title: "Deposit Bank",
      content: `
        <div style="display:flex; flex-direction:column; gap:var(--space-4);">
          <div class="form-group">
            <label class="form-label">Jumlah (PD)</label>
            <input type="number" id="modalDepositAmount" class="form-input" placeholder="10000" min="100" aria-label="Jumlah deposit">
            <p class="form-hint">Bunga harian 0.5% · Max deposit 10M PD</p>
          </div>
        </div>
      `,
      actions: [
        { label: "Batal", variant: "btn-ghost", onClick: () => {} },
        {
          label: "Deposit",
          variant: "btn-primary",
          onClick: () => this.executeDeposit(),
        },
      ],
    });
  }

  executeDeposit() {
    const amount = parseInt(
      document.getElementById("modalDepositAmount")?.value,
    );
    if (!amount || amount < 100) {
      NauraOS.showToast({
        title: "Error",
        message: "Jumlah minimum 100 PD",
        type: "error",
      });
      return;
    }

    fetch("/api/economy/deposit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guildId: this.currentGuild, amount }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          NauraOS.showToast({
            title: " deposited",
            message: `${amount.toLocaleString()} PD masuk bank`,
            type: "success",
          });
          this.loadBalance();
        } else {
          NauraOS.showToast({
            title: "Gagal",
            message: data.error,
            type: "error",
          });
        }
      })
      .catch((err) => {
        NauraOS.showToast({
          title: "Error",
          message: "Gagal melakukan deposit",
          type: "error",
        });
      });
  }

  openWithdrawModal() {
    NauraOS.showModal({
      title: "Tarik Bank",
      content: `
        <div style="display:flex; flex-direction:column; gap:var(--space-4);">
          <div class="form-group">
            <label class="form-label">Jumlah (PD)</label>
            <input type="number" id="modalWithdrawAmount" class="form-input" placeholder="5000" min="100" aria-label="Jumlah tarik">
          </div>
        </div>
      `,
      actions: [
        { label: "Batal", variant: "btn-ghost", onClick: () => {} },
        {
          label: "Tarik",
          variant: "btn-primary",
          onClick: () => this.executeWithdraw(),
        },
      ],
    });
  }

  executeWithdraw() {
    const amount = parseInt(
      document.getElementById("modalWithdrawAmount")?.value,
    );
    if (!amount || amount < 100) {
      NauraOS.showToast({
        title: "Error",
        message: "Jumlah minimum 100 PD",
        type: "error",
      });
      return;
    }

    fetch("/api/economy/withdraw", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guildId: this.currentGuild, amount }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          NauraOS.showToast({
            title: "Berhasil",
            message: `${amount.toLocaleString()} PD ditarik dari bank`,
            type: "success",
          });
          this.loadBalance();
        } else {
          NauraOS.showToast({
            title: "Gagal",
            message: data.error,
            type: "error",
          });
        }
      })
      .catch((err) => {
        NauraOS.showToast({
          title: "Error",
          message: "Gagal melakukan penarikan",
          type: "error",
        });
      });
  }

  async claimDaily() {
    const btn = document.getElementById("econBtnDaily");
    if (btn) btn.disabled = true;
    try {
      const res = await fetch("/api/profile/daily", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        NauraOS.showToast({
          title: "Login Diperlukan",
          message:
            "Masuk lewat Discord terlebih dahulu untuk klaim hadiah harian.",
          type: "warning",
        });
        return;
      }
      if (res.ok && data?.success) {
        const amount = Number(data.amount || 0).toLocaleString("id-ID");
        const xpText = data.xp ? ` (+${data.xp} XP)` : "";
        NauraOS.showToast({
          title: "Daily Reward",
          message: `+${amount} ${data.currency || "SC"}${xpText}`,
          type: "success",
        });
        this.loadBalance();
      } else {
        NauraOS.showToast({
          title: "Daily Reward",
          message: data?.error || "Hadiah harian belum dapat diklaim saat ini.",
          type: res.status === 400 ? "warning" : "error",
        });
      }
    } catch (_err) {
      NauraOS.showToast({
        title: "Error",
        message: "Gagal klaim daily",
        type: "error",
      });
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  startWork() {
    NauraOS.showToast({
      title: "Kerja (Discord & Peta Adisha)",
      message:
        "Gunakan /survival work di Discord atau pilih lokasi kerja di Peta Adisha (/world).",
      type: "info",
      duration: 5500,
    });
  }

  convertBridge() {
    const amount = parseInt(document.getElementById("econBridgeAmount")?.value);
    if (!amount || amount < 1000) {
      NauraOS.showToast({
        title: "Error",
        message: "Minimum 1000 SC untuk konversi",
        type: "error",
      });
      return;
    }

    fetch("/api/economy/bridge/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guildId: this.currentGuild, amountSC: amount }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          NauraOS.showToast({
            title: "Konversi Berhasil",
            message: `${amount.toLocaleString()} SC → ${data.amountPD.toLocaleString()} PD`,
            type: "success",
          });
          document.getElementById("econBridgeAmount").value = "";
          document.getElementById("econBridgePreview").textContent = "";
        } else {
          NauraOS.showToast({
            title: "Gagal",
            message: data.error,
            type: "error",
          });
        }
      })
      .catch((err) => {
        NauraOS.showToast({
          title: "Error",
          message: "Gagal konversi",
          type: "error",
        });
      });
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.economyPage = new EconomyPage();
});
