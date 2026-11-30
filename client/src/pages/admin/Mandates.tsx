import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';
import { formatINR, perPeriod } from '@/lib/funnelCopy';

/**
 * UPI Autopay mandate operations.
 *
 * Deliberately one page rather than a rebuild of the four existing payment
 * screens: every upfront and recurring debit is written as an ordinary Payment
 * row, so recurring revenue already shows up in the existing payments report
 * for free. What that report cannot show is mandate LIFECYCLE — which mandates
 * are failing, which look revoked, and whether any webhook was lost. That is
 * what this page is for.
 *
 * The default filter is pending + halted, because those are the only two states
 * that need a human.
 */

interface MandateRow {
    _id: string;
    state: string;
    recurring_amount_paise: number;
    /** Missing on mandates from before weekly billing = monthly. */
    billing_interval?: 'weekly' | 'monthly';
    charge_at: string | null;
    current_end: string | null;
    paid_count: number;
    consecutive_failures: number;
    last_failure_description: string | null;
    payment_method: string | null;
    upi_vpa_masked: string | null;
    drift_detected_at: string | null;
    razorpay_subscription_id: string;
    /** Missing on rows from before it was recorded: those are website purchases. */
    channel?: 'website' | 'whatsapp';
    createdAt: string;
    student_id?: { _id: string; first_name?: string; last_name?: string; phone?: string } | string;
    course_id?: { _id: string; title?: string } | string;
}

const STATE_TONE: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    active: 'default',
    authenticated: 'default',
    created: 'secondary',
    pending: 'destructive',
    halted: 'destructive',
    cancelled: 'outline',
    completed: 'outline',
    expired: 'outline',
    paused: 'secondary',
};

const fmtDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export default function Mandates() {
    const [rows, setRows] = useState<MandateRow[]>([]);
    const [health, setHealth] = useState<{ needsAttention: number; drifted: number; deadEvents: number } | null>(null);
    const [stateFilter, setStateFilter] = useState('needs_attention');
    const [sourceFilter, setSourceFilter] = useState('all');
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (stateFilter !== 'needs_attention') params.set('state', stateFilter);
            if (sourceFilter !== 'all') params.set('channel', sourceFilter);
            const qs = params.toString() ? `?${params}` : '';
            const [listRes, healthRes] = await Promise.all([
                fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subscriptions.adminList}${qs}`),
                fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subscriptions.adminHealth}`),
            ]);
            const list = await listRes.json().catch(() => null);
            const h = await healthRes.json().catch(() => null);
            if (!listRes.ok) toast.error(list?.message ?? 'Could not load mandates');
            setRows(list?.data?.subscriptions ?? []);
            setHealth(h?.data ?? null);
        } finally {
            setLoading(false);
        }
    }, [stateFilter, sourceFilter]);

    useEffect(() => { void load(); }, [load]);

    const studentName = (row: MandateRow) => {
        if (typeof row.student_id === 'object' && row.student_id) {
            return [row.student_id.first_name, row.student_id.last_name].filter(Boolean).join(' ') || '—';
        }
        return '—';
    };
    const studentPhone = (row: MandateRow) =>
        typeof row.student_id === 'object' && row.student_id ? row.student_id.phone ?? '' : '';
    const courseName = (row: MandateRow) =>
        typeof row.course_id === 'object' && row.course_id ? row.course_id.title ?? '—' : '—';

    const healthy = health && health.needsAttention === 0 && health.drifted === 0 && health.deadEvents === 0;

    return (
        <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold">UPI Autopay mandates</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Recurring revenue itself appears in Reports → Payments. This page is for mandate health.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void load()}>
                    <RefreshCw className="mr-2 h-4 w-4" /> Refresh
                </Button>
            </div>

            {/* If these three are zero, recurring billing is healthy. That is the
                whole ops story in one row. */}
            <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Need attention</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-semibold">{health?.needsAttention ?? '—'}</div>
                        <p className="text-xs text-muted-foreground">Retrying or stopped</p></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Drift detected</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-semibold">{health?.drifted ?? '—'}</div>
                        <p className="text-xs text-muted-foreground">Our state disagreed with Razorpay</p></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Dead webhooks</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-semibold">{health?.deadEvents ?? '—'}</div>
                        <p className="text-xs text-muted-foreground">Gave up after 8 attempts</p></CardContent>
                </Card>
            </div>

            {healthy && (
                <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                    Nothing needs attention — every mandate is current and no webhook was lost.
                </div>
            )}
            {health && health.deadEvents > 0 && (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <span>
                        {health.deadEvents} webhook event(s) could not be processed after repeated attempts. A
                        debit may have gone unrecorded — check the server logs for "DEAD WEBHOOK EVENT".
                    </span>
                </div>
            )}

            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-4">
                    <CardTitle>Mandates</CardTitle>
                    <div className="flex flex-wrap gap-2">
                    <Select value={sourceFilter} onValueChange={setSourceFilter}>
                        <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All sources</SelectItem>
                            <SelectItem value="website">Website</SelectItem>
                            <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        </SelectContent>
                    </Select>
                    <Select value={stateFilter} onValueChange={setStateFilter}>
                        <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="needs_attention">Needs attention</SelectItem>
                            <SelectItem value="all">All statuses</SelectItem>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="authenticated">Authenticated</SelectItem>
                            <SelectItem value="pending">Retrying</SelectItem>
                            <SelectItem value="halted">Stopped</SelectItem>
                            <SelectItem value="cancelled">Cancelled</SelectItem>
                            <SelectItem value="created">Awaiting approval</SelectItem>
                            <SelectItem value="expired">Expired</SelectItem>
                            <SelectItem value="paused">Paused</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                        </SelectContent>
                    </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    {loading ? (
                        <div className="text-sm text-muted-foreground">Loading…</div>
                    ) : rows.length === 0 ? (
                        <div className="text-sm text-muted-foreground">Nothing in this state.</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Student</TableHead>
                                        <TableHead>Course</TableHead>
                                        <TableHead>Source</TableHead>
                                        <TableHead>State</TableHead>
                                        <TableHead className="text-right">Recurring</TableHead>
                                        <TableHead>Next debit</TableHead>
                                        <TableHead className="text-right">Cycles</TableHead>
                                        <TableHead>Last failure</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.map((row) => (
                                        <TableRow key={row._id}>
                                            <TableCell>
                                                <div className="font-medium">{studentName(row)}</div>
                                                <div className="text-xs text-muted-foreground">{studentPhone(row)}</div>
                                            </TableCell>
                                            <TableCell className="text-sm">{courseName(row)}</TableCell>
                                            <TableCell>
                                                <Badge variant={row.channel === 'whatsapp' ? 'default' : 'outline'}>
                                                    {row.channel === 'whatsapp' ? 'WhatsApp' : 'Website'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={STATE_TONE[row.state] ?? 'secondary'}>{row.state}</Badge>
                                                {row.drift_detected_at && (
                                                    <div className="mt-1 text-xs text-amber-600">drift seen</div>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                                {formatINR(row.recurring_amount_paise)}{perPeriod(row.billing_interval)}
                                            </TableCell>
                                            <TableCell className="text-sm">{fmtDate(row.charge_at)}</TableCell>
                                            <TableCell className="text-right text-sm">{row.paid_count}</TableCell>
                                            <TableCell className="text-xs text-muted-foreground max-w-[220px]">
                                                {row.last_failure_description
                                                    ? `${row.last_failure_description}${row.consecutive_failures > 1 ? ` (×${row.consecutive_failures})` : ''}`
                                                    : '—'}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
