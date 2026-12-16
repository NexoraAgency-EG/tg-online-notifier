/**
 * Self-contained responsive Web Dashboard HTML (zero external CDN dependencies).
 */
export function renderDashboardHtml(requiresToken: boolean): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>tg-online-notifier — Dashboard</title>
  <style>
    :root {
      --bg: #0b1020;
      --card: #121a30;
      --border: #243154;
      --text: #e6ecff;
      --muted: #93a3c8;
      --accent: #38bdf8;
      --green: #22c55e;
      --amber: #f59e0b;
      --red: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 16px 48px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
    }
    h1 {
      font-size: 1.35rem;
      margin: 0;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .sub { color: var(--muted); font-size: 0.88rem; }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    button, .btn {
      background: #1b2746;
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 0.88rem;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    button:hover, .btn:hover { border-color: var(--accent); }
    button.primary { background: #0284c7; border-color: #0284c7; }
    button.warn { background: #78350f; border-color: #b45309; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 12px;
      margin-bottom: 20px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
    }
    .metric-label { color: var(--muted); font-size: 0.8rem; }
    .metric-val { font-size: 1.45rem; font-weight: 700; margin-top: 4px; }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      text-align: left;
      padding: 12px 10px;
      border-bottom: 1px solid var(--border);
      font-size: 0.92rem;
    }
    th { color: var(--muted); font-weight: 600; font-size: 0.8rem; text-transform: uppercase; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
    }
    .b-online { background: rgba(34, 197, 94, 0.16); color: #4ade80; }
    .b-offline { background: rgba(148, 163, 184, 0.16); color: #cbd5e1; }
    .b-hidden { background: rgba(245, 158, 11, 0.16); color: #fbbf24; }
    .banner {
      background: rgba(56, 189, 248, 0.12);
      border: 1px solid rgba(56, 189, 248, 0.35);
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 0.86rem;
      margin-bottom: 16px;
      display: none;
    }
    .auth-box {
      max-width: 380px;
      margin: 80px auto;
    }
    input {
      width: 100%;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #0b1020;
      color: var(--text);
      margin: 10px 0 12px;
    }
    .toast {
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: #1e293b;
      border: 1px solid var(--accent);
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 0.86rem;
      display: none;
    }
    .empty { color: var(--muted); text-align: center; padding: 24px; }
  </style>
</head>
<body>
  <div id="authView" class="wrap auth-box" style="display:none;">
    <div class="card">
      <h2 style="margin-top:0;">🔐 Dashboard Access</h2>
      <p class="sub">Enter your <code>DASHBOARD_TOKEN</code> to continue.</p>
      <input id="tokenInput" type="password" placeholder="DASHBOARD_TOKEN" />
      <button class="primary" style="width:100%;justify-content:center;" onclick="saveToken()">Unlock Dashboard</button>
      <p id="authErr" class="sub" style="color:#f87171;margin-bottom:0;"></p>
    </div>
  </div>

  <div id="mainView" class="wrap" style="display:none;">
    <header>
      <div>
        <h1>📡 tg-online-notifier</h1>
        <div class="sub" id="subtitle">Loading status...</div>
      </div>
      <div class="actions">
        <button id="pauseBtn" onclick="togglePause()">⏸ Pause</button>
        <button onclick="sendSummary()">📊 Send Summary</button>
        <button onclick="exportCsv()">⬇ Export CSV</button>
        <button class="primary" onclick="refresh()">↻ Refresh</button>
      </div>
    </header>

    <div id="publicHint" class="banner">
      💡 Tip: Set <code>DASHBOARD_TOKEN</code> in <code>.env</code> before exposing this dashboard publicly.
    </div>

    <div class="grid">
      <div class="card">
        <div class="metric-label">Telegram Connection</div>
        <div class="metric-val" id="mConn">—</div>
      </div>
      <div class="card">
        <div class="metric-label">Tracked Targets</div>
        <div class="metric-val" id="mTargets">0</div>
      </div>
      <div class="card">
        <div class="metric-label">Currently Online</div>
        <div class="metric-val" id="mOnline">0</div>
      </div>
      <div class="card">
        <div class="metric-label">Uptime</div>
        <div class="metric-val" id="mUptime">0s</div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 10px;font-size:1rem;">Tracked Users (Today)</h3>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Status</th>
              <th>Sessions</th>
              <th>Online Time</th>
              <th>Last Activity</th>
            </tr>
          </thead>
          <tbody id="targetsBody">
            <tr><td colspan="5" class="empty">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <script>
    const REQUIRES_TOKEN = ${requiresToken ? "true" : "false"};
    let currentPaused = false;

    function getToken() {
      const urlToken = new URLSearchParams(location.search).get("token");
      if (urlToken) {
        sessionStorage.setItem("tg_dash_token", urlToken);
      }
      return sessionStorage.getItem("tg_dash_token") || "";
    }

    function showToast(msg) {
      const el = document.getElementById("toast");
      el.textContent = msg;
      el.style.display = "block";
      setTimeout(() => { el.style.display = "none"; }, 3000);
    }

    function formatUptime(sec) {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      return [h ? h + "h" : "", m ? m + "m" : "", s + "s"].filter(Boolean).join(" ");
    }

    function escapeHtml(s) {
      return String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    }

    async function apiFetch(path, opts = {}) {
      const headers = new Headers(opts.headers || {});
      const tok = getToken();
      if (tok) headers.set("Authorization", "Bearer " + tok);
      const res = await fetch(path, { ...opts, headers });
      if (res.status === 401) {
        document.getElementById("mainView").style.display = "none";
        document.getElementById("authView").style.display = "block";
        throw new Error("Unauthorized");
      }
      return res;
    }

    async function saveToken() {
      const val = document.getElementById("tokenInput").value.trim();
      if (!val) return;
      sessionStorage.setItem("tg_dash_token", val);
      document.getElementById("authErr").textContent = "";
      try {
        await refresh();
      } catch {
        document.getElementById("authErr").textContent = "Invalid token.";
      }
    }

    async function refresh() {
      const res = await apiFetch("/api/status");
      const data = await res.json();
      document.getElementById("authView").style.display = "none";
      document.getElementById("mainView").style.display = "block";

      if (!REQUIRES_TOKEN && !["localhost", "127.0.0.1"].includes(location.hostname)) {
        document.getElementById("publicHint").style.display = "block";
      }

      currentPaused = Boolean(data.paused);
      const pauseBtn = document.getElementById("pauseBtn");
      pauseBtn.textContent = currentPaused ? "▶ Resume" : "⏸ Pause";
      pauseBtn.className = currentPaused ? "warn" : "";

      document.getElementById("mConn").textContent = data.connected ? "🟢 Connected" : "🔴 Disconnected";
      document.getElementById("mTargets").textContent = String(data.targets.length);
      document.getElementById("mOnline").textContent = String(data.targets.filter(t => t.status === "online").length);
      document.getElementById("mUptime").textContent = formatUptime(data.uptimeSeconds || 0);
      document.getElementById("subtitle").textContent =
        "Timezone: " + data.timezone +
        (data.quietHours ? " | Quiet Hours: " + data.quietHours : "") +
        (currentPaused ? " | ⏸ PAUSED" : "");

      const body = document.getElementById("targetsBody");
      if (!data.targets.length) {
        body.innerHTML = '<tr><td colspan="5" class="empty">No targets configured.</td></tr>';
        return;
      }

      body.innerHTML = data.targets.map(t => {
        const badgeClass = t.status === "online" ? "b-online" : t.status === "offline" ? "b-offline" : "b-hidden";
        const badgeText = t.status === "online" ? "🟢 Online" : t.status === "offline" ? "⚪ Offline" : "⚠️ Hidden";
        const handle = t.username ? "@" + escapeHtml(t.username) : "ID: " + escapeHtml(t.userId);
        return "<tr>" +
          "<td><strong>" + escapeHtml(t.displayName) + "</strong><div class='sub'>" + handle + "</div></td>" +
          "<td><span class='badge " + badgeClass + "'>" + badgeText + "</span></td>" +
          "<td>" + escapeHtml(t.sessionsToday) + "</td>" +
          "<td><code>" + escapeHtml(t.totalOnlineFormatted) + "</code></td>" +
          "<td class='sub'>" + escapeHtml(t.lastSeenFormatted || "—") + "</td>" +
          "</tr>";
      }).join("");
    }

    async function togglePause() {
      const endpoint = currentPaused ? "/api/resume" : "/api/pause";
      await apiFetch(endpoint, { method: "POST" });
      showToast(currentPaused ? "Alerts resumed" : "Alerts paused");
      await refresh();
    }

    async function sendSummary() {
      const res = await apiFetch("/api/summary", { method: "POST" });
      if (res.ok) showToast("Daily summary sent!");
      else showToast("Failed to send summary");
    }

    async function exportCsv() {
      const res = await apiFetch("/api/export.csv");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "tg-presence-history.csv";
      a.click();
      URL.revokeObjectURL(url);
    }

    if (REQUIRES_TOKEN && !getToken()) {
      document.getElementById("authView").style.display = "block";
    } else {
      refresh().catch(() => {});
    }
    setInterval(() => {
      if (document.getElementById("mainView").style.display !== "none") {
        refresh().catch(() => {});
      }
    }, 5000);
  </script>
</body>
</html>`;
}
