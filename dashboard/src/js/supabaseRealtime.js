/**
 * supabaseRealtime.js - Modul Telemetri & HUD Realtime Supabase untuk Dashboard.
 *
 * Menampilkan status latensi database cloud Supabase, pill koneksi pada header,
 * modal inspeksi konektivitas, serta mendengarkan stream snapshot telemetri Server-Sent Events (SSE).
 */

(function () {
  "use strict";

  // ── 1. Status Pill Supabase ───────────────────────────────────────
  // Dihapus dari header utama agar header lega dan tidak berdesakan (hanya penanda deskriptif).
  // Modal tetap dapat dipanggil secara programmatic via window.showSupabaseModal.
  function mountHeaderPill() {
    const existingPill = document.getElementById("supabasePill");
    if (existingPill) existingPill.remove();
  }
  window.showSupabaseModal = showSupabaseModal;

  // ── 2. Modal Informasi & Uji Latensi Koneksi ───────────────────────
  function showSupabaseModal() {
    let modalElement = document.getElementById("supabaseModal");
    if (!modalElement) {
      modalElement = document.createElement("div");
      modalElement.id = "supabaseModal";
      modalElement.style.cssText = `
                position: fixed;
                inset: 0;
                background: rgba(4, 6, 14, 0.85);
                backdrop-filter: blur(12px);
                z-index: 2000;
                display: flex;
                align-items: center;
                justify-content: center;
                opacity: 0;
                pointer-events: none;
                transition: opacity 0.25s ease;
            `;
      modalElement.innerHTML = `
                <div style="background: linear-gradient(180deg, #10162a 0%, #080c18 100%); border: 1px solid var(--border-medium, rgba(255,255,255,0.15)); border-radius: 20px; width: 440px; max-width: 90vw; padding: 26px; box-shadow: 0 20px 50px rgba(0,0,0,0.7);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span style="font-size:22px;">⚡</span>
                            <div>
                                <div style="font-family:var(--font-heading, sans-serif);font-size:17px;font-weight:700;color:#fff;">Naura Cloud Telemetry</div>
                                <div style="font-size:11px;color:#94a3b8;">Status Konektivitas & Telemetri Realtime</div>
                            </div>
                        </div>
                        <button type="button" id="closeSbModal" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">&times;</button>
                    </div>

                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
                        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);padding:12px;border-radius:10px;">
                            <div style="font-size:10px;color:#64748b;text-transform:uppercase;">Status Engine</div>
                            <div id="modalStatus" style="font-size:13px;color:#94a3b8;font-weight:700;font-family:var(--font-mono, monospace);margin-top:2px;">Belum diperiksa</div>
                        </div>
                        <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);padding:12px;border-radius:10px;">
                            <div style="font-size:10px;color:#64748b;text-transform:uppercase;">Latensi Ping</div>
                            <div id="modalLatency" style="font-size:13px;color:#22d3ee;font-weight:700;font-family:var(--font-mono, monospace);margin-top:2px;">-</div>
                        </div>
                    </div>

                    <div style="font-size:12px;color:#94a3b8;line-height:1.6;margin-bottom:20px;display:flex;flex-direction:column;gap:6px;font-family:var(--font-mono, monospace);">
                        <div>- Arsitektur: <b style="color:#fff;">Naura Cloud Database (PostgreSQL)</b></div>
                        <div>- Protokol Stream: <b style="color:#f472b6;">Server-Sent Events (SSE) & Socket.IO</b></div>
                        <div>- Sinkronisasi Tabel: <b style="color:#fff;">user_profiles, UserSurvivals, server_treasuries</b></div>
                    </div>

                    <button type="button" id="btnSbPingTest" style="width:100%;padding:10px;border-radius:10px;background:var(--primary, #f472b6);border:none;color:#fff;font-weight:600;font-size:13px;cursor:pointer;">
                        Uji Ping Database Sekarang
                    </button>
                </div>
            `;
      document.body.appendChild(modalElement);

      modalElement.querySelector("#closeSbModal").onclick = () => {
        modalElement.style.opacity = "0";
        modalElement.style.pointerEvents = "none";
      };
      modalElement.onclick = (clickEvent) => {
        if (clickEvent.target === modalElement) {
          modalElement.style.opacity = "0";
          modalElement.style.pointerEvents = "none";
        }
      };
      modalElement.querySelector("#btnSbPingTest").onclick = async () => {
        const buttonPingTest = modalElement.querySelector("#btnSbPingTest");
        buttonPingTest.textContent = "Menguji latensi...";
        try {
          const response = await fetch("/api/supabase/status");
          if (!response.ok) throw new Error("Status tidak tersedia");
          const statusPayload = await response.json();
          const latencyValue = statusPayload?.supabase?.latencyMs;
          if (
            !statusPayload?.success ||
            !statusPayload?.supabase?.connected ||
            !Number.isFinite(latencyValue)
          ) {
            throw new Error("Database belum terhubung");
          }
          modalElement.querySelector("#modalStatus").textContent = "Terhubung";
          modalElement.querySelector("#modalLatency").textContent =
            `${latencyValue} ms`;
          buttonPingTest.textContent = `Selesai! Ping: ${latencyValue}ms`;
          setTimeout(() => {
            buttonPingTest.textContent = "Uji Ping Database Sekarang";
          }, 2000);
        } catch (_) {
          modalElement.querySelector("#modalStatus").textContent =
            "Tidak tersedia";
          modalElement.querySelector("#modalLatency").textContent = "-";
          buttonPingTest.textContent = "Uji gagal. Coba lagi";
          setTimeout(() => {
            buttonPingTest.textContent = "Uji Ping Database Sekarang";
          }, 2000);
        }
      };
    }

    modalElement.style.opacity = "1";
    modalElement.style.pointerEvents = "auto";
  }

  // ── 3. Koneksi Server-Sent Events (SSE) ────────────────────────────
  function openSSEConnection() {
    try {
      const eventSourceStream = new EventSource("/api/realtime/stream");

      eventSourceStream.addEventListener("snapshot", (event) => {
        try {
          const parsedPayload = JSON.parse(event.data);
          updateDOMWithRealtimeData(parsedPayload);
          window.dispatchEvent(
            new CustomEvent("supabase:snapshot", { detail: parsedPayload }),
          );
        } catch (_) {}
      });

      const markUnavailable = () => {
        const statusElement = document.getElementById("supabaseStatusText");
        const pingElement = document.getElementById("supabasePingText");
        if (statusElement) statusElement.textContent = "Data belum tersedia";
        if (pingElement) pingElement.textContent = "";
        document.querySelectorAll("[data-realtime]").forEach((el) => {
          el.textContent = "-";
        });
      };
      eventSourceStream.addEventListener("unavailable", markUnavailable);
      eventSourceStream.onerror = markUnavailable;
    } catch (_) {}
  }

  function initSSE() {
    if (!window.EventSource) return;
    if (typeof window.fetch !== "function") {
      openSSEConnection();
      return;
    }
    window
      .fetch("/auth/status", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((auth) => {
        if (auth && auth.authenticated) {
          openSSEConnection();
        }
      })
      .catch(() => {});
  }

  // ── 4. Sinkronisasi Data Realtime ke Elemen Halaman ────────────────
  function updateDOMWithRealtimeData(telemetryPayload) {
    if (!telemetryPayload) return;

    // Perbarui teks status pada header pill
    const pingElement = document.getElementById("supabasePingText");
    if (pingElement && telemetryPayload.supabase?.latencyMs) {
      pingElement.textContent = `(${telemetryPayload.supabase.latencyMs}ms)`;
    }

    if (telemetryPayload.overview) {
      const overview = telemetryPayload.overview;
      const usersElement = document.getElementById("statUsers");
      if (usersElement && overview.registeredUsers !== undefined) {
        usersElement.textContent =
          overview.registeredUsers.toLocaleString("id-ID");
      }

      const serversElement = document.getElementById("statServers");
      if (serversElement && overview.activeGuilds !== undefined) {
        serversElement.textContent =
          overview.activeGuilds.toLocaleString("id-ID");
      }

      // Bindings berbasis atribut data-realtime
      document.querySelectorAll('[data-realtime="users"]').forEach((el) => {
        if (overview.registeredUsers !== undefined) {
          el.textContent = overview.registeredUsers.toLocaleString("id-ID");
        }
      });
      document.querySelectorAll('[data-realtime="survival"]').forEach((el) => {
        if (overview.activeSurvivalPlayers !== undefined) {
          el.textContent =
            overview.activeSurvivalPlayers.toLocaleString("id-ID");
        }
      });
      document.querySelectorAll('[data-realtime="nsf"]').forEach((el) => {
        if (overview.treasuryPoolNsf !== undefined) {
          el.textContent = `${overview.treasuryPoolNsf.toLocaleString("id-ID")} SC`;
        }
      });
      document.querySelectorAll('[data-realtime="nc"]').forEach((el) => {
        if (overview.treasuryPoolNc !== undefined) {
          el.textContent = `${overview.treasuryPoolNc.toLocaleString("id-ID")} PD`;
        }
      });
      document.querySelectorAll('[data-realtime="tickets"]').forEach((el) => {
        if (overview.openTickets !== undefined) {
          el.textContent = overview.openTickets.toLocaleString("id-ID");
        }
      });
      document.querySelectorAll('[data-realtime="latency"]').forEach((el) => {
        el.textContent = telemetryPayload.supabase?.latencyMs ?? "-";
      });
    }
  }

  // Inisialisasi saat DOM siap
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      mountHeaderPill();
      initSSE();
    });
  } else {
    mountHeaderPill();
    initSSE();
  }
})();
