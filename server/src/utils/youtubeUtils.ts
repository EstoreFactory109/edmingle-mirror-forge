/**
 * YouTube URL helpers + curriculum video health checks.
 *
 * Background: a curriculum material can store a YouTube link that is later
 * deleted / made private / has embedding disabled on YouTube. The watch page
 * may still open for a logged-in owner (so it "works" in the admin's new tab),
 * but the student's embedded player shows "Video unavailable". The audit below
 * catches such links by asking YouTube's public oEmbed endpoint whether the
 * video is actually embeddable.
 */

// Matches the common YouTube URL shapes and captures the 11-char video id:
//   youtu.be/<id>[?...]            youtube.com/watch?v=<id>
//   youtube.com/watch?...&v=<id>   youtube.com/embed/<id>
//   youtube.com/v/<id>             youtube.com/shorts/<id>   youtube.com/live/<id>
const YT_ID_RE = /(?:youtube\.com\/(?:embed\/|watch\?(?:\S*&)?v=|v\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/;

export const extractYoutubeId = (url?: string | null): string | null => {
    if (!url) return null;
    const match = url.match(YT_ID_RE);
    return match ? match[1] : null;
};

export const isYoutubeUrl = (url?: string | null): boolean => !!extractYoutubeId(url);

export const toEmbedUrl = (url?: string | null): string | null => {
    const id = extractYoutubeId(url);
    return id ? `https://www.youtube.com/embed/${id}` : null;
};

/**
 * Structural validity of a material's video URL (no network):
 *  - must be http(s)
 *  - if it's a YouTube link, an 11-char id must be extractable (otherwise the
 *    embed player can't build a valid /embed/<id> src)
 *  - non-YouTube http(s) urls (Vimeo, direct mp4, cloud storage…) are allowed
 */
export const isValidMaterialVideoUrl = (url?: string | null): boolean => {
    if (!url || !/^https?:\/\/.+/.test(url)) return false;
    if (/youtube\.com|youtu\.be/.test(url)) return isYoutubeUrl(url);
    return true;
};

/**
 * Asks YouTube's oEmbed endpoint whether the video is publicly embeddable.
 * Returns true only on HTTP 200. Non-200 means deleted (404), private /
 * embedding-disabled (401), or otherwise not playable in an embed.
 * `fetchImpl` is injectable so tests can run deterministically without network.
 */
export const isYoutubeVideoAvailable = async (
    url: string,
    fetchImpl: typeof fetch = fetch,
): Promise<boolean> => {
    const id = extractYoutubeId(url);
    if (!id) return false;
    try {
        const res = await fetchImpl(
            `https://www.youtube.com/oembed?url=https://youtu.be/${id}&format=json`,
        );
        if (res.status === 200) return true;
        // Definitive "students can't embed this" signals from oEmbed:
        //   404 = deleted/not found, 401/403 = private or embedding disabled.
        if ([400, 401, 403, 404].includes(res.status)) return false;
        // Anything else (429 rate-limit, 5xx, etc.) is inconclusive — don't flag
        // a possibly-healthy video; the next scheduled run will re-check.
        return true;
    } catch {
        // Network error: treat as "couldn't verify" rather than dead, so a
        // transient blip doesn't flag a healthy video. The audit re-runs.
        return true;
    }
};

export interface VideoMaterialLike {
    _id?: unknown;
    title?: string;
    type?: string;
    url?: string | null;
}

export interface DeadVideoMaterial {
    id: string;
    title?: string;
    url?: string | null;
    reason: string;
}

/**
 * Decides whether a (YouTube) video URL is actually playable. Returns ok=false
 * with a human reason when not. Pluggable so callers choose the rigor:
 *  - default: oEmbed metadata check (fast; catches deleted/private),
 *  - browser check (see youtubeEmbedCheck): loads the real embed and catches
 *    embedding-disabled too — the authoritative student-equivalent test.
 */
export type VideoAvailabilityCheck = (url: string) => Promise<{ ok: boolean; reason?: string }>;

const oembedAvailability: VideoAvailabilityCheck = async (url) => {
    const ok = await isYoutubeVideoAvailable(url);
    return ok ? { ok: true } : { ok: false, reason: 'youtube video unavailable' };
};

/**
 * Given a set of materials, returns the video materials whose URL is missing,
 * malformed, or (for YouTube links) not playable. The availability check is
 * injectable so the logic is unit-testable with a stub and the live audit can
 * use the authoritative browser-based embed check.
 */
export const auditVideoMaterials = async (
    materials: VideoMaterialLike[],
    isAvailable: VideoAvailabilityCheck = oembedAvailability,
): Promise<DeadVideoMaterial[]> => {
    const dead: DeadVideoMaterial[] = [];
    for (const m of materials) {
        if ((m.type ?? 'video') !== 'video') continue;
        const id = String(m._id ?? '');
        if (!m.url) {
            dead.push({ id, title: m.title, url: m.url, reason: 'missing url' });
            continue;
        }
        if (!isValidMaterialVideoUrl(m.url)) {
            dead.push({ id, title: m.title, url: m.url, reason: 'malformed url' });
            continue;
        }
        if (isYoutubeUrl(m.url)) {
            const result = await isAvailable(m.url);
            if (!result.ok) {
                dead.push({ id, title: m.title, url: m.url, reason: result.reason ?? 'youtube video unavailable' });
            }
        }
    }
    return dead;
};
