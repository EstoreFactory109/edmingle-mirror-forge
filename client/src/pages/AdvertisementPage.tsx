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

export default function AdvertisementPage() {
    const slug = window.location.pathname.split('/').filter(Boolean).pop() || '';
    const [page, setPage] = useState<AdvertisementPageData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        void AdvertisementPageService.getPublic(slug).then((res) => {
            setPage(res.data?.page ?? null);
            setLoading(false);
        });
    }, [slug]);

    if (loading) return <div className="advertisement-loading">Loading…</div>;
    if (!page) return <div className="advertisement-loading">This page is no longer available.</div>;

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
