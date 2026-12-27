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
      max-width: 1060px;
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
    .sub { color: var(--muted); font-size: 0.86rem; }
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
      font-size: 0.86rem;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    button:hover, .btn:hover { border-color: var(--accent); }
    button.primary { background: #0284c7; border-color: #0284c7; }
    button.warn { background: #78350f; border-color: #b45309; }
    button.danger-sm {
      padding: 4px 9px;
      font-size: 0.78rem;
      background: rgba(239, 68, 68, 0.14);
      border-color: rgba(239, 68, 68, 0.35);
      color: #fca5a5;
    }
    button.danger-sm:hover { border-color: var(--red); }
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
      margin-bottom: 16px;
    }
    .metric-label { color: var(--muted); font-size: 0.8rem; }
    .metric-val { font-size: 1.45rem; font-weight: 700; margin-top: 4px; }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }
    .add-form {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .add-form input {
      width: 240px;
      margin: 0;
      padding: 7px 11px;
      font-size: 0.86rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      text-align: left;
      padding: 12px 10px;
      border-bottom: 1px solid var(--border);
      font-size: 0.9rem;
      vertical-align: middle;
    }
    th { color: var(--muted); font-weight: 600; font-size: 0.78rem; text-transform: uppercase; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .b-online { background: rgba(34, 197, 94, 0.16); color: #4ade80; }
    .b-offline { background: rgba(148, 163, 184, 0.16); color: #cbd5e1; }
    .b-hidden { background: rgba(245, 158, 11, 0.16); color: #fbbf24; }
    .timeline-track {
      position: relative;
      height: 12px;
      min-width: 140px;
      background: #0b1020;
      border: 1px solid var(--border);
      border-radius: 999px;
      overflow: hidden;
    }
    .timeline-seg {
      position: absolute;
      top: 0;
      bottom: 0;
      background: linear-gradient(90deg, #22c55e, #38bdf8);
      border-radius: 999px;
      min-width: 3px;
    }
    .timeline-axis {
      display: flex;
      justify-content: space-between;
      font-size: 0.68rem;
      color: var(--muted);
      margin-top: 2px;
    }
    .events-list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 260px;
      overflow-y: auto;
    }
    .events-list li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 8px 4px;
      border-bottom: 1px solid rgba(36, 49, 84, 0.6);
      font-size: 0.86rem;
    }
    .events-list li:last-child { border-bottom: none; }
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
      z-index: 99;
    }
    .empty { color: var(--muted); text-align: center; padding: 20px; }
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
      <div class="card" style="margin-bottom:0;">
        <div class="metric-label">Telegram Connection</div>
        <div class="metric-val" id="mConn">—</div>
      </div>
      <div class="card" style="margin-bottom:0;">
        <div class="metric-label">Tracked Targets</div>
        <div class="metric-val" id="mTargets">0</div>
      </div>
      <div class="card" style="margin-bottom:0;">
        <div class="metric-label">Currently Online</div>
        <div class="metric-val" id="mOnline">0</div>
      </div>
      <div class="card" style="margin-bottom:0;">
        <div class="metric-label">Uptime</div>
        <div class="metric-val" id="mUptime">0s</div>
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        <h3 style="margin:0;font-size:1rem;">Tracked Users (Today)</h3>
        <form class="add-form" onsubmit="addTarget(event)">
          <input id="newTargetInput" type="text" placeholder="@username, +phone, or ID" />
          <button type="submit" class="primary">+ Add Target</button>
        </form>
      </div>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Status</th>
              <th>24h Activity</th>
              <th>Sessions</th>
              <th>Online Time</th>
              <th>Last Activity</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="targetsBody">
            <tr><td colspan="7" class="empty">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 10px;font-size:1rem;">Recent Activity</h3>
      <ul id="eventsList" class="events-list">
        <li class="empty">No events recorded yet.</li>
      </ul>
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
      setTimeout(() => { el.style.display = "none"; }, 3200);
    }

    function formatUptime(sec) {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      return [h ? h + "h" : "", m ? m + "m" : "", s + "s"].filter(Boolean).join(" ");
    }

    function escapeHtml(s) {
      return String(s ?? "")
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;");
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

    function renderTimeline(segs) {
      const bars = (segs || []).map(s =>
        "<div class='timeline-seg' style='left:" + Number(s.startPct) + "%;width:" + Number(s.widthPct) + "%' title='" + escapeHtml(s.label) + "'></div>"
      ).join("");
      return "<div class='timeline-track'>" + bars + "</div>" +
             "<div class='timeline-axis'><span>00:00</span><span>12:00</span><span>24:00</span></div>";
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
        " | Locale: " + (data.locale || "en").toUpperCase() +
        (data.quietHours ? " | Quiet Hours: " + data.quietHours : "") +
        (currentPaused ? " | ⏸ PAUSED" : "");

      const body = document.getElementById("targetsBody");
      if (!data.targets.length) {
        body.innerHTML = '<tr><td colspan="7" class="empty">No targets configured.</td></tr>';
      } else {
        body.innerHTML = data.targets.map(t => {
          const badgeClass = t.status === "online" ? "b-online" : t.status === "offline" ? "b-offline" : "b-hidden";
          const badgeText = t.status === "online" ? "🟢 Online" : t.status === "offline" ? "⚪ Offline" : "⚠️ Hidden";
          const handle = t.username ? "@" + escapeHtml(t.username) : "ID: " + escapeHtml(t.userId);
          return "<tr>" +
            "<td><strong>" + escapeHtml(t.displayName) + "</strong><div class='sub'>" + handle + "</div></td>" +
            "<td><span class='badge " + badgeClass + "'>" + badgeText + "</span></td>" +
            "<td>" + renderTimeline(t.timelineSegments) + "</td>" +
            "<td>" + escapeHtml(t.sessionsToday) + "</td>" +
            "<td><code>" + escapeHtml(t.totalOnlineFormatted) + "</code></td>" +
            "<td class='sub'>" + escapeHtml(t.lastSeenFormatted || "—") + "</td>" +
            "<td><button class='danger-sm' onclick='removeTarget(" + JSON.stringify(t.userId) + ")'>✕</button></td>" +
            "</tr>";
        }).join("");
      }

      const eventsEl = document.getElementById("eventsList");
      const events = data.recentEvents || [];
      if (!events.length) {
        eventsEl.innerHTML = '<li class="empty">No events recorded yet.</li>';
      } else {
        eventsEl.innerHTML = events.map(ev => {
          const icon = ev.eventType === "online" ? "🟢" : "⚪";
          const action = ev.eventType === "online" ? "came online" : "went offline" + (ev.durationFormatted ? " (" + escapeHtml(ev.durationFormatted) + ")" : "");
          return "<li>" +
            "<span>" + icon + " <strong>" + escapeHtml(ev.displayName) + "</strong> " + action + "</span>" +
            "<span class='sub'>" + escapeHtml(ev.formattedTime) + "</span>" +
            "</li>";
        }).join("");
      }
    }

    async function addTarget(e) {
      e.preventDefault();
      const input = document.getElementById("newTargetInput");
      const target = input.value.trim();
      if (!target) return;
      const res = await apiFetch("/api/targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("Error: " + (json.error || "Failed to add target"));
        return;
      }
      input.value = "";
      showToast("Added " + json.target.displayName);
      await refresh();
    }

    async function removeTarget(userId) {
      const res = await apiFetch("/api/targets/" + encodeURIComponent(userId), { method: "DELETE" });
      if (res.ok) {
        showToast("Target removed");
        await refresh();
      } else {
        showToast("Failed to remove target");
      }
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
