export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
};

export function normalizeLogLevel(raw?: string): LogLevel {
  const upper = (raw ?? "INFO").trim().toUpperCase();
  if (upper === "DEBUG" || upper === "INFO" || upper === "WARN" || upper === "ERROR") {
    return upper;
  }
  if (upper === "WARNING") {
    return "WARN";
  }
  return "INFO";
}

export class Logger {
  private minWeight: number;

  constructor(level: LogLevel = "INFO", private readonly scope = "notifier") {
    this.minWeight = LEVEL_WEIGHT[level];
  }

  setLevel(level: LogLevel): void {
    this.minWeight = LEVEL_WEIGHT[level];
  }

  private log(level: LogLevel, message: string): void {
    if (LEVEL_WEIGHT[level] < this.minWeight) {
      return;
    }
    const ts = new Date().toISOString();
    const line = `${ts} | ${level.padEnd(5)} | ${this.scope} | ${message}`;
    if (level === "ERROR") {
      console.error(line);
    } else if (level === "WARN") {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  debug(message: string): void {
    this.log("DEBUG", message);
  }

  info(message: string): void {
    this.log("INFO", message);
  }

  warn(message: string): void {
    this.log("WARN", message);
  }

  error(message: string): void {
    this.log("ERROR", message);
  }
}
