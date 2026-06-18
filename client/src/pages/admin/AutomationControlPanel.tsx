import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AutomationControlService, { AutomationSettingEntry } from '@/services/AutomationControlService';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Settings2, RefreshCw, Power, Info } from 'lucide-react';
import { toast } from 'sonner';

const AutomationControlPanel: React.FC = () => {
  const { userRole } = useAuth();
  const [settings, setSettings] = useState<AutomationSettingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Keys currently mid-update, so we can disable just that one switch.
  const [savingKeys, setSavingKeys] = useState<Set<string>>(new Set());

  const fetchSettings = useCallback(async (showRefresh = false) => {
    showRefresh ? setRefreshing(true) : setLoading(true);
    try {
      const res = await AutomationControlService.getSettings();
      if (res.success && res.data) {
        setSettings(res.data.settings || []);
      } else {
        toast.error(res.message || 'Failed to fetch automation settings');
      }
    } catch (e) {
      toast.error('An error occurred while fetching automation settings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleToggle = async (key: string, nextEnabled: boolean) => {
    const previous = settings;
    // Optimistic update for snappy UX; revert on failure.
    setSettings(prev => prev.map(s => (s.key === key ? { ...s, enabled: nextEnabled } : s)));
    setSavingKeys(prev => new Set(prev).add(key));

    const res = await AutomationControlService.updateSetting(key, nextEnabled);

    setSavingKeys(prev => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });

    if (res.success && res.data) {
      setSettings(res.data.settings);
      const label = res.data.settings.find(s => s.key === key)?.label || 'Automation';
      toast.success(`${label} ${nextEnabled ? 'enabled' : 'disabled'}`);
    } else {
      setSettings(previous);
      toast.error(res.message || 'Failed to update automation setting');
    }
  };

  if (userRole !== 'admin') {
    return (
      <div className="flex items-center justify-center h-full">
        <h1 className="text-2xl font-bold text-red-500">You don't have permission to access this page</h1>
      </div>
    );
  }

  const enabledCount = settings.filter(s => s.enabled).length;

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Settings2 className="h-6 w-6" /> Automation Control Panel
          </h1>
          <p className="text-muted-foreground mt-1">
            Turn the scheduled WhatsApp automations on or off. Changes take effect within a minute.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => fetchSettings(true)}
          disabled={refreshing || loading}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 text-blue-800 p-3 text-sm">
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <span>
          These switches control the <strong>scheduled automations</strong> only. One-time OTP messages
          (signup, forgot password, login) are not affected and will always be sent.
        </span>
      </div>

      {!loading && (
        <div className="text-sm text-muted-foreground">
          {enabledCount} of {settings.length} automations enabled
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <RefreshCw className="h-5 w-5 mr-2 animate-spin" /> Loading automations…
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {settings.map(s => {
            const saving = savingKeys.has(s.key);
            return (
              <Card key={s.key} className={s.enabled ? '' : 'opacity-80'}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Power className={`h-4 w-4 ${s.enabled ? 'text-green-600' : 'text-gray-400'}`} />
                        {s.label}
                      </CardTitle>
                      <Badge variant={s.enabled ? 'default' : 'secondary'}>
                        {s.enabled ? 'Active' : 'Paused'}
                      </Badge>
                    </div>
                    <Switch
                      checked={s.enabled}
                      disabled={saving}
                      onCheckedChange={(checked) => handleToggle(s.key, checked)}
                      aria-label={`Toggle ${s.label}`}
                    />
                  </div>
                </CardHeader>
                <CardContent>
                  <CardDescription>{s.description}</CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AutomationControlPanel;
