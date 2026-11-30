import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';
import type { FunnelData } from '@/types/funnel';

/**
 * Client access to the marketing funnel API.
 *
 * Follows the static-service-class pattern used by BatchService et al., with one
 * deliberate difference: the PUBLIC read does not use fetchWithCredentials.
 *
 * fetchWithCredentials attaches an Authorization: Bearer header read from the
 * `user` blob in localStorage. On a public marketing page that is wrong — the
 * person holding the phone may not be whoever last logged in on that browser,
 * and sending a stale token would make the server personalise the page (and
 * report "already enrolled") for the wrong human. The httpOnly cookie is the
 * real session, so the public call sends credentials and nothing else.
 */

export interface ApiResponse<T> {
    success: boolean;
    status: number;
    message: string;
    data: T | null;
}

export type FunnelWarning =
    | 'testimonials_are_seed'
    | 'batch_options_are_placeholder'
    | 'modules_incomplete'
    | 'trainer_missing'
    | 'trainer_bio_missing'
    | 'trainer_photo_missing'
    | 'mandate_max_below_recurring';

export interface FunnelSummary {
    _id: string;
    course_id: { _id: string; title: string } | string;
    slug: string;
    share_token: string;
    status: 'draft' | 'published' | 'archived';
    name: string;
    view_count: number;
    start_count: number;
    checkout_count: number;
    published_at: string | null;
    source_synced_at: string | null;
    createdAt: string;
    updatedAt: string;
    offer?: { recurring_amount?: number; recurring_interval?: 'daily' | 'weekly' | 'monthly'; first_period_amount?: number };
    /** Webinar link for the exit-intent free demo; '' when none is set. */
    demo_video_url?: string;
    whatsapp_label?: string;
    whatsapp_short_flow?: boolean;
    whatsapp_intro_videos?: string;
}

export interface CourseOption {
    _id: string;
    title: string;
    is_published: boolean;
    hidden: boolean;
    /** False when generation would refuse this course — warn before choosing. */
    has_monthly_price: boolean;
    price_issue: 'NO_MONTHLY_PRICE' | 'AMBIGUOUS_MONTHLY_PRICE' | null;
    monthly_amount: number | null;
    funnel_count: number;
}

export type DeleteBlocker = 'was_published' | 'has_leads' | 'has_subscriptions';

export interface DeleteAssessment {
    can_hard_delete: boolean;
    /** Override allowed by typing the slug. False only when mandates exist. */
    can_force_delete: boolean;
    blockers: DeleteBlocker[];
    was_published: boolean;
    lead_count: number;
    subscription_count: number;
}

export interface UpdateFunnelInput {
    name?: string;
    slug?: string;
    /** Rupees as typed by the admin; the server converts to paise. */
    first_period_amount?: number;
    first_period_days?: number;
    recurring_amount?: number;
    recurring_interval?: 'weekly' | 'monthly';
    mandate_max_amount?: number;
    /** '' clears the demo; undefined leaves it untouched. */
    demo_video_url?: string;
    whatsapp_label?: string;
    whatsapp_short_flow?: boolean;
    /** '' clears them; undefined leaves them. */
    whatsapp_intro_videos?: string;
    /**
     * The "what happens in your first week" routine, written by hand.
     *
     * An array pins it, so refreshing from the course stops overwriting it.
     * null hands it back to being derived. undefined leaves it untouched.
     */
    week_one_rows?: WeekOneRow[] | null;
    quiz_settings?: QuizSettings;
    /** Replaces the language choices; [] removes them. undefined leaves them untouched. */
    language_options?: { label: string; course_id: string }[];
}

export interface QuizSettings {
    show_due_date?: boolean;
    welcome_text?: string;
    intro_text?: string;
    question_title?: string;
    question_subtitle?: string;
    name_label?: string;
    last_name_label?: string;
    due_date_label?: string;
    continue_cta?: string;
}

/** One day of the first-week routine. `day_of_week` is 0 = Sunday. */
export interface WeekOneRow {
    day_of_week: number;
    session_title: string;
    restricted_title?: string;
    /** "HH:MM" 24h, or null to follow the batch time the visitor picked. */
    fixed_start_time?: string | null;
    duration_minutes?: number | null;
    mode: 'live' | 'recorded' | 'none';
    note?: string;
}

export interface GenerateFunnelInput {
    course_id: string;
    slug?: string;
    name?: string;
    /** Rupees as typed by the admin; the server converts to paise. */
    first_period_amount?: number;
    first_period_days?: number;
    recurring_amount?: number;
    recurring_interval?: 'weekly' | 'monthly';
    mandate_max_amount?: number;
    demo_video_url?: string;
    quiz_settings?: QuizSettings;
    /** Custom choice questions; the funnel always adds name/date and contact steps. */
    quiz_questions?: Array<{
        id?: string;
        title: string;
        subtitle?: string;
        options: Array<{ id?: string; label: string }>;
    }>;
}

const url = (path: string, suffix = '') => `${API_BASE_URL}${path}${suffix}`;

async function unwrap<T>(res: Response): Promise<ApiResponse<T>> {
    let body: any = null;
    try {
        body = await res.json();
    } catch {
        // A non-JSON body (an HTML error page, or a 204) is not an error here.
    }
    return {
        success: res.ok,
        status: res.status,
        // The server's error envelope is {status, message, error[]}; the success
        // envelope is {status, message, data}. Both carry `message`.
        message: body?.message ?? (res.ok ? 'OK' : `Request failed (${res.status})`),
        data: res.ok ? (body?.data ?? null) : (body?.error?.[0] ?? null),
    };
}

