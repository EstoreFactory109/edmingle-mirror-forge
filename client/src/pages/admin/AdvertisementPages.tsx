import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ExternalLink, LayoutTemplate, Link2, Plus, Save, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import AdvertisementPageService, {
    type AdvertisementBlock, type AdvertisementPage, type AdvertisementPageInput,
} from '@/services/AdvertisementPageService';

const referenceBlocks: AdvertisementBlock[] = [
    { id: 'intro', type: 'text', heading: 'You are in the right place.', body: 'Tell us where you are right now and we will point you to the right next step.' },
    { id: 'choice', type: 'text', eyebrow: 'Start here', heading: 'Choose the path that fits you.' },
    { id: 'primary', type: 'button', label: 'I am pregnant', description: 'Prenatal yoga, garbhsanskar and labour preparation, week by week.', meta: '₹99 for the first week →', href: '/f/p101', variant: 'card' },
    { id: 'secondary', type: 'button', label: 'I am trying to conceive', description: 'Preconception 101: cycle, fertility yoga, nutrition and timing.', meta: '₹99 for the first week →', href: '/f/preconception', variant: 'card' },
    { id: 'proof', type: 'text', body: 'Guided classes, practical support, and a clear plan for the months ahead.' },
];

const emptyPage: AdvertisementPageInput = {
    name: '', slug: '', logo_url: '', logo_alt: "Rita's Pregnancy 101",
    background_color: '#EFE8DE', surface_color: '#FBF6F0', accent_color: '#2C5A1E',
    text_color: '#23201C', muted_color: '#6B645B', blocks: referenceBlocks,
};

