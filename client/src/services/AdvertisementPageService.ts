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
    static async getPublic(slug: string) {
        const res = await fetch(url(API_ENDPOINTS.advertisementPages.public, `/${encodeURIComponent(slug)}`));
        return unwrap<{ page: AdvertisementPage }>(res);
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
