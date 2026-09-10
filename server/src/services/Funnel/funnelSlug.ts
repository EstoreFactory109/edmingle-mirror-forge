import crypto from "crypto";

/**
 * Public keys for a funnel: a readable `slug` and an opaque `share_token`.
 *
 * Why readable at all, when ShortLink deliberately uses opaque tokens: a
 * ShortLink token gates paid content per recipient, so guessability is the whole
 * threat model. A funnel URL is the opposite — it goes in an Instagram bio, a
 * WhatsApp forward and a Meta ad destination, and is *meant* to be shared.
 * `/f/third-trimester-prep` converts better than `/f/k3Xq_9A` and leaks nothing.
 *
 * `share_token` exists alongside it as a permanent alias, because readable slugs
 * invite renames and some ad platforms dislike changing destination URLs.
 */

/**
 * Paths that must not become a funnel slug.
 *
 * `/f/:slug` does not currently collide with any of these, so this list is
 * defensive rather than load-bearing: it keeps a slug from reading like a route
 * ("/f/admin", "/f/checkout") and keeps the door open to serving funnels from
 * the root later without a data migration.
 */
const RESERVED_SLUGS = new Set([
    'api', 'r', 'f', 'admin', 'auth', 'student', 'trainer', 'courses', 'course',
    'checkout', 'payment', 'payments', 'renew', 'batch-selection', 'p101',
    'assets', 'static', 'public', 'new', 'edit', 'preview', 'funnel', 'funnels',
    'login', 'signup', 'logout', 'dashboard', 'settings', 'null', 'undefined'
]);

const MIN_SLUG_LENGTH = 3;
const MAX_SLUG_LENGTH = 60;

/**
 * Course title -> URL-safe slug.
 *
 * Diacritics are folded rather than dropped so "Prénatal" yields "prenatal"
 * instead of "prnatal". Everything non-alphanumeric collapses to a single
 * hyphen. Returns "funnel" for input that reduces to nothing (e.g. a title that
 * is entirely non-Latin script), which the caller then de-duplicates.
 */
export function slugify(input: string): string {
    const base = (input || "")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")   // strip the combining marks NFKD just split off
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, MAX_SLUG_LENGTH)
        // The slice can leave a trailing hyphen, which the model's regex rejects.
        .replace(/-+$/g, "");

    if (!base) return "funnel";
    if (base.length < MIN_SLUG_LENGTH || RESERVED_SLUGS.has(base)) return `${base}-funnel`;
    return base;
}

/**
 * Candidate slugs to try, in order: the base, then -2, -3, ... then a random
 * suffix as the escape hatch.
 *
 * The caller inserts each candidate and catches the unique-index violation
 * rather than pre-checking with findOne. A pre-check races: two admins
 * generating funnels for similarly-named courses at the same moment both see
 * "free" and one insert then fails. The index is the only real authority, so
 * collision handling belongs in the retry loop around the write.
 */
export function* slugCandidates(title: string, maxNumbered = 20): Generator<string> {
    const base = slugify(title);
    yield base;

    for (let n = 2; n <= maxNumbered; n++) {
        const suffix = `-${n}`;
        yield `${base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, "")}${suffix}`;
    }

    // Unbounded fallback. Four base36 chars is ~1.6M values against a corpus of
    // at most a few hundred funnels sharing a base, so a further collision is
    // vanishingly unlikely — and the loop below still retries if it happens.
    for (;;) {
        const rand = crypto.randomBytes(3).toString("hex").slice(0, 4);
        const suffix = `-${rand}`;
        yield `${base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, "")}${suffix}`;
    }
}

/**
 * Opaque permanent alias. Same construction as the webinar ShortLink token:
 * base64url so it is URL-safe without escaping, 6 random bytes so it is not
 * enumerable.
 */
export function mintShareToken(): string {
    return crypto.randomBytes(6).toString("base64url");
}

/**
 * Fingerprint of the course-derived inputs, stored on the funnel at generate
 * time. Comparing it later answers "has the course changed since this snapshot
 * was taken?" without diffing the whole document, which is what lets the admin
 * UI offer a resync prompt only when there is actually something to resync.
 */
export function sourceFingerprint(parts: unknown): string {
    return crypto.createHash("sha256").update(JSON.stringify(parts ?? null)).digest("hex").slice(0, 32);
}