class FunnelService {
    /** Public funnel read. Cookie-only auth — see the class comment. */
    static async getPublicFunnel(key: string): Promise<ApiResponse<FunnelData>> {
        const res = await fetch(url(API_ENDPOINTS.funnel.getPublic, `/${encodeURIComponent(key)}`), {
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
        });
        return unwrap<FunnelData>(res);
    }

    /**
     * Fire-and-forget analytics. Never awaited by render paths and never allowed
     * to reject: a blocked tracker must not break a page that exists to convert.
     */
    static trackEvent(key: string, event: 'view' | 'start' | 'checkout'): void {
        void fetch(url(API_ENDPOINTS.funnel.trackEvent, `/${encodeURIComponent(key)}`), {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event }),
            keepalive: true,
        }).catch(() => { /* ignore */ });
    }

    /**
     * Sends the free demo class to the signed-in visitor's WhatsApp.
     *
     * Authenticated: the number comes from the session, so nothing in the call
     * decides where the message goes.
     */
    static async requestDemo(key: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.requestDemo, `/${encodeURIComponent(key)}`), {
            method: 'POST',
        });
        return unwrap<{ sent: boolean }>(res);
    }

    /** The visitor's own saved quiz answers, for a deep link into the plan screen. */
    static async getMyAnswers(key: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.myAnswers, `/${encodeURIComponent(key)}`));
        return unwrap<{ answers: Record<string, string>; week: number | null; due_date: string | null }>(res);
    }

    /** Admin preview of a draft. Same payload shape as the public read. */
    static async previewFunnel(id: string): Promise<ApiResponse<FunnelData>> {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.preview, `/${id}`));
        return unwrap<FunnelData>(res);
    }

    static async generateFunnel(input: GenerateFunnelInput) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.generate), {
            method: 'POST',
            body: JSON.stringify(input),
        });
        return unwrap<{ funnel: FunnelSummary; warnings: FunnelWarning[] }>(res);
    }

    static async getFunnels(filters?: { courseId?: string; status?: string; q?: string } | string) {
        // A bare string keeps the original call sites (course-scoped) working.
        const f = typeof filters === 'string' ? { courseId: filters } : (filters ?? {});
        const params = new URLSearchParams();
        if (f.courseId) params.set('course_id', f.courseId);
        if (f.status) params.set('status', f.status);
        if (f.q?.trim()) params.set('q', f.q.trim());
        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.getAll, qs));
        return unwrap<{ funnels: FunnelSummary[] }>(res);
    }

    static async getFunnelById(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.getById, `/${id}`));
        return unwrap<{ funnel: FunnelSummary; warnings: FunnelWarning[] }>(res);
    }

    static async publishFunnel(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.publish, `/${id}`), { method: 'POST' });
        return unwrap<{ funnel: FunnelSummary; warnings: FunnelWarning[] }>(res);
    }

    static async unpublishFunnel(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.unpublish, `/${id}`), { method: 'POST' });
        return unwrap<{ funnel: FunnelSummary; warnings: FunnelWarning[] }>(res);
    }

    /** Courses available to build a funnel from, searchable. */
    static async getCourseOptions(q?: string, ids?: string[]) {
        const params = new URLSearchParams();
        if (q?.trim()) params.set('q', q.trim());
        if (ids?.length) params.set('ids', ids.join(','));
        const qs = params.toString() ? `?${params}` : '';
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.courseOptions, qs));
        return unwrap<{ courses: CourseOption[] }>(res);
    }

    static async updateFunnel(id: string, patch: UpdateFunnelInput) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.update, `/${id}`), {
            method: 'PUT',
            body: JSON.stringify(patch),
        });
        return unwrap<{ funnel: FunnelSummary; warnings: FunnelWarning[] }>(res);
    }

    /**
     * Re-reads the course into this funnel, keeping its link.
     *
     * Content only — batch times, week one, modules, trainer. Pricing is never
     * touched, so a course price edit cannot silently change what a live page
     * charges.
     */
    static async resyncFunnel(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.resync, `/${id}`), { method: 'POST' });
        return unwrap<{
            funnel: FunnelSummary;
            warnings: FunnelWarning[];
            batch_options_before: number;
            batch_options_after: number;
        }>(res);
    }

    /** Archives the funnel. Reversible via unpublishFunnel ("Restore"). */
    static async deleteFunnel(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.delete, `/${id}`), { method: 'DELETE' });
        return unwrap<{ slug: string; wasPublished: boolean }>(res);
    }

    /** Whether this funnel can be removed outright, and what blocks it if not. */
    static async deleteCheck(id: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.deleteCheck, `/${id}`));
        return unwrap<DeleteAssessment>(res);
    }

    /**
     * Permanently removes the funnel. NOT reversible.
     *
     * Refuses with 409 unless the funnel was never published and has no leads
     * or mandates — anything else keeps its slug reserved by being archived.
     */
    static async purgeFunnel(id: string, confirmSlug?: string) {
        const res = await fetchWithCredentials(url(API_ENDPOINTS.funnel.purge, `/${id}`), {
            method: 'DELETE',
            body: JSON.stringify(confirmSlug ? { confirm_slug: confirmSlug } : {}),
        });
        return unwrap<{ slug: string; tombstoned: boolean }>(res);
    }

    /**
     * Absolute shareable link for a slug — the feature's main output, since this
     * is what gets pasted into an ad.
     *
     * VITE_PUBLIC_BASE_URL pins the canonical public origin. Without it this
     * falls back to whatever host the admin happens to be on, which is right in
     * production but wrong on a staging host, a preview deploy or a bare IP —
     * and a localhost link in a paid ad costs real money.
     */
    static publicUrlFor(slug: string): string {
        const configured = (import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined)?.replace(/\/+$/, '');
        const origin = configured || (typeof window !== 'undefined' ? window.location.origin : '');
        return `${origin}/f/${slug}`;
    }
}

export default FunnelService;