function PagePreview({ page }: { page: AdvertisementPageInput }) {
    return (
        <div className="overflow-hidden rounded-lg border" style={{ background: page.background_color, color: page.text_color }}>
            <div className="mx-auto min-h-[620px] max-w-[390px] px-5" style={{ background: page.surface_color }}>
                <div className="flex min-h-16 items-start justify-center pt-5">
                    {page.logo_url
                        ? <img src={page.logo_url} alt={page.logo_alt} className="h-10 max-w-full object-contain" />
                        : <span className="text-center text-sm font-extrabold" style={{ color: page.accent_color }}>{page.logo_alt}</span>}
                </div>
                <div className="flex flex-col gap-4 pb-10 pt-8">
                    {page.blocks.map((block) => block.type === 'text' ? (
                        <section key={block.id} className="space-y-2">
                            {block.eyebrow && <p className="text-sm font-bold" style={{ color: page.muted_color }}>{block.eyebrow}</p>}
                            {block.heading && <h2 className="text-2xl font-extrabold leading-tight" style={{ color: page.accent_color }}>{block.heading}</h2>}
                            {block.body && <p className="whitespace-pre-line text-sm leading-6" style={{ color: page.muted_color }}>{block.body}</p>}
                        </section>
                    ) : (
                        <div key={block.id} className={`flex justify-between gap-3 text-sm ${block.variant === 'card' ? 'items-start rounded-[18px] border px-5 py-5 text-left' : 'min-h-14 items-center rounded-xl px-4 py-3 font-bold'}`} style={block.variant === 'primary'
                            ? { background: page.accent_color, color: '#fff' }
                            : block.variant === 'quiet'
                                ? { color: page.accent_color }
                                : block.variant === 'card'
                                    ? { border: '1.5px solid #E4DBCC', background: '#fff', color: page.text_color }
                                : { border: `1.5px solid ${page.accent_color}`, color: page.accent_color }}>
                            <span className="flex min-w-0 flex-1 flex-col gap-1"><strong className="text-base">{block.label || 'Button title'}</strong>{block.description && <span className="font-normal leading-6 text-muted-foreground">{block.description}</span>}{block.meta && <span className="font-bold text-red-700">{block.meta}</span>}</span><span>→</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

export default function AdvertisementPages() {
    const [pages, setPages] = useState<AdvertisementPage[]>([]);
    const [form, setForm] = useState<AdvertisementPageInput>(emptyPage);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await AdvertisementPageService.list();
        setPages(res.data?.pages ?? []);
        setLoading(false);
    }, []);

    useEffect(() => { void load(); }, [load]);

    const startNew = () => { setEditingId(null); setForm({ ...emptyPage, blocks: referenceBlocks.map((block) => ({ ...block })) }); };

    const edit = async (page: AdvertisementPage) => {
        const res = await AdvertisementPageService.get(page._id);
        if (!res.success || !res.data) { toast.error(res.message); return; }
        const loaded = res.data.page;
        setEditingId(loaded._id);
        setForm({
            name: loaded.name, slug: loaded.slug, logo_url: loaded.logo_url ?? '', logo_alt: loaded.logo_alt,
            background_color: loaded.background_color, surface_color: loaded.surface_color, accent_color: loaded.accent_color,
            text_color: loaded.text_color, muted_color: loaded.muted_color,
            blocks: loaded.blocks.map((block) => ({ ...block })),
        });
    };

    const updateForm = (patch: Partial<AdvertisementPageInput>) => setForm((current) => ({ ...current, ...patch }));
    const updateBlock = (index: number, patch: Partial<AdvertisementBlock>) => updateForm({ blocks: form.blocks.map((block, i) => i === index ? { ...block, ...patch } : block) });
    const removeBlock = (index: number) => updateForm({ blocks: form.blocks.filter((_, i) => i !== index) });
    const moveBlock = (index: number, direction: -1 | 1) => {
        const next = [...form.blocks];
        const target = index + direction;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]];
        updateForm({ blocks: next });
    };

    const save = async () => {
        if (!form.name.trim() || !form.slug.trim() || form.blocks.length === 0) {
            toast.error('Add a page name, slug, and at least one content block.');
            return;
        }
        setSaving(true);
        const res = editingId
            ? await AdvertisementPageService.update(editingId, form)
            : await AdvertisementPageService.create(form);
        setSaving(false);
        if (!res.success) { toast.error(res.message); return; }
        toast.success(editingId ? 'Advertisement page updated' : 'Advertisement page created as a draft');
        setEditingId(null);
        setForm({ ...emptyPage, blocks: referenceBlocks.map((block) => ({ ...block })) });
        await load();
    };

    const toggleStatus = async (page: AdvertisementPage) => {
        const res = await AdvertisementPageService.setStatus(page._id, page.status === 'published' ? 'draft' : 'published');
        if (!res.success) { toast.error(res.message); return; }
        toast.success(page.status === 'published' ? 'Advertisement page unpublished' : 'Advertisement page published');
        await load();
    };

    const archive = async (page: AdvertisementPage) => {
        if (!window.confirm(`Archive “${page.name}”?`)) return;
        const res = await AdvertisementPageService.archive(page._id);
        if (!res.success) { toast.error(res.message); return; }
        toast.success('Advertisement page archived');
        if (editingId === page._id) startNew();
        await load();
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-semibold"><LayoutTemplate className="h-6 w-6" /> Advertisement pages</h1>
                    <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Build lightweight ad landing pages from ordered text and button blocks. Use any funnel, course, WhatsApp link, or external URL as a button destination.</p>
                </div>
                <Button onClick={startNew}><Plus className="mr-2 h-4 w-4" /> New advertisement page</Button>
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
                <Card>
                    <CardHeader><CardTitle>{editingId ? 'Edit advertisement page' : 'Create advertisement page'}</CardTitle><CardDescription>The reference layout starts with a logo, warm neutral palette, text, and stacked calls to action. Everything below is editable.</CardDescription></CardHeader>
                    <CardContent className="space-y-6">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2"><Label htmlFor="ad-name">Internal name</Label><Input id="ad-name" value={form.name} onChange={(e) => updateForm({ name: e.target.value })} placeholder="Pregnancy entry page" /></div>
                            <div className="space-y-2"><Label htmlFor="ad-slug">Public link slug</Label><Input id="ad-slug" value={form.slug} onChange={(e) => updateForm({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })} placeholder="pregnancy-start" /><p className="text-xs text-muted-foreground">{AdvertisementPageService.publicUrlFor(form.slug || 'your-slug')}</p></div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2 sm:col-span-2"><Label htmlFor="ad-logo">Logo URL</Label><Input id="ad-logo" type="url" value={form.logo_url} onChange={(e) => updateForm({ logo_url: e.target.value })} placeholder="https://.../logo.png" /></div>
                            <div className="space-y-2 sm:col-span-2"><Label htmlFor="ad-logo-alt">Logo / brand text</Label><Input id="ad-logo-alt" value={form.logo_alt} onChange={(e) => updateForm({ logo_alt: e.target.value })} /></div>
                        </div>

                        <div className="space-y-3"><div><Label>Page colors</Label><p className="text-xs text-muted-foreground">Use the color swatches or paste a six-digit hex value.</p></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{(['background_color', 'surface_color', 'accent_color', 'text_color', 'muted_color'] as const).map((key) => <label key={key} className="space-y-1 text-xs text-muted-foreground"><span>{key.replace('_color', '')}</span><div className="flex items-center gap-1"><input type="color" value={form[key]} onChange={(e) => updateForm({ [key]: e.target.value })} className="h-9 w-9 cursor-pointer rounded border p-0.5" /><Input value={form[key]} onChange={(e) => updateForm({ [key]: e.target.value })} className="h-9 px-2 font-mono text-xs" /></div></label>)}</div></div>

                        <div className="space-y-3"><div className="flex items-start justify-between gap-3"><div><Label>Page content</Label><p className="text-xs text-muted-foreground">Add as many text and button blocks as you need. Their order is the order visitors see.</p></div><div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => updateForm({ blocks: [...form.blocks, { id: `text-${Date.now()}`, type: 'text', heading: '', body: '' }] })}><Plus className="mr-1 h-4 w-4" /> Text</Button><Button type="button" variant="outline" size="sm" onClick={() => updateForm({ blocks: [...form.blocks, { id: `button-${Date.now()}`, type: 'button', label: '', href: '', variant: 'card' }] })}><Plus className="mr-1 h-4 w-4" /> Button</Button></div></div>
                            <div className="space-y-3">{form.blocks.map((block, index) => <div key={block.id} className="space-y-3 rounded-md border p-3"><div className="flex items-center justify-between gap-2"><Badge variant="outline">{block.type === 'text' ? 'Text block' : 'Button block'}</Badge><div className="flex gap-1"><Button type="button" variant="ghost" size="icon" title="Move up" disabled={index === 0} onClick={() => moveBlock(index, -1)}><ArrowUp className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" title="Move down" disabled={index === form.blocks.length - 1} onClick={() => moveBlock(index, 1)}><ArrowDown className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" title="Remove block" onClick={() => removeBlock(index)}><Trash2 className="h-4 w-4" /></Button></div></div>{block.type === 'text' ? <><Input placeholder="Small eyebrow (optional)" value={block.eyebrow ?? ''} onChange={(e) => updateBlock(index, { eyebrow: e.target.value })} /><Input placeholder="Heading (optional)" value={block.heading ?? ''} onChange={(e) => updateBlock(index, { heading: e.target.value })} /><Textarea placeholder="Body text (optional)" value={block.body ?? ''} onChange={(e) => updateBlock(index, { body: e.target.value })} /></> : <div className="space-y-3"><div className="grid gap-3 sm:grid-cols-[1fr_1fr_140px]"><Input placeholder="Button title" value={block.label ?? ''} onChange={(e) => updateBlock(index, { label: e.target.value })} /><div className="relative"><Link2 className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-8" placeholder="https://... or /f/..." value={block.href ?? ''} onChange={(e) => updateBlock(index, { href: e.target.value })} /></div><select className="h-10 rounded-md border bg-background px-3 text-sm" value={block.variant ?? 'primary'} onChange={(e) => updateBlock(index, { variant: e.target.value as AdvertisementBlock['variant'] })}><option value="card">Choice card</option><option value="primary">Primary</option><option value="secondary">Secondary</option><option value="quiet">Quiet link</option></select></div><Input placeholder="Supporting text (optional)" value={block.description ?? ''} onChange={(e) => updateBlock(index, { description: e.target.value })} /><Input placeholder="Footer or price text (optional)" value={block.meta ?? ''} onChange={(e) => updateBlock(index, { meta: e.target.value })} /></div>}</div>)}</div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={startNew}>Reset</Button><Button onClick={() => void save()} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create draft'}</Button></div>
                    </CardContent>
                </Card>

                <div className="space-y-4"><Card><CardHeader><CardTitle>Live preview</CardTitle><CardDescription>This is the public page visitors will see.</CardDescription></CardHeader><CardContent><PagePreview page={form} /></CardContent></Card><Card><CardHeader><CardTitle>Saved pages</CardTitle></CardHeader><CardContent className="space-y-3">{loading ? <p className="text-sm text-muted-foreground">Loading…</p> : pages.length === 0 ? <p className="text-sm text-muted-foreground">No advertisement pages yet.</p> : pages.map((page) => <div key={page._id} className="flex items-start justify-between gap-3 rounded-md border p-3"><div className="min-w-0"><div className="flex items-center gap-2 font-medium"><span className="truncate">{page.name}</span><Badge variant={page.status === 'published' ? 'default' : 'secondary'}>{page.status}</Badge></div><p className="truncate text-xs text-muted-foreground">/ad/{page.slug}</p></div><div className="flex shrink-0 gap-1"><Button variant="ghost" size="icon" title="Edit" onClick={() => void edit(page)}><LayoutTemplate className="h-4 w-4" /></Button>{page.status === 'published' && <Button variant="ghost" size="icon" title="Open" asChild><a href={`/ad/${page.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>}<Button variant="outline" size="sm" onClick={() => void toggleStatus(page)}>{page.status === 'published' ? 'Unpublish' : 'Publish'}</Button><Button variant="ghost" size="icon" title="Archive" onClick={() => void archive(page)}><Trash2 className="h-4 w-4" /></Button></div></div>)}</CardContent></Card></div>
            </div>
        </div>
    );
}
