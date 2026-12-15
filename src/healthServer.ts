import http from "node:http";
import { Logger } from "./logger";

export interface HealthSnapshot {
  connected: boolean;
  trackedTargets: number;
  onlineTargets: number;
}

/**
 * Starts a lightweight HTTP server exposing GET / and GET /health.
 * Useful for Node.js shared hosting (Passenger) and PaaS readiness probes.
 */
export function startHealthServer(
  host: string,
  port: number,
  getSnapshot: () => HealthSnapshot,
  logger: Logger
): http.Server {
  const startedAt = Date.now();

  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0];
    if (req.method !== "GET" || (urlPath !== "/" && urlPath !== "/health")) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Not Found" }));
      return;
    }

    const snap = getSnapshot();
    const body = {
      ok: true,
      service: "tg-online-notifier",
      connected: snap.connected,
      trackedTargets: snap.trackedTargets,
      onlineTargets: snap.onlineTargets,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    };

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.warn(
        `Port ${port} is already in use; health server disabled. Set PORT=3001 (or another free port) in .env if needed.`
      );
      return;
    }
    logger.error(`Health HTTP server error: ${err.message}`);
  });

  server.listen(port, host, () => {
    logger.info(`Health server listening on http://${host}:${port}/health`);
  });

  return server;
}
