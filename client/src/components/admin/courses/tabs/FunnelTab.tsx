import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Copy, ExternalLink, Megaphone, RefreshCw } from 'lucide-react';
import FunnelService, { type FunnelSummary, type FunnelWarning } from '@/services/FunnelService';
import { copyToClipboard } from '@/lib/clipboard';

/**
 * "Generate a marketing funnel for this course" — the feature's primary entry
 * point.
 *
 * It lives on the course detail page because reaching that page IS "selecting
 * the course", which is what the requirement asked for. One button is the whole
 * happy path; everything else here is for after it has been pressed.
 */

interface FunnelTabProps {
    courseId: string;
    courseTitle?: string;
    isPublished?: boolean;
}

/** Human-readable publish warnings. These warn, they never block. */
const WARNING_COPY: Record<FunnelWarning, string> = {
    testimonials_are_seed: 'Testimonials are still the seeded examples — replace them before spending on ads.',
    batch_options_are_placeholder: 'This course has no batch schedule, so the class times shown are placeholders.',
    modules_incomplete: 'The curriculum had fewer modules than the plan needs, so some are repeated.',
    trainer_missing: 'No trainer is assigned to this course, so the trainer block is hidden.',
    trainer_bio_missing: "The trainer's bio is empty.",
    trainer_photo_missing: "The trainer's photo is missing, so initials are shown instead.",
    book_photo_missing: 'No photo of the printed guide has been added.',
    mandate_max_below_recurring: 'The mandate ceiling is below the recurring price — the first recurring debit would be declined.',
};

