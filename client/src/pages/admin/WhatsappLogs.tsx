import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import WhatsappLogService, { WhatsappLogEntry, WhatsappLogFilter, WhatsappLogStatus } from '@/services/WhatsappLogService';
import { PaginationControls } from '@/components/admin/PaginationControls';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, RefreshCw, CheckCircle2, XCircle, ListChecks, Clock, RotateCw } from 'lucide-react';
import { toast } from 'sonner';

type StatusFilter = WhatsappLogFilter;
const PAGE_SIZE = 50;
const EMPTY_SUMMARY = { total: 0, delivered: 0, pending: 0, failed: 0 };

const STATUS_BADGE: Record<WhatsappLogStatus, { label: string; className: string }> = {
  accepted: { label: 'Accepted', className: 'bg-gray-100 text-gray-800' },
  sent: { label: 'Sent', className: 'bg-blue-100 text-blue-800' },
  delivered: { label: 'Delivered', className: 'bg-green-100 text-green-800' },
  read: { label: 'Read', className: 'bg-green-100 text-green-800' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800' },
};

const FILTER_LABELS: Record<StatusFilter, string> = {
  all: 'All',
  delivered: 'Delivered',
  pending: 'Waiting for report',
  failed: 'Failed',
};

const WhatsappLogs: React.FC = () => {
  const { userRole } = useAuth();
  const [logs, setLogs] = useState<WhatsappLogEntry[]>([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const fetchLogs = useCallback(async (pageToLoad: number, statusToLoad: StatusFilter, showRefresh = false) => {
    showRefresh ? setRefreshing(true) : setLoading(true);
    try {
      const res = await WhatsappLogService.getLogs(pageToLoad, PAGE_SIZE, statusToLoad);
      if (res.success && res.data) {
        setLogs(res.data.logs || []);
        setSummary({ ...EMPTY_SUMMARY, ...(res.data.summary || {}) });
        setTotalPages(res.data.pagination?.totalPages || 1);
        setTotalItems(res.data.pagination?.totalItems || 0);
      } else {
        toast.error(res.message || 'Failed to fetch WhatsApp logs');
        setLogs([]);
      }
    } catch (e) {
      toast.error('An error occurred while fetching WhatsApp logs');
      setLogs([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs(page, status);
  }, [page, status, fetchLogs]);

  if (userRole !== 'admin') {
    return (
      <div className="flex items-center justify-center h-full">
        <h1 className="text-2xl font-bold text-red-500">You don't have permission to access this page</h1>
      </div>
    );
  }

  const formatWhen = (iso?: string) =>
    iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';

  const setFilter = (f: StatusFilter) => { setStatus(f); setPage(1); };

  const retry = async (log: WhatsappLogEntry) => {
    const who = log.userName || log.phone;
    const st = statusOf(log);
    const warning = st === 'delivered' || st === 'read'
      ? `WhatsApp says this was already ${st === 'read' ? 'read' : 'delivered'}. Send it to ${who} again anyway?`
      : `Send this ${log.context?.kind === 'class_link' ? 'class link' : 'message'} to ${who} again now?`;
    if (!window.confirm(warning)) return;
    setRetryingId(log._id);
    try {
      const res = await WhatsappLogService.retry(log._id);
      res.success ? toast.success(res.message) : toast.error(res.message);
      await fetchLogs(page, status, true);
    } finally {
      setRetryingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center space-x-2">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Loading WhatsApp logs...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <MessageSquare className="h-6 w-6" />
            WhatsApp Logs
          </h1>
          <p className="text-gray-600 mt-1">Every WhatsApp sent via MSG91, kept for the last 30 days</p>
        </div>
        <Button onClick={() => fetchLogs(page, status, true)} disabled={refreshing} variant="outline" className="flex items-center gap-2">
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Sends</CardTitle>
            <ListChecks className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{summary.total}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Delivered</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{summary.delivered}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Waiting for report</CardTitle>
            <Clock className="h-4 w-4 text-gray-500" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-gray-700">{summary.pending}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Failed</CardTitle>
            <XCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-red-600">{summary.failed}</div></CardContent>
        </Card>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2">
        {(['all', 'delivered', 'pending', 'failed'] as StatusFilter[]).map((f) => (
          <Button key={f} size="sm" variant={status === f ? 'default' : 'outline'} onClick={() => setFilter(f)}>
            {FILTER_LABELS[f]}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Send History</CardTitle>
          <CardDescription>Newest first. The status updates when MSG91 reports what WhatsApp did. "Accepted" means MSG91 took the message and no report has come yet.</CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="text-center py-8">
              <MessageSquare className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No logs</h3>
              <p className="text-gray-500">No WhatsApp sends recorded for this filter yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time (IST)</TableHead>
                    <TableHead>User / WhatsApp number</TableHead>
                    <TableHead>Template</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log._id}>
                      <TableCell className="whitespace-nowrap">{formatWhen(log.createdAt)}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className={log.userName ? 'font-medium' : 'font-medium text-gray-400'}>
                          {log.userName || 'Name not found'}
                        </div>
                        <div className="font-mono text-sm">{formatPhone(log.phone)}</div>
                        {log.userEmail && !log.userEmail.endsWith('.invalid') && (
                          <div className="text-xs text-gray-500">{log.userEmail}</div>
                        )}
                      </TableCell>
                      <TableCell>{log.template || '—'}</TableCell>
                      <TableCell>
                        <StatusBadge log={log} />
                      </TableCell>
                      <TableCell className="max-w-md text-sm text-gray-600">
                        <LogDetails log={log} formatWhen={formatWhen} />
                        {log.canRetry && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-2 h-7 gap-1"
                            disabled={retryingId === log._id}
                            onClick={() => retry(log)}
                          >
                            <RotateCw className={`h-3 w-3 ${retryingId === log._id ? 'animate-spin' : ''}`} />
                            Retry now
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {totalItems > 0 && (
                <PaginationControls
                  currentPage={page}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  canGoNext={page < totalPages}
                  canGoPrevious={page > 1}
                  startIndex={(page - 1) * PAGE_SIZE}
                  endIndex={Math.min(page * PAGE_SIZE, totalItems)}
                  totalItems={totalItems}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

/** "+91 90000 00001" for an Indian number, otherwise the digits with a "+". */
const formatPhone = (phone: string) => {
  const d = (phone || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return d ? `+${d}` : phone;
};

const statusOf = (log: WhatsappLogEntry): WhatsappLogStatus =>
  log.status ?? (log.success ? 'accepted' : 'failed');

const StatusBadge: React.FC<{ log: WhatsappLogEntry }> = ({ log }) => {
  const badge = STATUS_BADGE[statusOf(log)];
  return <Badge className={badge.className}>{badge.label}</Badge>;
};

/** Why it failed in plain words, plus what happened next (retries, support alert). */
const LogDetails: React.FC<{ log: WhatsappLogEntry; formatWhen: (iso?: string) => string }> = ({ log, formatWhen }) => {
  const failed = statusOf(log) === 'failed';
  const isClassLink = log.context?.kind === 'class_link';
  const retryNumber = (log.attempt ?? 1) - 1;
  return (
    <div className="space-y-1">
      {failed ? (
        <div className="text-red-700" title={log.failure_reason || log.error || ''}>
          {log.failureSimple || log.error || 'Failed'}
        </div>
      ) : (
        <div className="truncate font-mono text-xs" title={log.requestId || ''}>{log.requestId || '—'}</div>
      )}
      {isClassLink && (
        <div className="text-xs text-gray-500">
          Class link{log.context?.course ? ` · ${log.context.course}` : ''}{log.context?.class_time ? ` · ${log.context.class_time}` : ''}
          {retryNumber > 0 && <> · Retry {retryNumber} of 3</>}
        </div>
      )}
      {!isClassLink && retryNumber > 0 && (
        <div className="text-xs text-gray-500">Automatic retry {retryNumber} of 3</div>
      )}
      {failed && !isClassLink && log.failure_outcome === 'retries_used' && (
        <div className="text-xs text-gray-500">Not sent again: it already failed 3 times</div>
      )}
      {failed && !isClassLink && log.failure_outcome === 'not_retryable' && (
        <div className="text-xs text-gray-500">Not sent again automatically: trying again would not help</div>
      )}
      {failed && !isClassLink && log.failure_outcome === 'too_late' && (
        <div className="text-xs text-gray-500">Not sent again: it is now over a day old</div>
      )}
      {log.failure_outcome === 'retry' && (
        <div className="text-xs text-gray-500">Sent again automatically (see the newer row)</div>
      )}
      {log.support_alerted_at && (
        <div className="text-xs font-medium text-orange-700">Support alerted at {formatWhen(log.support_alerted_at)}</div>
      )}
      {log.manual_retry_at && (
        <div className="text-xs text-gray-500">Retried by hand at {formatWhen(log.manual_retry_at)}</div>
      )}
      {log.failure_outcome === 'alert_failed' && (
        <div className="text-xs font-medium text-red-700">Support alert could not be sent</div>
      )}
    </div>
  );
};

export default WhatsappLogs;
