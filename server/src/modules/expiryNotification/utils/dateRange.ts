export interface DayWindow {
    start: Date;
    end: Date;
    yyyymmdd: string;
}

export function computeTargetDayWindow(now: Date, daysAhead: number, timezone: string): DayWindow {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now);

    const get = (t: string) => parts.find(p => p.type === t)?.value as string;
    const todayInTz = new Date(`${get('year')}-${get('month')}-${get('day')}T00:00:00Z`);
    const target = new Date(todayInTz);
    target.setUTCDate(target.getUTCDate() + daysAhead);

    const start = new Date(target);
    const end = new Date(target);
    end.setUTCDate(end.getUTCDate() + 1);

    const yyyymmdd = target.toISOString().slice(0, 10);
    return { start, end, yyyymmdd };
}

export function expiryDateToKey(expiryDate: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(expiryDate);
    const get = (t: string) => parts.find(p => p.type === t)?.value as string;
    return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatExpiryForMessage(expiryDate: Date, timezone: string): string {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        day: '2-digit', month: 'short', year: 'numeric'
    }).format(expiryDate);
}