export function FunnelTab({ courseId, courseTitle, isPublished }: FunnelTabProps) {
    const [funnels, setFunnels] = useState<FunnelSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [dialogOpen, setDialogOpen] = useState(false);
    // Rupees as typed by an admin; the server converts to paise.
    const [form, setForm] = useState({ first_period_amount: '99', recurring_amount: '', recurring_interval: 'monthly' as 'weekly' | 'monthly', slug: '' });
    const [priceRequired, setPriceRequired] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await FunnelService.getFunnels(courseId);
        setFunnels(res.data?.funnels ?? []);
        setLoading(false);
    }, [courseId]);

    useEffect(() => { void load(); }, [load]);

    const generate = async (withOverrides: boolean) => {
        setGenerating(true);
        try {
            const res = await FunnelService.generateFunnel({
                course_id: courseId,
                ...(withOverrides
                    ? {
                        first_period_amount: Number(form.first_period_amount) || undefined,
                        recurring_amount: Number(form.recurring_amount) || undefined,
                        recurring_interval: form.recurring_interval,
                        slug: form.slug.trim() || undefined,
                    }
                    : {}),
            });

            if (!res.success) {
                const code = (res.data as { code?: string } | null)?.code;
                // The server refuses rather than inventing a price. Turn that
                // into a prompt for the missing number instead of a dead-end
                // toast.
                if (code === 'NO_MONTHLY_PRICE' || code === 'AMBIGUOUS_MONTHLY_PRICE') {
                    setPriceRequired(true);
                    setDialogOpen(true);
                    toast.error(res.message);
                    return;
                }
                toast.error(res.message);
                return;
            }

            const warnings = res.data?.warnings ?? [];
            toast.success('Funnel created as a draft');
            warnings.forEach((w) => toast.warning(WARNING_COPY[w] ?? w));
            setDialogOpen(false);
            setPriceRequired(false);
            await load();
        } finally {
            setGenerating(false);
        }
    };

    const setStatus = async (funnel: FunnelSummary, publish: boolean) => {
        const res = publish
            ? await FunnelService.publishFunnel(funnel._id)
            : await FunnelService.unpublishFunnel(funnel._id);

        if (!res.success) {
            toast.error(res.message);
            return;
        }
        if (publish) {
            const warnings = res.data?.warnings ?? [];
            toast.success('Funnel is live');
            warnings.forEach((w) => toast.warning(WARNING_COPY[w] ?? w));
        } else {
            toast.success('Funnel unpublished');
        }
        await load();
    };

    const copyLink = async (slug: string) => {
        const ok = await copyToClipboard(FunnelService.publicUrlFor(slug));
        if (ok) toast.success('Link copied');
        else toast.error('Could not copy — select the link and copy it manually');
    };

    if (loading) {
        return <div className="text-sm text-muted-foreground">Loading funnels…</div>;
    }

    return (
        <div className="space-y-6">
            {funnels.length === 0 ? (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Megaphone className="h-5 w-5" />
                            Marketing funnel
                        </CardTitle>
                        <CardDescription>
                            Creates a public page for this course — a short quiz, a personalised plan, and a
                            checkout that sells the first week and sets up weekly or monthly UPI Autopay. You get a link
                            to put in ads.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {!isPublished && (
                            <p className="text-sm text-amber-600">
                                This course is not published yet. You can still create the funnel — just remember
                                the course itself needs publishing before students can use what they buy.
                            </p>
                        )}
                        <div className="flex flex-wrap gap-3">
                            <Button onClick={() => void generate(false)} disabled={generating}>
                                {generating ? 'Creating…' : 'Generate marketing funnel'}
                            </Button>
                            <Button variant="outline" onClick={() => { setPriceRequired(false); setDialogOpen(true); }}>
                                Set the price first
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            ) : (
                funnels.map((funnel) => (
                    <Card key={funnel._id}>
                        <CardHeader className="flex flex-row items-start justify-between gap-4">
                            <div className="min-w-0">
                                <CardTitle className="flex items-center gap-2 truncate">
                                    {funnel.name}
                                    <Badge variant={funnel.status === 'published' ? 'default' : 'secondary'}>
                                        {funnel.status}
                                    </Badge>
                                </CardTitle>
                                <CardDescription className="mt-1 break-all">
                                    {FunnelService.publicUrlFor(funnel.slug)}
                                </CardDescription>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => void load()} title="Refresh">
                                <RefreshCw className="h-4 w-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-3 gap-4 text-sm">
                                <div>
                                    <div className="text-muted-foreground">Views</div>
                                    <div className="font-semibold">{funnel.view_count}</div>
                                </div>
                                <div>
                                    <div className="text-muted-foreground">Quiz starts</div>
                                    <div className="font-semibold">{funnel.start_count}</div>
                                </div>
                                <div>
                                    <div className="text-muted-foreground">Checkouts</div>
                                    <div className="font-semibold">{funnel.checkout_count}</div>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <Button variant="outline" size="sm" onClick={() => void copyLink(funnel.slug)}>
                                    <Copy className="mr-2 h-4 w-4" /> Copy link
                                </Button>
                                <Button variant="outline" size="sm" asChild>
                                    <a href={`/f/${funnel.slug}`} target="_blank" rel="noopener noreferrer">
                                        <ExternalLink className="mr-2 h-4 w-4" /> Preview
                                    </a>
                                </Button>
                                {funnel.status === 'published' ? (
                                    <Button variant="secondary" size="sm" onClick={() => void setStatus(funnel, false)}>
                                        Unpublish
                                    </Button>
                                ) : (
                                    <Button size="sm" onClick={() => void setStatus(funnel, true)}>
                                        Publish
                                    </Button>
                                )}
                            </div>

                            {funnel.status !== 'published' && (
                                <p className="text-xs text-muted-foreground">
                                    A draft is not publicly reachable — the link returns a "link has moved" page
                                    until you publish.
                                </p>
                            )}
                        </CardContent>
                    </Card>
                ))
            )}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Funnel pricing</DialogTitle>
                        <DialogDescription>
                            {priceRequired
                                ? 'This course has no single monthly price to bill, so set one here. Nothing is guessed for a page that takes money.'
                                : 'Amounts in rupees. For a monthly plan, leave the recurring price empty to use the course’s own 1-month price.'}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="first_period_amount">First period price (₹)</Label>
                            <Input
                                id="first_period_amount" type="number" min={0}
                                value={form.first_period_amount}
                                onChange={(e) => setForm((f) => ({ ...f, first_period_amount: e.target.value }))}
                            />
                            <p className="text-xs text-muted-foreground">Charged today. Buys the first week outright.</p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="recurring_amount">Recurring price (₹)</Label>
                            <Input
                                id="recurring_amount" type="number" min={1}
                                placeholder="from the course price"
                                value={form.recurring_amount}
                                onChange={(e) => setForm((f) => ({ ...f, recurring_amount: e.target.value }))}
                            />
                            <p className="text-xs text-muted-foreground">Debited by UPI Autopay from day 8, every {form.recurring_interval === 'weekly' ? 'week' : 'month'}, until she cancels.</p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="recurring_interval">Debited every</Label>
                            <select
                                id="recurring_interval"
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={form.recurring_interval}
                                onChange={(e) => setForm((f) => ({ ...f, recurring_interval: e.target.value as 'weekly' | 'monthly' }))}
                            >
                                <option value="weekly">Week</option>
                                <option value="monthly">Month</option>
                            </select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="slug">Link (optional)</Label>
                            <Input
                                id="slug" placeholder={courseTitle ? '' : 'e.g. third-trimester'}
                                value={form.slug}
                                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                            />
                            <p className="text-xs text-muted-foreground">
                                Leave empty to derive it from the course title.
                            </p>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                        <Button onClick={() => void generate(true)} disabled={generating}>
                            {generating ? 'Creating…' : 'Create funnel'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default FunnelTab;
