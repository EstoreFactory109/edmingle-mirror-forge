import { useEffect, useState, type CSSProperties } from 'react';
import { AdvertisementPage as AdvertisementPageData, type AdvertisementBlock } from '@/services/AdvertisementPageService';
import AdvertisementPageService from '@/services/AdvertisementPageService';
import './AdvertisementPage.css';

function isExternal(href: string) {
    return /^https?:\/\//i.test(href);
}

function TextBlock({ block }: { block: AdvertisementBlock }) {
    return (
        <section className="advertisement-text-block">
            {block.eyebrow && <p className="advertisement-eyebrow">{block.eyebrow}</p>}
            {block.heading && <h1>{block.heading}</h1>}
            {block.body && <p>{block.body}</p>}
        </section>
    );
}

function ButtonBlock({ block, page }: { block: AdvertisementBlock; page: AdvertisementPageData }) {
    if (!block.label || !block.href) return null;
    return (
        <a
            className={`advertisement-action advertisement-action--${block.variant || 'primary'}`}
            href={block.href}
            target={isExternal(block.href) ? '_blank' : undefined}
            rel={isExternal(block.href) ? 'noopener noreferrer' : undefined}
            style={{
                '--advertisement-accent': page.accent_color,
                '--advertisement-surface': page.surface_color,
                '--advertisement-text': page.text_color,
            } as CSSProperties}
        >
            <span className="advertisement-action-copy">
                <span className="advertisement-action-label">{block.label}</span>
                {block.description && <span className="advertisement-action-description">{block.description}</span>}
                {block.meta && <span className="advertisement-action-meta">{block.meta}</span>}
            </span>
            <span aria-hidden="true">→</span>
        </a>
    );
}

type LoadState = 'loading' | 'ready' | 'not_found' | 'error';

/**
 * Closes the one remaining gap the /ad/ navigateFallback exclusion cannot:
 * a visitor whose phone already had ANY service worker installed before that
 * exclusion shipped is still controlled by the OLD worker on their very next
 * tap. That worker does not yet know to let /ad/ through, so it serves
 * whatever shell it last cached — not necessarily even a 404, potentially an
 * older, less-fixed version of this exact page — before the browser's update
 * check (itself only triggered by this same page load) can swap it out.
 *
 * `skipWaiting`/`clientsClaim` make the new worker take over without
 * requiring every tab to close, but not before the request already in
 * flight. The one thing a page CAN still do is notice the handoff happening
 * underneath it and reload itself once the new worker is in control — so the
 * stale response is corrected automatically rather than requiring the
 * visitor to tap a second time, which is what was happening before this.
 *
 * Deliberately scoped to this one page rather than the whole app: this
 * component is stateless and read-only, so a silent reload costs nothing. The
 * same pattern applied app-wide would reload a student mid-form or mid-payment
 * whenever any deploy landed, which is the reason the app does not already do
 * this globally.
 */
function useSelfHealOnWorkerUpdate(slug: string) {
    useEffect(() => {
        if (!('serviceWorker' in navigator)) return;

        // At most once per slug per tab — a reload that itself raced into
        // another controllerchange must not loop.
        const flag = `ad-worker-healed:${slug}`;
        if (sessionStorage.getItem(flag)) return;

        let healed = false;
        const onControllerChange = () => {
            if (healed) return;
            healed = true;
            try { sessionStorage.setItem(flag, '1'); } catch { /* private mode: worst case, reloads again next tap */ }
            window.location.reload();
        };
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

        // Ask immediately rather than wait for the browser's own passive
        // timing — the whole point is shortening the window in which the OLD
        // worker is still the one answering this visitor.
        navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => { /* best-effort */ });

        return () => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    }, [slug]);
}

export default function AdvertisementPage() {
    const slug = window.location.pathname.split('/').filter(Boolean).pop() || '';
    const [page, setPage] = useState<AdvertisementPageData | null>(null);
    const [state, setState] = useState<LoadState>('loading');
    // Bumped to re-run the effect when the visitor taps "Try again" — the
    // service already retries transient failures internally, this is for the
    // rarer case where even that gives up (a longer outage, not a blip).
    const [retryToken, setRetryToken] = useState(0);

    useSelfHealOnWorkerUpdate(slug);

    useEffect(() => {
        let cancelled = false;
        setState('loading');

        AdvertisementPageService.getPublic(slug)
            .then((res) => {
                if (cancelled) return;
                if (res.data?.page) {
                    setPage(res.data.page);
                    setState('ready');
                } else if (res.status === 404) {
                    // Final: the slug genuinely is not a published page.
                    setState('not_found');
                } else {
                    // Every retry inside the service already failed. Distinct
                    // from not_found on purpose — "we couldn't load this" is
                    // true and retryable; "this page is gone" was a lie the
                    // old code told on every network hiccup.
                    setState('error');
                }
            })
            .catch(() => {
                // Belt and braces: the service itself does not reject, but a
                // rejected promise here must never be the reason this screen
                // hangs on "Loading…" forever, which is the literal bug this
                // whole chain of fixes was written for.
                if (!cancelled) setState('error');
            });

        return () => { cancelled = true; };
    }, [slug, retryToken]);

    if (state === 'loading') return <div className="advertisement-loading">Loading…</div>;
    if (state === 'not_found') return <div className="advertisement-loading">This page is no longer available.</div>;
    if (state === 'error') {
        return (
            <div className="advertisement-loading">
                <p>Could not load this page. Please check your connection.</p>
                <button type="button" className="advertisement-retry-btn" onClick={() => setRetryToken((n) => n + 1)}>Try again</button>
            </div>
        );
    }
    if (!page) return null; // state === 'ready' always carries a page; unreachable, satisfies the type checker.

    return (
        <main
            className="advertisement-page"
            style={{
                '--advertisement-background': page.background_color,
                '--advertisement-surface': page.surface_color,
                '--advertisement-accent': page.accent_color,
                '--advertisement-text': page.text_color,
                '--advertisement-muted': page.muted_color,
            } as CSSProperties}
        >
            <div className="advertisement-shell">
                <header className="advertisement-brand">
                    {page.logo_url ? <img src={page.logo_url} alt={page.logo_alt} /> : <span>{page.logo_alt}</span>}
                </header>
                <div className="advertisement-content">
                    {page.blocks.map((block) => block.type === 'text'
                        ? <TextBlock key={block.id} block={block} />
                        : <ButtonBlock key={block.id} block={block} page={page} />)}
                </div>
            </div>
        </main>
    );
}
