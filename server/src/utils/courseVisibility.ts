/**
 * Course visibility for the `hidden` / `hidden_from` feature.
 *
 * A course can be hidden, and (when hidden) targeted at a specific audience:
 *   hidden_from = 'all'      -> hidden from students & trainers (only admin sees it)
 *   hidden_from = 'students' -> hidden from students only (admins & trainers see it)
 *   hidden_from = 'trainers' -> hidden from trainers only (admins & students see it)
 *
 * A hidden course with no hidden_from is treated as 'all' (the original behaviour,
 * so existing hidden courses are unchanged). Admins always see everything. Public /
 * anonymous viewers are treated as the student audience (the /courses catalogue).
 *
 * The client mirrors this logic in client/src/utils/courseFilters.ts — keep them in sync.
 */

export type HiddenFrom = 'all' | 'students' | 'trainers';

export const isCourseHiddenForRole = (
    hidden: boolean | undefined,
    hiddenFrom: HiddenFrom | string | undefined | null,
    role: string | undefined | null
): boolean => {
    if (!hidden) return false;
    if (role === 'admin') return false;
    const scope: HiddenFrom = (hiddenFrom as HiddenFrom) || 'all';
    if (scope === 'all') return true;
    if (scope === 'trainers') return role === 'trainer';
    // scope === 'students' -> hidden from students and the anonymous student audience
    return role !== 'trainer';
};

/**
 * Mongo query fragment that keeps only courses visible to a non-admin `role`.
 * Visible when the course is not hidden, OR it is hidden but targeted at the
 * OTHER audience. (Missing hidden_from behaves as 'all' and is therefore excluded.)
 */
export const visibleCourseQuery = (role: string | undefined | null): Record<string, any> => {
    if (role === 'trainer') {
        return { $or: [{ hidden: { $ne: true } }, { hidden_from: 'students' }] };
    }
    // student / public audience
    return { $or: [{ hidden: { $ne: true } }, { hidden_from: 'trainers' }] };
};
