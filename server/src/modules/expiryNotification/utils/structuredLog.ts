import logger from '@/utils/logger';

export interface StructuredLogContext {
    [key: string]: unknown;
}

function serialize(tag: string, context: StructuredLogContext): string {
    const payload: Record<string, unknown> = { tag, ...context };
    try {
        return JSON.stringify(payload, (_k, v) => {
            if (typeof v === 'bigint') return v.toString();
            if (v instanceof Error) return { name: v.name, message: v.message };
            return v;
        });
    } catch {
        return `${tag} ${String(Object.keys(context).join(','))}`;
    }
}

export const slog = {
    info(tag: string, context: StructuredLogContext = {}) {
        logger.info(serialize(tag, context));
    },
    warn(tag: string, context: StructuredLogContext = {}) {
        logger.warn(serialize(tag, context));
    },
    error(tag: string, context: StructuredLogContext = {}) {
        logger.error(serialize(tag, context));
    }
};
