import pino from "pino";

export interface AppLogger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  debug(message: string, meta?: Record<string, unknown>): void;
}

export function createLogger(level: string): AppLogger {
  const logger = pino({
    level,
    redact: {
      paths: [
        "password",
        "*.password",
        "token",
        "*.token",
        "access_token",
        "*.access_token",
        "authorization",
        "req.headers.authorization",
        "req.headers.cookie",
        "serviceRoleKey",
      ],
      censor: "[REDACTED]",
    },
  });

  return {
    info: (message, meta) => logger.info(meta ?? {}, message),
    warn: (message, meta) => logger.warn(meta ?? {}, message),
    error: (message, meta) => logger.error(meta ?? {}, message),
    debug: (message, meta) => logger.debug(meta ?? {}, message),
  };
}
