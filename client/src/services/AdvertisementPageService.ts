import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';

export type AdvertisementBlock = {
    id: string;
    type: 'text' | 'button';
    eyebrow?: string;
    heading?: string;
    body?: string;
    label?: string;
    description?: string;
    meta?: string;
    href?: string;
    variant?: 'primary' | 'secondary' | 'quiet' | 'card';
};

export type AdvertisementPage = {
    _id: string;
    name: string;
    slug: string;
    status: 'draft' | 'published' | 'archived';
    logo_url?: string;
    logo_alt: string;
    background_color: string;
    surface_color: string;
    accent_color: string;
    text_color: string;
    muted_color: string;
    blocks: AdvertisementBlock[];
    published_at?: string | null;
    createdAt?: string;
    updatedAt?: string;
};

export type AdvertisementPageInput = Omit<AdvertisementPage, '_id' | 'status' | 'published_at' | 'createdAt' | 'updatedAt'>;

type ApiResponse<T> = { success: boolean; status: number; message: string; data: T | null };

const url = (path: string, suffix = '') => `${API_BASE_URL}${path}${suffix}`;

async function unwrap<T>(res: Response): Promise<ApiResponse<T>> {
    const body = await res.json().catch(() => null);
    return {
        success: res.ok,
        status: res.status,
        message: body?.message ?? (res.ok ? 'OK' : `Request failed (${res.status})`),
        data: res.ok ? (body?.data ?? null) : null,
    };
}

class AdvertisementPageService {
    /**
     * This is the one call a paid-ad click depends on, so it is deliberately
     * the most defensive fetch in the app.
     *
     * Plain `fetch` with no timeout and no retry was the actual cause of the
     * "sometimes the page just doesn't show up" complaint: ad traffic arrives
     * through mobile networks and in-app browsers (Facebook/Instagram) that are
     * far flakier than a desk connection, and a single dropped request used to
     * mean an infinite spinner — the caller's `.then()` simply never fired.
     *
     * A 404 is a real, final answer (the slug genuinely is not a published
     * page) and is never retried. Anything else — a timeout, a dropped
     * connection, a transient 5xx — is retried a couple of times before giving
     * up, because the alternative is one bad network blip reading as "this ad
     * is broken" to someone who just clicked it.
     */
    static async getPublic(slug: string, attempt = 1): Promise<ApiResponse<{ page: AdvertisementPage }>> {
        const MAX_ATTEMPTS = 3;
        const TIMEOUT_MS = 8000;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

        try {
            const res = await fetch(
                url(API_ENDPOINTS.advertisementPages.public, `/${encodeURIComponent(slug)}`),
                { signal: controller.signal }
            );
            clearTimeout(timer);

            // A real 404 is final — the slug is not a published page, and
            // retrying cannot change that.
            if (res.status === 404 || attempt >= MAX_ATTEMPTS) {
                return unwrap<{ page: AdvertisementPage }>(res);
            }
            if (!res.ok) {
                // A transient 5xx. Short, increasing backoff: 500ms, 1500ms.
                await new Promise((r) => setTimeout(r, attempt * 1000 - 500));
                return this.getPublic(slug, attempt + 1);
            }
            return unwrap<{ page: AdvertisementPage }>(res);
        } catch (error) {
            clearTimeout(timer);
            // Network failure or our own timeout abort. Same retry policy as a
            // 5xx — this is the branch that used to leave the caller's promise
            // rejected with nothing ever catching it.
            if (attempt >= MAX_ATTEMPTS) {
                return { success: false, status: 0, message: 'Could not reach the server', data: null };
            }
            await new Promise((r) => setTimeout(r, attempt * 1000 - 500));
            return this.getPublic(slug, attempt + 1);
        }
    }

    static async list() {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.advertisementPages.list));
        return unwrap<{ pages: AdvertisementPage[] }>(res);
    }

    static async get(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.advertisementPages.get, `/${id}`));
        return unwrap<{ page: AdvertisementPage }>(res);
    }

    static async create(input: AdvertisementPageInput) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.advertisementPages.create), {
            method: 'POST', body: JSON.stringify(input),
        });
        return unwrap<{ page: AdvertisementPage }>(res);
    }

    static async update(id: string, input: AdvertisementPageInput) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.advertisementPages.update, `/${id}`), {
            method: 'PUT', body: JSON.stringify(input),
        });
        return unwrap<{ page: AdvertisementPage }>(res);
    }

    static async setStatus(id: string, status: 'draft' | 'published') {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.advertisementPages.status, `/${id}/status/${status}`), { method: 'POST' });
        return unwrap<{ page: AdvertisementPage }>(res);
    }

    static async archive(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.advertisementPages.archive, `/${id}`), { method: 'DELETE' });
        return unwrap<{ page: AdvertisementPage }>(res);
    }

    static publicUrlFor(slug: string) {
        const origin = (import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined)?.replace(/\/+$/, '')
            || (typeof window !== 'undefined' ? window.location.origin : '');
        return `${origin}/ad/${slug}`;
    }
}

export default AdvertisementPageService;
