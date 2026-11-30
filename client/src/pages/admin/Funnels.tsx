import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
    Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command';
import { Copy, ExternalLink, Megaphone, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import FunnelService, {
    type CourseOption, type DeleteAssessment, type FunnelSummary, type FunnelWarning, type QuizSettings, type WeekOneRow,
} from '@/services/FunnelService';
import { copyToClipboard } from '@/lib/clipboard';
import { formatINR, perPeriod } from '@/lib/funnelCopy';

/**
 * Manage every marketing funnel across courses: create, edit, archive.
 *
 * Creation needs a course, so it starts with a searchable picker rather than a
 * plain dropdown — the course list endpoint is cursor-paginated ten at a time,
 * and a catalogue does not fit in a select. The picker also reports whether each
 * course can actually produce a funnel, because generation refuses a course with
 * no single monthly price and discovering that after choosing is worse.
 */

const WARNING_COPY: Record<FunnelWarning, string> = {
    testimonials_are_seed: 'Testimonials are still the seeded examples — replace them before spending on ads.',
    batch_options_are_placeholder: 'This course has no batch schedule, so the class times shown are placeholders.',
    modules_incomplete: 'The curriculum had fewer modules than the plan needs, so some are repeated.',
    trainer_missing: 'No trainer is assigned to this course, so the trainer block is hidden.',
    trainer_bio_missing: "The trainer's bio is empty.",
    trainer_photo_missing: "The trainer's photo is missing, so initials are shown instead.",
    mandate_max_below_recurring: 'The mandate ceiling is below the recurring price — the first recurring debit would be declined.',
};

const emptyForm = { first_period_amount: '99', recurring_amount: '', recurring_interval: 'monthly' as 'weekly' | 'monthly', slug: '', name: '', mandate_max_amount: '', demo_video_url: '', whatsapp_label: '', whatsapp_short_flow: false, whatsapp_intro_videos: '' };
const emptyQuizSettings: QuizSettings = {
    show_due_date: true,
    welcome_text: 'Welcome to {{org_name}}',
    intro_text: "Just being here shows how much you care about this pregnancy. Let's make the months ahead pain-free and happy.",
    question_title: "Let's start with the basics",
    question_subtitle: 'Your name and due date. We work out your week from there.',
    name_label: 'First name',
    last_name_label: 'Last name',
    due_date_label: 'Expected due date',
    continue_cta: 'Continue',
};

/**
 * Monday first, Sunday last — reading order for a week, not the 0=Sunday
 * storage order. Rows are rendered in stored order on the funnel, so this is
 * also the order they appear to the visitor.
 */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_LABEL: Record<number, string> = {
    0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday',
    4: 'Thursday', 5: 'Friday', 6: 'Saturday',
};

interface QuizDraft {
    id: string;
    title: string;
    subtitle: string;
    options: { id: string; label: string }[];
}

const newQuizQuestion = (): QuizDraft => ({
    id: `question-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    subtitle: '',
    options: [
        { id: `option-1`, label: '' },
        { id: `option-2`, label: '' },
    ],
});

function QuizSettingsEditor({ value, onChange, prefix }: {
    value: QuizSettings;
    onChange: (next: QuizSettings) => void;
    prefix: string;
}) {
    const set = (key: keyof QuizSettings, next: string | boolean) => onChange({ ...value, [key]: next });
    return (
        <div className="space-y-3 rounded-md border p-3">
            <div>
                <Label>First page messaging</Label>
                <p className="text-xs text-muted-foreground">Customize the opening copy shown above the name form.</p>
            </div>
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={value.show_due_date !== false}
                    onChange={(e) => set('show_due_date', e.target.checked)} />
                Show expected due date
            </label>
            <div className="grid gap-3">
                <div className="space-y-1"><Label htmlFor={`${prefix}-welcome`}>Welcome message</Label><Input id={`${prefix}-welcome`} value={value.welcome_text ?? ''} onChange={(e) => set('welcome_text', e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor={`${prefix}-intro`}>Intro message</Label><Textarea id={`${prefix}-intro`} value={value.intro_text ?? ''} onChange={(e) => set('intro_text', e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor={`${prefix}-title`}>Heading</Label><Input id={`${prefix}-title`} value={value.question_title ?? ''} onChange={(e) => set('question_title', e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor={`${prefix}-subtitle`}>Supporting text</Label><Textarea id={`${prefix}-subtitle`} value={value.question_subtitle ?? ''} onChange={(e) => set('question_subtitle', e.target.value)} /></div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1"><Label htmlFor={`${prefix}-name`}>First name label</Label><Input id={`${prefix}-name`} value={value.name_label ?? ''} onChange={(e) => set('name_label', e.target.value)} /></div>
                    <div className="space-y-1"><Label htmlFor={`${prefix}-last-name`}>Last name label</Label><Input id={`${prefix}-last-name`} value={value.last_name_label ?? ''} onChange={(e) => set('last_name_label', e.target.value)} /></div>
                </div>
                {value.show_due_date !== false && <div className="space-y-1"><Label htmlFor={`${prefix}-due-date`}>Due date label</Label><Input id={`${prefix}-due-date`} value={value.due_date_label ?? ''} onChange={(e) => set('due_date_label', e.target.value)} /></div>}
                <div className="space-y-1"><Label htmlFor={`${prefix}-continue`}>Continue button text</Label><Input id={`${prefix}-continue`} value={value.continue_cta ?? ''} onChange={(e) => set('continue_cta', e.target.value)} /></div>
            </div>
        </div>
    );
}

export default function Funnels() {
    const [funnels, setFunnels] = useState<FunnelSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('active');

    // Create
    const [createOpen, setCreateOpen] = useState(false);
    const [courseQuery, setCourseQuery] = useState('');
    const [courses, setCourses] = useState<CourseOption[]>([]);
    const [coursesLoading, setCoursesLoading] = useState(false);
    const [picked, setPicked] = useState<CourseOption | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [quizSettings, setQuizSettings] = useState<QuizSettings>(emptyQuizSettings);
    const [quizQuestions, setQuizQuestions] = useState<QuizDraft[]>([]);
    const [saving, setSaving] = useState(false);

    // Edit / delete
    const [editing, setEditing] = useState<FunnelSummary | null>(null);
    /**
     * The first-week routine being edited, or null while it loads.
     *
     * `manual` is the switch between "derive this from the course" and "use
     * exactly what I typed". Kept as strings so a half-typed duration does not
     * fight the input.
     */
    const [routine, setRoutine] = useState<{
        manual: boolean;
        days: {
            day_of_week: number;
            session_title: string;
            /** "HH:MM", or '' to follow the batch time the visitor picked. */
            fixed_start_time: string;
            duration_minutes: string;
            mode: 'live' | 'recorded' | 'none';
            note: string;
        }[];
    } | null>(null);
    const [editForm, setEditForm] = useState(emptyForm);
    /**
     * The class-language choices (one course per language), or null while the
     * funnel loads. Sent only once touched, so saving a price change never
     * rewrites them.
     */
    const [languages, setLanguages] = useState<{ label: string; course_id: string }[] | null>(null);
    const [languagesTouched, setLanguagesTouched] = useState(false);
    const [languageCourseQuery, setLanguageCourseQuery] = useState('');
    const [languageCourses, setLanguageCourses] = useState<CourseOption[]>([]);
    const [editQuizSettings, setEditQuizSettings] = useState<QuizSettings>(emptyQuizSettings);
    const [deleting, setDeleting] = useState<FunnelSummary | null>(null);
    /**
     * Whether the funnel in the confirm dialog can be removed outright.
     *
     * null while the check is in flight, so the permanent-delete button is
     * never offered on an assumption — the server decides, and refuses again on
     * the actual call in case a lead landed in between.
     */
    const [assessment, setAssessment] = useState<DeleteAssessment | null>(null);
    const [purging, setPurging] = useState(false);
    /** Typed slug confirming a force-delete. Reset every time the dialog opens. */
    const [confirmSlug, setConfirmSlug] = useState('');
    const [resyncing, setResyncing] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await FunnelService.getFunnels({
            // 'active' is the default view; the server hides archived unless asked.
            status: statusFilter === 'active' ? undefined : statusFilter,
            q: search,
        });
        if (!res.success) toast.error(res.message);
        setFunnels(res.data?.funnels ?? []);
        setLoading(false);
    }, [statusFilter, search]);

    // Debounced so typing in the search box does not fire a request per keystroke.
    useEffect(() => {
        const t = setTimeout(() => { void load(); }, 250);
        return () => clearTimeout(t);
    }, [load]);

    // Course search, also debounced.
    useEffect(() => {
        if (!createOpen) return;
        setCoursesLoading(true);
        const t = setTimeout(async () => {
            const res = await FunnelService.getCourseOptions(courseQuery);
            setCourses(res.data?.courses ?? []);
            setCoursesLoading(false);
        }, 250);
        return () => clearTimeout(t);
    }, [createOpen, courseQuery]);

    // Courses for the language pickers, searchable. The courses already picked
    // stay in the list so their names keep showing whatever the search says.
    useEffect(() => {
        if (!editing) return;
        const t = setTimeout(async () => {
            const res = await FunnelService.getCourseOptions(languageCourseQuery);
            const found = res.data?.courses ?? [];
            setLanguageCourses((current) => {
                const picked = new Set((languages ?? []).map((l) => l.course_id));
                const kept = current.filter((c) => picked.has(c._id) && !found.some((f) => f._id === c._id));
                return [...kept, ...found];
            });
        }, 250);
        return () => clearTimeout(t);
        // languages is read only to keep the picked courses; re-searching on
        // every keystroke in a language name is not wanted.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editing, languageCourseQuery]);

    const setLanguageRow = (index: number, patch: Partial<{ label: string; course_id: string }>) => {
        setLanguagesTouched(true);
        setLanguages((rows) => (rows ?? []).map((row, i) => (i === index ? { ...row, ...patch } : row)));
    };

    const openCreate = () => {
        setPicked(null);
        setCourseQuery('');
        setForm(emptyForm);
        setQuizSettings(emptyQuizSettings);
        setQuizQuestions([]);
        setCreateOpen(true);
    };

    const choose = (course: CourseOption) => {
        setPicked(course);
        setForm({
            ...emptyForm,
            name: course.title,
            // Prefill the monthly price when the course has one, so the common
            // case is a single confirming click.
            recurring_amount: course.monthly_amount ? String(course.monthly_amount / 100) : '',
        });
    };

    const create = async () => {
        if (!picked) return;
        const customQuiz = quizQuestions.filter((question) => question.title.trim() || question.options.some((option) => option.label.trim()));
        if (customQuiz.some((question) => !question.title.trim() || question.options.filter((option) => option.label.trim()).length < 2)) {
            toast.error('Each custom quiz question needs a title and at least two options.');
            return;
        }
        setSaving(true);
        try {
            const res = await FunnelService.generateFunnel({
                course_id: picked._id,
                name: form.name.trim() || undefined,
                slug: form.slug.trim() || undefined,
                first_period_amount: Number(form.first_period_amount) || undefined,
                recurring_amount: Number(form.recurring_amount) || undefined,
                recurring_interval: form.recurring_interval,
                mandate_max_amount: Number(form.mandate_max_amount) || undefined,
                demo_video_url: form.demo_video_url.trim() || undefined,
                quiz_settings: quizSettings,
                quiz_questions: customQuiz.length > 0
                    ? customQuiz.map((question) => ({
                        id: question.id,
                        title: question.title.trim(),
                        subtitle: question.subtitle.trim() || undefined,
                        options: question.options
                            .filter((option) => option.label.trim())
                            .map((option) => ({ id: option.id, label: option.label.trim() })),
                    }))
                    : undefined,
            });
            if (!res.success) { toast.error(res.message); return; }

            toast.success('Funnel created as a draft');
            (res.data?.warnings ?? []).forEach((w) => toast.warning(WARNING_COPY[w] ?? w));
            setCreateOpen(false);
            await load();
        } finally {
            setSaving(false);
        }
    };

    const openEdit = async (funnel: FunnelSummary) => {
        setEditing(funnel);
        setEditForm({
            name: funnel.name,
            slug: funnel.slug,
            first_period_amount: funnel.offer?.first_period_amount ? String(funnel.offer.first_period_amount / 100) : '',
            recurring_amount: funnel.offer?.recurring_amount ? String(funnel.offer.recurring_amount / 100) : '',
            recurring_interval: funnel.offer?.recurring_interval === 'weekly' ? 'weekly' : 'monthly',
            mandate_max_amount: '',
            demo_video_url: funnel.demo_video_url ?? '',
            whatsapp_label: funnel.whatsapp_label ?? '',
            whatsapp_short_flow: Boolean(funnel.whatsapp_short_flow),
            whatsapp_intro_videos: funnel.whatsapp_intro_videos ?? '',
        });

        // The routine is not on the list projection, so load the funnel itself.
        // Starts blank and fills in, rather than blocking the dialog on a fetch.
        setRoutine(null);
        setLanguages(null);
        setLanguagesTouched(false);
        setLanguageCourseQuery('');
        const res = await FunnelService.getFunnelById(funnel._id);
        const savedLanguages = ((res.data as { funnel?: { language_options?: { label: string; course_id: string }[] } })
            ?.funnel?.language_options ?? []).map((o) => ({ label: o.label, course_id: String(o.course_id) }));
        setLanguages(savedLanguages);
        if (savedLanguages.length) {
            const titles = await FunnelService.getCourseOptions(undefined, savedLanguages.map((l) => l.course_id));
            const saved = titles.data?.courses ?? [];
            setLanguageCourses((current) => [...saved, ...current.filter((c) => !saved.some((s) => s._id === c._id))]);
        }
        const loaded = (res.data as { funnel?: { content?: { quiz?: Partial<QuizSettings> } } })?.funnel?.content?.quiz;
        setEditQuizSettings({ ...emptyQuizSettings, ...loaded });
        const week = (res.data as { funnel?: { content?: { week_one?: { rows?: WeekOneRow[]; rows_source?: string } } } })?.funnel?.content?.week_one;
        setRoutine({
            manual: week?.rows_source === 'manual',
            days: DAY_ORDER.map((dow) => {
                const row = (week?.rows ?? []).find((r) => r.day_of_week === dow);
                return {
                    day_of_week: dow,
                    session_title: row?.session_title ?? '',
                    fixed_start_time: row?.fixed_start_time ?? '',
                    duration_minutes: row?.duration_minutes ? String(row.duration_minutes) : '',
                    mode: row?.mode ?? 'live',
                    note: row?.note ?? '',
                };
            }),
        });
    };

    const saveEdit = async () => {
        if (!editing) return;
        const languageRows = languagesTouched && languages
            ? languages.filter((l) => l.label.trim() || l.course_id)
            : undefined;
        if (languageRows?.length === 1) {
            toast.error('Add at least two languages, or remove them all. The language page only shows for two or more.');
            return;
        }
        if (languageRows?.some((l) => !l.label.trim() || !l.course_id)) {
            toast.error('Every language needs a name and a course.');
            return;
        }
        setSaving(true);
        try {
            const res = await FunnelService.updateFunnel(editing._id, {
                name: editForm.name.trim() || undefined,
                slug: editForm.slug.trim() || undefined,
                first_period_amount: Number(editForm.first_period_amount) || undefined,
                recurring_amount: Number(editForm.recurring_amount) || undefined,
                recurring_interval: editForm.recurring_interval,
                mandate_max_amount: Number(editForm.mandate_max_amount) || undefined,
                // Sent even when empty: '' is how an admin removes the demo.
                demo_video_url: editForm.demo_video_url.trim(),
                // Sent even when empty: '' falls back to the funnel name.
                whatsapp_label: editForm.whatsapp_label.trim(),
                whatsapp_short_flow: editForm.whatsapp_short_flow,
                whatsapp_intro_videos: editForm.whatsapp_intro_videos.trim(),
                quiz_settings: editQuizSettings,
                language_options: languageRows?.map((l) => ({ label: l.label.trim(), course_id: l.course_id })),
                /**
                 * Only sent once the admin has actually engaged with the
                 * routine: undefined leaves it untouched, so saving a price
                 * change never silently pins a derived routine as manual.
                 */
                week_one_rows: !routine ? undefined
                    : !routine.manual ? null
                        : routine.days
                            .filter((d) => d.session_title.trim())
                            .map((d) => ({
                                day_of_week: d.day_of_week,
                                session_title: d.session_title.trim(),
                                duration_minutes: Number(d.duration_minutes) || null,
                                mode: d.mode,
                                note: d.note.trim(),
                                // null = follows whichever batch time the visitor picked,
                                // which is what an empty time input means.
                                fixed_start_time: d.fixed_start_time.trim() || null,
                            })),
            });
            if (!res.success) { toast.error(res.message); return; }

            toast.success('Funnel updated');
            (res.data?.warnings ?? []).forEach((w) => toast.warning(WARNING_COPY[w] ?? w));
            setEditing(null);
            await load();
        } finally {
            setSaving(false);
        }
    };

    const openDelete = async (funnel: FunnelSummary) => {
        setDeleting(funnel);
        setAssessment(null);
        setConfirmSlug('');
        const res = await FunnelService.deleteCheck(funnel._id);
        if (res.success && res.data) setAssessment(res.data);
    };

    const confirmDelete = async () => {
        if (!deleting) return;
        const res = await FunnelService.deleteFunnel(deleting._id);
        if (!res.success) { toast.error(res.message); return; }
        toast.success(res.message);
        setDeleting(null);
        await load();
    };

    const confirmPurge = async () => {
        if (!deleting) return;
        setPurging(true);
        const res = await FunnelService.purgeFunnel(
            deleting._id,
            assessment?.can_hard_delete ? undefined : confirmSlug,
        );
        setPurging(false);
        if (!res.success) { toast.error(res.message); return; }
        toast.success(res.message);
        setDeleting(null);
        await load();
    };

    const togglePublish = async (funnel: FunnelSummary) => {
        const res = funnel.status === 'published'
            ? await FunnelService.unpublishFunnel(funnel._id)
            : await FunnelService.publishFunnel(funnel._id);
        if (!res.success) { toast.error(res.message); return; }
        toast.success(
            funnel.status === 'published' ? 'Unpublished'
                : funnel.status === 'archived' ? 'Restored as a draft'
                    : 'Funnel is live',
        );
        (res.data?.warnings ?? []).forEach((w) => toast.warning(WARNING_COPY[w] ?? w));
        await load();
    };

    const resync = async (funnel: FunnelSummary) => {
        setResyncing(funnel._id);
        const res = await FunnelService.resyncFunnel(funnel._id);
        setResyncing(null);
        if (!res.success) { toast.error(res.message); return; }
        toast.success(res.message);
        (res.data?.warnings ?? []).forEach((w) => toast.warning(WARNING_COPY[w] ?? w));
        await load();
    };

    const copyLink = async (slug: string) => {
        const ok = await copyToClipboard(FunnelService.publicUrlFor(slug));
        if (ok) toast.success('Link copied');
        else toast.error('Could not copy — select the link and copy it manually');
    };

    const courseTitle = (funnel: FunnelSummary) =>
        typeof funnel.course_id === 'object' && funnel.course_id ? funnel.course_id.title : '—';

    const slugPreview = useMemo(
        () => (form.slug.trim() ? FunnelService.publicUrlFor(form.slug.trim()) : ''),
        [form.slug],
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold flex items-center gap-2">
                        <Megaphone className="h-6 w-6" /> Marketing funnels
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        A funnel is a public page for one course: a quiz, a personalised plan, and a checkout
                        that sells the first week and sets up weekly or monthly UPI Autopay.
                    </p>
                </div>
                <Button onClick={openCreate}>
                    <Plus className="mr-2 h-4 w-4" /> New funnel
                </Button>
            </div>

            <Card>
                <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle>All funnels</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                className="w-[220px] pl-8"
                                placeholder="Search name or link"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="active">Live &amp; drafts</SelectItem>
                                <SelectItem value="published">Published only</SelectItem>
                                <SelectItem value="draft">Drafts only</SelectItem>
                                <SelectItem value="archived">Archived</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    {loading ? (
                        <div className="text-sm text-muted-foreground">Loading…</div>
                    ) : funnels.length === 0 ? (
                        <div className="text-sm text-muted-foreground">
                            {search
                                ? `Nothing matches "${search}".`
                                : statusFilter === 'archived'
                                    ? 'No archived funnels.'
                                    : 'No funnels yet. Use "New funnel" to create one from a course.'}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Funnel</TableHead>
                                        <TableHead>Course</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">First</TableHead>
                                        <TableHead className="text-right">Recurring</TableHead>
                                        <TableHead className="text-right">Views</TableHead>
                                        <TableHead className="text-right">Checkouts</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {funnels.map((funnel) => (
                                        <TableRow key={funnel._id}>
                                            <TableCell>
                                                <div className="font-medium">{funnel.name}</div>
                                                <div className="text-xs text-muted-foreground break-all">/f/{funnel.slug}</div>
                                            </TableCell>
                                            <TableCell className="text-sm">{courseTitle(funnel)}</TableCell>
                                            <TableCell>
                                                <Badge variant={funnel.status === 'published' ? 'default' : 'secondary'}>
                                                    {funnel.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                                {funnel.offer?.first_period_amount != null ? formatINR(funnel.offer.first_period_amount) : '—'}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                                {funnel.offer?.recurring_amount != null ? `${formatINR(funnel.offer.recurring_amount)}${perPeriod(funnel.offer.recurring_interval)}` : '—'}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">{funnel.view_count}</TableCell>
                                            <TableCell className="text-right text-sm">{funnel.checkout_count}</TableCell>
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    <Button variant="ghost" size="icon" title="Copy link"
                                                        onClick={() => void copyLink(funnel.slug)}>
                                                        <Copy className="h-4 w-4" />
                                                    </Button>
                                                    <Button variant="ghost" size="icon" title="Open" asChild>
                                                        <a href={`/f/${funnel.slug}`} target="_blank" rel="noopener noreferrer">
                                                            <ExternalLink className="h-4 w-4" />
                                                        </a>
                                                    </Button>
                                                    <Button variant="ghost" size="icon" title="Edit"
                                                        onClick={() => openEdit(funnel)}>
                                                        <Pencil className="h-4 w-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost" size="icon"
                                                        title="Refresh from course — pulls current batch times, sessions and modules onto this page, keeping the same link"
                                                        disabled={resyncing === funnel._id}
                                                        onClick={() => void resync(funnel)}>
                                                        <RefreshCw className={'h-4 w-4' + (resyncing === funnel._id ? ' animate-spin' : '')} />
                                                    </Button>
                                                    <Button variant="outline" size="sm"
                                                        onClick={() => void togglePublish(funnel)}>
                                                        {funnel.status === 'published' ? 'Unpublish'
                                                            : funnel.status === 'archived' ? 'Restore' : 'Publish'}
                                                    </Button>
                                                    {/* Archived funnels need this button MORE, not less: this dialog is
                                                        the only route to permanent deletion, and an archived funnel is
                                                        exactly the one an admin wants to clear out. Hiding it here made
                                                        deletion unreachable for every funnel already taken offline. */}
                                                    <Button
                                                        variant="ghost" size="icon"
                                                        title={funnel.status === 'archived' ? 'Delete' : 'Archive'}
                                                        onClick={() => void openDelete(funnel)}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ---------------- create ---------------- */}
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>New marketing funnel</DialogTitle>
                        <DialogDescription>
                            {picked ? 'Confirm the offer, then create the funnel as a draft.' : 'Choose the course this funnel sells.'}
                        </DialogDescription>
                    </DialogHeader>

                    {!picked ? (
                        <Command shouldFilter={false} className="rounded-md border">
                            <CommandInput
                                placeholder="Search courses…"
                                value={courseQuery}
                                onValueChange={setCourseQuery}
                            />
                            <CommandList>
                                {coursesLoading ? (
                                    <div className="py-6 text-center text-sm text-muted-foreground">Searching…</div>
                                ) : (
                                    <>
                                        <CommandEmpty>No courses match that search.</CommandEmpty>
                                        <CommandGroup>
                                            {courses.map((course) => (
                                                <CommandItem
                                                    key={course._id}
                                                    value={course._id}
                                                    onSelect={() => choose(course)}
                                                    className="flex flex-col items-start gap-1 py-2"
                                                >
                                                    <div className="flex w-full items-center justify-between gap-2">
                                                        <span className="font-medium">{course.title}</span>
                                                        <div className="flex flex-shrink-0 gap-1">
                                                            {!course.is_published && <Badge variant="secondary">unpublished</Badge>}
                                                            {course.funnel_count > 0 && (
                                                                <Badge variant="outline">{course.funnel_count} funnel{course.funnel_count > 1 ? 's' : ''}</Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <span className="text-xs text-muted-foreground">
                                                        {course.has_monthly_price
                                                            ? `Monthly price ${formatINR(course.monthly_amount ?? 0)}`
                                                            : course.price_issue === 'AMBIGUOUS_MONTHLY_PRICE'
                                                                ? 'Several 1-month prices — you will need to set one'
                                                                : 'No monthly price — you will need to set one'}
                                                    </span>
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </>
                                )}
                            </CommandList>
                        </Command>
                    ) : (
                        <div className="space-y-4">
                            <div className="rounded-md border bg-muted/40 p-3 text-sm">
                                <div className="font-medium">{picked.title}</div>
                                <button type="button" className="mt-1 text-xs underline text-muted-foreground"
                                    onClick={() => setPicked(null)}>
                                    Choose a different course
                                </button>
                            </div>

                            {!picked.has_monthly_price && (
                                <p className="text-sm text-amber-600">
                                    This course has no single monthly price, so set one below. Nothing is guessed for a
                                    page that takes money.
                                </p>
                            )}

                            <div className="space-y-2">
                                <Label htmlFor="c-name">Funnel name</Label>
                                <Input id="c-name" value={form.name}
                                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                                <p className="text-xs text-muted-foreground">Internal label only; not shown to visitors.</p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label htmlFor="c-first">First period (₹)</Label>
                                    <Input id="c-first" type="number" min={0} value={form.first_period_amount}
                                        onChange={(e) => setForm((f) => ({ ...f, first_period_amount: e.target.value }))} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="c-monthly">Recurring (₹)</Label>
                                    <Input id="c-monthly" type="number" min={1}
                                        placeholder={picked.has_monthly_price ? '' : 'required'}
                                        value={form.recurring_amount}
                                        onChange={(e) => setForm((f) => ({ ...f, recurring_amount: e.target.value }))} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>Debited every</Label>
                                <Select value={form.recurring_interval}
                                    onValueChange={(v) => setForm((f) => ({ ...f, recurring_interval: v as 'weekly' | 'monthly' }))}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="weekly">Week</SelectItem>
                                        <SelectItem value="monthly">Month</SelectItem>
                                    </SelectContent>
                                </Select>
                                <p className="text-xs text-muted-foreground">
                                    Weekly: the recurring amount is debited every 7 days from day 8 until she cancels.
                                </p>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="c-demo">Free demo class link (optional)</Label>
                                <Input id="c-demo" type="url" placeholder="https://event.webinarjam.com/..."
                                    value={form.demo_video_url}
                                    onChange={(e) => setForm((f) => ({ ...f, demo_video_url: e.target.value }))} />
                                <p className="text-xs text-muted-foreground">The webinar link for the free demo class, offered in the exit popup when a visitor leaves without paying. Sent to their WhatsApp as a private link that stops working after 3 days. Leave empty and the popup falls back to “message us”.</p>
                            </div>

                            <QuizSettingsEditor value={quizSettings} prefix="c-quiz-settings" onChange={setQuizSettings} />

                            <div className="space-y-3 rounded-md border p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="space-y-1">
                                        <Label>Custom quiz questions</Label>
                                        <p className="text-xs text-muted-foreground">
                                            Add choice questions for this funnel. Name, due date, and WhatsApp number are added automatically.
                                            Leave this empty to use the standard quiz.
                                        </p>
                                    </div>
                                    <Button
                                        type="button" variant="outline" size="sm"
                                        disabled={quizQuestions.length >= 8}
                                        onClick={() => setQuizQuestions((questions) => [...questions, newQuizQuestion()])}
                                    >
                                        <Plus className="mr-2 h-4 w-4" /> Add question
                                    </Button>
                                </div>

                                {quizQuestions.map((question, questionIndex) => (
                                    <div key={question.id} className="space-y-3 rounded-md bg-muted/40 p-3">
                                        <div className="flex items-start gap-2">
                                            <div className="flex-1 space-y-2">
                                                <Label htmlFor={`c-quiz-title-${questionIndex}`}>Question {questionIndex + 1}</Label>
                                                <Input
                                                    id={`c-quiz-title-${questionIndex}`}
                                                    placeholder="What would you like help with?"
                                                    value={question.title}
                                                    onChange={(e) => setQuizQuestions((questions) => questions.map((item, index) => index === questionIndex ? { ...item, title: e.target.value } : item))}
                                                />
                                                <Textarea
                                                    placeholder="Optional supporting text"
                                                    value={question.subtitle}
                                                    onChange={(e) => setQuizQuestions((questions) => questions.map((item, index) => index === questionIndex ? { ...item, subtitle: e.target.value } : item))}
                                                />
                                            </div>
                                            <Button
                                                type="button" variant="ghost" size="icon" title="Remove question"
                                                onClick={() => setQuizQuestions((questions) => questions.filter((_, index) => index !== questionIndex))}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>

                                        <div className="space-y-2">
                                            <div className="text-xs font-medium text-muted-foreground">Options</div>
                                            {question.options.map((option, optionIndex) => (
                                                <div key={option.id} className="flex items-center gap-2">
                                                    <Input
                                                        placeholder={`Option ${optionIndex + 1}`}
                                                        value={option.label}
                                                        onChange={(e) => setQuizQuestions((questions) => questions.map((item, index) => {
                                                            if (index !== questionIndex) return item;
                                                            return {
                                                                ...item,
                                                                options: item.options.map((entry, entryIndex) => entryIndex === optionIndex ? { ...entry, label: e.target.value } : entry),
                                                            };
                                                        }))}
                                                    />
                                                    <Button
                                                        type="button" variant="ghost" size="icon" title="Remove option"
                                                        disabled={question.options.length <= 2}
                                                        onClick={() => setQuizQuestions((questions) => questions.map((item, index) => index === questionIndex
                                                            ? { ...item, options: item.options.filter((_, entryIndex) => entryIndex !== optionIndex) }
                                                            : item))}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            ))}
                                            <Button
                                                type="button" variant="ghost" size="sm"
                                                onClick={() => setQuizQuestions((questions) => questions.map((item, index) => index === questionIndex
                                                    ? { ...item, options: [...item.options, { id: `${item.id}-option-${item.options.length + 1}`, label: '' }] }
                                                    : item))}
                                            >
                                                <Plus className="mr-2 h-4 w-4" /> Add option
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="c-slug">Link (optional)</Label>
                                <Input id="c-slug" placeholder="derived from the name"
                                    value={form.slug}
                                    onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} />
                                {slugPreview && <p className="text-xs text-muted-foreground break-all">{slugPreview}</p>}
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                        <Button onClick={() => void create()} disabled={!picked || saving}>
                            {saving ? 'Creating…' : 'Create funnel'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ---------------- edit ---------------- */}
            <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Edit funnel</DialogTitle>
                        <DialogDescription>
                            Renaming the link keeps the old one working, so anything already in an ad still opens.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="e-name">Funnel name</Label>
                            <Input id="e-name" value={editForm.name}
                                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="e-slug">Link</Label>
                            <Input id="e-slug" value={editForm.slug}
                                onChange={(e) => setEditForm((f) => ({ ...f, slug: e.target.value }))} />
                            {editForm.slug.trim() && (
                                <p className="text-xs text-muted-foreground break-all">
                                    {FunnelService.publicUrlFor(editForm.slug.trim())}
                                </p>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <Label htmlFor="e-first">First period (₹)</Label>
                                <Input id="e-first" type="number" min={0} value={editForm.first_period_amount}
                                    onChange={(e) => setEditForm((f) => ({ ...f, first_period_amount: e.target.value }))} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="e-monthly">Recurring (₹)</Label>
                                <Input id="e-monthly" type="number" min={1} value={editForm.recurring_amount}
                                    onChange={(e) => setEditForm((f) => ({ ...f, recurring_amount: e.target.value }))} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Debited every</Label>
                            <Select value={editForm.recurring_interval}
                                onValueChange={(v) => setEditForm((f) => ({ ...f, recurring_interval: v as 'weekly' | 'monthly' }))}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="weekly">Week</SelectItem>
                                    <SelectItem value="monthly">Month</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            A price change affects new customers only. Existing mandates keep billing the amount they
                            were set up with.
                        </p>

                        <div className="space-y-2">
                            <Label htmlFor="e-demo">Free demo class link</Label>
                            <Input id="e-demo" type="url" placeholder="https://event.webinarjam.com/..."
                                value={editForm.demo_video_url}
                                onChange={(e) => setEditForm((f) => ({ ...f, demo_video_url: e.target.value }))} />
                            <p className="text-xs text-muted-foreground">The webinar link for the free demo class, offered in the exit popup when a visitor leaves without paying. Sent to their WhatsApp as a private link that stops working after 3 days. Leave empty and the popup falls back to “message us”.</p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="e-whatsapp-label">WhatsApp menu name</Label>
                            <Input id="e-whatsapp-label" maxLength={80} placeholder="e.g. I am pregnant"
                                value={editForm.whatsapp_label}
                                onChange={(e) => setEditForm((f) => ({ ...f, whatsapp_label: e.target.value }))} />
                            <p className="text-xs text-muted-foreground">How this program is shown when someone messages us on WhatsApp and is asked “You can start with”, e.g. “I am pregnant” or “Planning pregnancy”. Keep it under 20 characters so it shows as a button. Leave empty to use the funnel name.</p>
                        </div>

                        <div className="space-y-2 rounded-md border p-3">
                            <label className="flex items-center gap-2 text-sm font-medium">
                                <input type="checkbox" checked={editForm.whatsapp_short_flow}
                                    onChange={(e) => setEditForm((f) => ({ ...f, whatsapp_short_flow: e.target.checked }))} />
                                WhatsApp short flow
                            </label>
                            <p className="text-xs text-muted-foreground">On WhatsApp, ask only name and due date (and language), send the 7-day plan with the intro videos below, send the payment link 5 minutes later, and ask the batch time after payment. Off: WhatsApp asks the full quiz, like the website.</p>
                            <Label htmlFor="e-whatsapp-videos">Intro videos sent with the plan</Label>
                            <Textarea id="e-whatsapp-videos" rows={3} maxLength={2000}
                                placeholder={'English: https://...\nHindi: https://...\nMarathi: https://...'}
                                value={editForm.whatsapp_intro_videos}
                                onChange={(e) => setEditForm((f) => ({ ...f, whatsapp_intro_videos: e.target.value }))} />
                            <p className="text-xs text-muted-foreground">One per line, starting with the class language as it is named under Class languages. She gets the one for the language she picks. A line with just a link goes to every language.</p>
                        </div>

                        <QuizSettingsEditor value={editQuizSettings} prefix="e-quiz-settings" onChange={setEditQuizSettings} />

                        {/* ---------------- class languages ---------------- */}
                        <div className="space-y-3 rounded-md border p-3">
                            <div className="space-y-1">
                                <Label>Class languages</Label>
                                <p className="text-xs text-muted-foreground">
                                    With two or more, visitors choose a language after the quiz. Each language is its
                                    own course: its batch times are shown, and she joins its batch after paying.
                                </p>
                            </div>

                            {languages === null ? (
                                <p className="text-xs text-muted-foreground">Loading the current languages…</p>
                            ) : (
                                <>
                                    {languages.length > 0 && (
                                        <div className="space-y-2">
                                            <Label htmlFor="e-lang-search" className="text-xs font-normal text-muted-foreground">
                                                Find a course for the list below
                                            </Label>
                                            <div className="relative">
                                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                                <Input id="e-lang-search" className="pl-8" placeholder="e.g. prenatal"
                                                    value={languageCourseQuery}
                                                    onChange={(e) => setLanguageCourseQuery(e.target.value)} />
                                            </div>
                                        </div>
                                    )}

                                    {languages.map((row, i) => (
                                        <div key={i} className="grid grid-cols-1 gap-2 md:grid-cols-[140px_1fr_auto] md:items-center">
                                            <Input value={row.label} placeholder="Language, e.g. Hindi"
                                                aria-label={`Language ${i + 1} name`}
                                                onChange={(e) => setLanguageRow(i, { label: e.target.value })} />
                                            <Select value={row.course_id || undefined}
                                                onValueChange={(value) => setLanguageRow(i, { course_id: value })}>
                                                <SelectTrigger aria-label={`Language ${i + 1} course`}>
                                                    <SelectValue placeholder="Pick its course" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {languageCourses.map((course) => (
                                                        <SelectItem key={course._id} value={course._id}>
                                                            {course.title}
                                                            {!course.is_published ? ' (unpublished)' : ''}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <Button type="button" variant="ghost" size="icon" aria-label={`Remove language ${i + 1}`}
                                                onClick={() => {
                                                    setLanguagesTouched(true);
                                                    setLanguages((rows) => (rows ?? []).filter((_, j) => j !== i));
                                                }}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    ))}

                                    <Button type="button" variant="outline" size="sm"
                                        onClick={() => {
                                            setLanguagesTouched(true);
                                            setLanguages((rows) => [...(rows ?? []), { label: '', course_id: '' }]);
                                        }}>
                                        <Plus className="mr-1 h-4 w-4" /> Add language
                                    </Button>
                                    <p className="text-xs text-muted-foreground">
                                        Every course needs a batch with class times. Refreshing the funnel from its
                                        course also refreshes each language’s batch times.
                                    </p>
                                </>
                            )}
                        </div>

                        {/* ---------------- first week routine ---------------- */}
                        <div className="space-y-3 rounded-md border p-3">
                            <div className="space-y-1">
                                <Label>What happens in your first week</Label>
                                <p className="text-xs text-muted-foreground">
                                    The day-by-day routine shown on the plan page, just above the price.
                                </p>
                            </div>

                            {routine === null ? (
                                <p className="text-xs text-muted-foreground">Loading the current routine…</p>
                            ) : (
                                <>
                                    <div className="flex items-start gap-2">
                                        <input
                                            id="e-routine-manual"
                                            type="checkbox"
                                            className="mt-1"
                                            checked={routine.manual}
                                            onChange={(e) => setRoutine((r) => r && ({ ...r, manual: e.target.checked }))}
                                        />
                                        <Label htmlFor="e-routine-manual" className="text-sm font-normal leading-snug">
                                            Write the routine myself
                                            <span className="block text-xs text-muted-foreground">
                                                Off means it is read from the course’s batch schedule, which uses the
                                                real class titles and changes whenever the schedule does.
                                            </span>
                                        </Label>
                                    </div>

                                    {routine.manual && (
                                        <div className="space-y-3">
                                            {/* Start time, duration and type are deliberately not editable here:
                                                the funnel never shows per-session times any more — every session
                                                follows the batch time the visitor picked and is stated ONCE, on the
                                                pricing section, as "every class is 60 minutes". Type is fixed at
                                                "guided" (mode: 'live' under the hood) for the same reason: there is
                                                nothing left on the page that would show a different type. Existing
                                                rows keep whatever was already stored (e.g. a fixed Saturday Q&A
                                                time) — this only removes the ability to SET those from here. */}
                                            <div className="hidden md:grid md:grid-cols-[72px_1fr] md:gap-2 text-xs text-muted-foreground">
                                                <span />
                                                <span>Session</span>
                                            </div>

                                            {routine.days.map((d, i) => {
                                                const set = (patch: Partial<typeof d>) => setRoutine((r) => {
                                                    if (!r) return r;
                                                    const days = [...r.days];
                                                    days[i] = { ...days[i], ...patch };
                                                    return { ...r, days };
                                                });
                                                return (
                                                    <div
                                                        key={d.day_of_week}
                                                        className="space-y-2 border-b pb-3 last:border-b-0 last:pb-0 md:space-y-0 md:border-0 md:pb-0 md:grid md:grid-cols-[72px_1fr] md:gap-2 md:items-center"
                                                    >
                                                        <span className="block text-xs font-medium md:font-normal md:text-muted-foreground">
                                                            {DAY_LABEL[d.day_of_week]}
                                                        </span>
                                                        <Input
                                                            value={d.session_title}
                                                            placeholder="No session"
                                                            onChange={(e) => set({ session_title: e.target.value })}
                                                        />
                                                    </div>
                                                );
                                            })}

                                            <p className="text-xs text-muted-foreground">
                                                Leave a day blank for no session. Every session follows the batch time
                                                the visitor picked and runs 60 minutes, guided — shown once on the
                                                pricing section rather than per day.
                                            </p>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button onClick={() => void saveEdit()} disabled={saving}>
                            {saving ? 'Saving…' : 'Save changes'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ---------------- archive / delete ---------------- */}
            <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {/* The heading has to name every option the dialog actually offers.
                                It previously said "Archive" whenever hard-delete was unavailable,
                                which hid the force-delete panel sitting right below it — and it
                                offered to archive a funnel that was already archived. */}
                            {assessment?.can_hard_delete
                                ? 'Remove this funnel?'
                                : deleting?.status === 'archived'
                                    ? 'Delete this funnel?'
                                    : assessment?.can_force_delete
                                        ? 'Archive or delete this funnel?'
                                        : 'Archive this funnel?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-2">
                                <p>
                                    {deleting?.status === 'archived' ? (
                                        <><span className="font-medium">{deleting?.name}</span> is already archived and offline.</>
                                    ) : (
                                        <>
                                            <span className="font-medium">{deleting?.name}</span> will be taken offline.
                                            {deleting?.status === 'published' && ' Its link stops opening the page, so remove it from any running ads.'}
                                        </>
                                    )}
                                </p>

                                {assessment === null && <p>Checking whether this one can be deleted outright…</p>}

                                {assessment?.can_hard_delete && (
                                    <p>
                                        This funnel was never published and nobody has registered through it, so
                                        nothing can be pointing at its link. It is safe to delete permanently —
                                        or archive it if you might want it back.
                                    </p>
                                )}

                                {assessment && !assessment.can_hard_delete && (
                                    <>
                                        {deleting?.status !== 'archived' && (
                                            <p>
                                                <span className="font-medium">Archive</span> keeps the record and its link,
                                                so no future funnel can claim the same link and send an old ad's traffic to
                                                a different offer. You can restore it from the Archived filter.
                                            </p>
                                        )}

                                        {assessment.can_force_delete ? (
                                            <div className="space-y-2 rounded-md border border-destructive/40 p-3">
                                                <p className="text-sm font-medium text-destructive">Or delete it for good</p>
                                                <p className="text-xs">
                                                    This funnel{' '}
                                                    {[
                                                        assessment.was_published && 'has been published',
                                                        assessment.lead_count > 0 && `has ${assessment.lead_count} registered ${assessment.lead_count === 1 ? 'person' : 'people'}`,
                                                    ].filter(Boolean).join(' and ')}
                                                    , so deleting needs confirmation. It disappears from every list here.
                                                    Its link stays permanently reserved — that is what stops a future
                                                    funnel reusing it — and anyone who registered keeps their record.
                                                </p>
                                                <p className="text-xs">
                                                    Type <span className="font-mono font-medium">{deleting?.slug}</span> to confirm:
                                                </p>
                                                <Input
                                                    value={confirmSlug}
                                                    onChange={(e) => setConfirmSlug(e.target.value)}
                                                    placeholder={deleting?.slug}
                                                    autoComplete="off"
                                                    className="font-mono text-xs"
                                                />
                                            </div>
                                        ) : (
                                            <p className="text-xs">
                                                This funnel cannot be deleted:{' '}
                                                {assessment.subscription_count}{' '}
                                                {assessment.subscription_count === 1 ? 'customer mandate references' : 'customer mandates reference'} it,
                                                and their billing record has to stay traceable. Archive it instead.
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        {assessment?.can_hard_delete && (
                            <Button variant="destructive" disabled={purging} onClick={() => void confirmPurge()}>
                                {purging ? 'Deleting…' : 'Delete permanently'}
                            </Button>
                        )}
                        {assessment && !assessment.can_hard_delete && assessment.can_force_delete && (
                            <Button
                                variant="destructive"
                                disabled={purging || confirmSlug.trim() !== deleting?.slug}
                                onClick={() => void confirmPurge()}
                            >
                                {purging ? 'Deleting…' : 'Delete permanently'}
                            </Button>
                        )}
                        {/* Archiving something already archived is a no-op that reads as an action. */}
                        {deleting?.status !== 'archived' && (
                            <AlertDialogAction onClick={() => void confirmDelete()}>Archive</AlertDialogAction>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
