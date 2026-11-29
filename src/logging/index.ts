import pino, { Logger, LevelWithSilent } from 'pino';

const LEVELS: readonly LevelWithSilent[] = [ 'trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent', ];

/** The level to use when LOG_LEVEL is not set. It is the live level, so an unset variable never logs more. */
export const DEFAULT_LOG_LEVEL: LevelWithSilent = 'warn';

/**
 * The lowest level that the service logs, from LOG_LEVEL. An unknown value stops the service at
 * startup: a typo must not change what the service logs without a sign.
 */
export function toLogLevel(value: string | undefined): LevelWithSilent {
  const level = value?.trim().toLowerCase();
  if (!level) {
    return DEFAULT_LOG_LEVEL;
  }
  if (!(LEVELS as readonly string[]).includes(level)) {
    throw new Error(`LOG_LEVEL is "${value}". Set it to one of: ${LEVELS.join(', ')}.`);
  }
  return level as LevelWithSilent;
}

// The modules make their loggers when they are imported, so the level is set here, at import.
// server.ts reads .env before it imports this module.
const root: Logger = pino({ level: toLogLevel(process.env.LOG_LEVEL), });

export function getLogger(name: string): Logger {
  return root.child({ name, });
}
