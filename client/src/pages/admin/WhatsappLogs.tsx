import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import WhatsappLogService, { WhatsappLogEntry } from '@/services/WhatsappLogService';
import { PaginationControls } from '@/components/admin/PaginationControls';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, RefreshCw, CheckCircle2, XCircle, ListChecks } from 'lucide-react';
import { toast } from 'sonner';

type StatusFilter = 'all' | 'sent' | 'failed';
const PAGE_SIZE = 50;

const WhatsappLogs: React.FC = () => {
  const { userRole } = useAuth();
  const [logs, setLogs] = useState<WhatsappLogEntry[]>([]);
  const [summary, setSummary] = useState({ total: 0, sent: 0, failed: 0 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchLogs = useCallback(async (pageToLoad: number, statusToLoad: StatusFilter, showRefresh = false) => {
    showRefresh ? setRefreshing(true) : setLoading(true);
    try {
      const res = await WhatsappLogService.getLogs(pageToLoad, PAGE_SIZE, statusToLoad);
      if (res.success && res.data) {
        setLogs(res.data.logs || []);
        setSummary(res.data.summary || { total: 0, sent: 0, failed: 0 });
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
          <p className="text-gray-600 mt-1">Audit of every WhatsApp send via MSG91 (cleared weekly, Sunday 11:59 AM)</p>
        </div>
        <Button onClick={() => fetchLogs(page, status, true)} disabled={refreshing} variant="outline" className="flex items-center gap-2">
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Sends</CardTitle>
            <ListChecks className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{summary.total}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Delivered/Accepted</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{summary.sent}</div></CardContent>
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
        {(['all', 'sent', 'failed'] as StatusFilter[]).map((f) => (
          <Button key={f} size="sm" variant={status === f ? 'default' : 'outline'} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'sent' ? 'Sent' : 'Failed'}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Send History</CardTitle>
          <CardDescription>Newest first. "Accepted" means MSG91 received it — check MSG91 Reports for final delivery.</CardDescription>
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
                    <TableHead>User</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Template</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Request ID / Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log._id}>
                      <TableCell className="whitespace-nowrap">{formatWhen(log.createdAt)}</TableCell>
                      <TableCell>
                        <div className="font-medium">{log.userName || 'Unknown'}</div>
                        <div className="text-sm text-gray-500">{log.userEmail || '—'}</div>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{log.phone}</TableCell>
                      <TableCell>{log.template || '—'}</TableCell>
                      <TableCell>
                        <Badge className={log.success ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>
                          {log.success ? 'Sent' : 'Failed'}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-md truncate text-sm text-gray-600" title={log.success ? (log.requestId || '') : (log.error || '')}>
                        {log.success ? (log.requestId || '—') : (log.error || '—')}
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

export default WhatsappLogs;
