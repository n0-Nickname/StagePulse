export const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
} as const;

export type LogLevel = keyof typeof LOG_LEVELS;

const DEV_COLORS: Record<LogLevel, string> = {
  debug: 'color: #9CA3AF',
  info: 'color: #38BDF8',
  warn: 'color: #F59E0B; font-weight: 600',
  error: 'color: #EF4444; font-weight: 700',
};

export interface LoggerConfig {
  env: 'dev' | 'prod';
  level: LogLevel;
  threshold: number;
}

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
}

function normalizeEnv(rawEnv: unknown, isDevDefault: boolean): 'dev' | 'prod' {
  const val = String(rawEnv ?? '').trim().toLowerCase();
  if (val === 'prod' || val === 'production') return 'prod';
  if (val === 'dev' || val === 'development') return 'dev';
  return isDevDefault ? 'dev' : 'prod';
}

function isLogLevel(val: string): val is LogLevel {
  return Object.prototype.hasOwnProperty.call(LOG_LEVELS, val);
}

export function getLoggerConfig(): LoggerConfig {
  const metaEnv: Record<string, unknown> =
    (typeof import.meta !== 'undefined' && (import.meta.env as Record<string, unknown> | undefined)) || {};
  const env = normalizeEnv(metaEnv['VITE_APP_ENV'], Boolean(metaEnv['DEV']));
  const defaultLevel: LogLevel = env === 'dev' ? 'debug' : 'warn';
  const rawLevel = String(metaEnv['VITE_LOG_LEVEL'] ?? '').trim().toLowerCase();
  const level: LogLevel = isLogLevel(rawLevel) ? rawLevel : defaultLevel;
  return {
    env,
    level,
    threshold: LOG_LEVELS[level],
  };
}

function serializeValue(val: unknown, seen: WeakSet<object>): unknown {
  if (val instanceof Error) {
    return {
      name: val.name,
      message: val.message,
      stack: val.stack,
    };
  }
  if (typeof val === 'bigint') {
    return val.toString();
  }
  if (val && typeof val === 'object') {
    if (seen.has(val)) return '[Circular]';
    seen.add(val);
    if (Array.isArray(val)) {
      return val.map((item) => serializeValue(item, seen));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = serializeValue(v, seen);
    }
    return out;
  }
  return val;
}

function serializeMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const result = serializeValue(meta, new WeakSet());
  return result && typeof result === 'object' && !Array.isArray(result)
    ? (result as Record<string, unknown>)
    : {};
}

export function createLogger(tag: string): Logger {
  const cleanTag = String(tag || 'App').replace(/^\[|\]$/g, '');

  const emit = (level: LogLevel, msg: string, meta?: Record<string, unknown>) => {
    const { env, threshold } = getLoggerConfig();
    if (LOG_LEVELS[level] < threshold) return;

    const ts = new Date().toISOString();
    const safeMeta = serializeMeta(meta);

    if (env === 'prod') {
      const payload = JSON.stringify({
        ts,
        level,
        logger: cleanTag,
        msg,
        ...safeMeta,
      });
      const sink =
        level === 'error'
          ? console.error
          : level === 'warn'
            ? console.warn
            : console.log;
      sink(payload);
      return;
    }

    const header = `%c${ts} [${level.toUpperCase()}] [${cleanTag}] ${msg}`;
    const style = DEV_COLORS[level];
    const sink = console[level] || console.log;
    if (Object.keys(safeMeta).length > 0) {
      sink(header, style, safeMeta);
    } else {
      sink(header, style);
    }
  };

  return {
    debug: (msg, meta) => emit('debug', msg, meta),
    info: (msg, meta) => emit('info', msg, meta),
    warn: (msg, meta) => emit('warn', msg, meta),
    error: (msg, meta) => emit('error', msg, meta),
  };
}
