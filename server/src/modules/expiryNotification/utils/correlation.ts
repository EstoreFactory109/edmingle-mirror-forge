import { randomUUID } from 'crypto';

export function newCorrelationId(prefix = 'expnotif'): string {
    return `${prefix}_${randomUUID()}`;
}
