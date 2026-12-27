import crypto from "node:crypto";
import http from "node:http";
import { renderDashboardHtml } from "./dashboardHtml";
import { RecentActivityEvent, TimelineSegment } from "./history";
import { Logger } from "./logger";

export interface DashboardTargetRow {
  userId: string;
  displayName: string;
  username?: string;
  status: "online" | "offline" | "hidden";
  sessionsToday: number;
  totalOnlineFormatted: string;
  lastSeenFormatted?: string;
  timelineSegments: TimelineSegment[];
}

export interface HealthSnapshot {
  connected: boolean;
  paused: boolean;
  trackedTargets: number;
  onlineTargets: number;
  timezone: string;
  locale: string;
  quietHours: string | null;
  targets: DashboardTargetRow[];
  recentEvents: RecentActivityEvent[];
}

export interface HealthServerHandlers {
  getSnapshot: () => HealthSnapshot;
  setPaused: (paused: boolean) => void;
  sendSummary: () => Promise<void>;
  exportCsv: () => string;
  addTarget?: (target: string) => Promise<DashboardTargetRow>;
  removeTarget?: (identifier: string) => Promise<boolean>;
}

export interface HealthServerOptions {
  enableDashboard: boolean;
  dashboardToken?: string;
}

/**
 * Verifies bearer/header/query token in constant time when DASHBOARD_TOKEN is configured.
 */
export function isDashboardAuthorized(
  req: http.IncomingMessage,
  urlObj: URL,
  expectedToken: string | undefined
): boolean {
  if (!expectedToken) {
    return true;
  }

  const authHeader = req.headers.authorization ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const headerToken = typeof req.headers["x-dashboard-token"] === "string"
    ? req.headers["x-dashboard-token"].trim()
    : "";
  const queryToken = urlObj.searchParams.get("token") ?? "";
  const provided = bearer || headerToken || queryToken;
  if (!provided) {
    return false;
  }

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

async function readJsonBody(req: http.IncomingMessage, maxBytes = 4096): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("Request body too large");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    return {};
  }
  return JSON.parse(raw) as Record<string, unknown>;
}

/**
 * Starts the HTTP server providing /health readiness JSON and the optional Web Dashboard + API.
 */
export function startHealthServer(
  host: string,
  port: number,
  handlers: HealthServerHandlers,
  logger: Logger,
  options: HealthServerOptions = { enableDashboard: true }
): http.Server {
  const startedAt = Date.now();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const urlPath = reqUrl.pathname;

    if (req.method === "GET" && urlPath === "/health") {
      const snap = handlers.getSnapshot();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "tg-online-notifier",
          connected: snap.connected,
          paused: snap.paused,
          trackedTargets: snap.trackedTargets,
          onlineTargets: snap.onlineTargets,
          uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        })
      );
      return;
    }

    if (req.method === "GET" && urlPath === "/") {
      if (!options.enableDashboard) {
        const snap = handlers.getSnapshot();
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: true,
            service: "tg-online-notifier",
            connected: snap.connected,
            uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
          })
        );
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderDashboardHtml(Boolean(options.dashboardToken)));
      return;
    }

    if (options.enableDashboard && urlPath.startsWith("/api/")) {
      if (!isDashboardAuthorized(req, reqUrl, options.dashboardToken)) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Unauthorized" }));
        return;
      }

      if (req.method === "GET" && urlPath === "/api/status") {
        const snap = handlers.getSnapshot();
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: true,
            connected: snap.connected,
            paused: snap.paused,
            timezone: snap.timezone,
            locale: snap.locale,
            quietHours: snap.quietHours,
            uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
            targets: snap.targets,
            recentEvents: snap.recentEvents,
          })
        );
        return;
      }

      if (req.method === "POST" && urlPath === "/api/targets" && handlers.addTarget) {
        try {
          const body = await readJsonBody(req);
          const rawTarget = typeof body.target === "string" ? body.target.trim() : "";
          if (!rawTarget) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "target is required" }));
            return;
          }
          const created = await handlers.addTarget(rawTarget);
          res.writeHead(201, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, target: created }));
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: msg }));
        }
        return;
      }

      if (req.method === "DELETE" && urlPath.startsWith("/api/targets/") && handlers.removeTarget) {
        const identifier = decodeURIComponent(urlPath.slice("/api/targets/".length)).trim();
        if (!identifier) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Target identifier is required" }));
          return;
        }
        const removed = await handlers.removeTarget(identifier);
        res.writeHead(removed ? 200 : 404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: removed, ...(removed ? {} : { error: "Target not found" }) }));
        return;
      }

      if (req.method === "POST" && urlPath === "/api/pause") {
        handlers.setPaused(true);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, paused: true }));
        return;
      }

      if (req.method === "POST" && urlPath === "/api/resume") {
        handlers.setPaused(false);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, paused: false }));
        return;
      }

      if (req.method === "POST" && urlPath === "/api/summary") {
        try {
          await handlers.sendSummary();
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: msg }));
        }
        return;
      }

      if (req.method === "GET" && urlPath === "/api/export.csv") {
        const csv = handlers.exportCsv();
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tg-presence-history.csv"',
        });
        res.end(csv);
        return;
      }
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Not Found" }));
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.warn(
        `Port ${port} is already in use; HTTP server disabled. Set PORT=3001 (or another free port) in .env if needed.`
      );
      return;
    }
    logger.error(`HTTP server error: ${err.message}`);
  });

  server.listen(port, host, () => {
    const label = options.enableDashboard ? "Dashboard & health" : "Health";
    logger.info(`${label} server listening on http://${host}:${port}/`);
  });

  return server;
}
