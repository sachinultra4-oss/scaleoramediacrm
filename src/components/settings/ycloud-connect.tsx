'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  Unplug,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function YCloudConnectCard() {
  const { canEditSettings } = useAuth();

  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [savedPhone, setSavedPhone] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/whatsapp/ycloud/webhook`
      : '/api/whatsapp/ycloud/webhook';

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/whatsapp/ycloud/config', {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setConnected(Boolean(data.connected));
        setSavedPhone(data.phoneNumber ?? '');
        if (data.phoneNumber) setPhoneNumber(data.phoneNumber);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) {
      toast.error('Please enter your YCloud API key');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/whatsapp/ycloud/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKey.trim(),
          phoneNumber: phoneNumber.trim(),
          webhookSecret: webhookSecret.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to connect YCloud');
        return;
      }
      toast.success(`YCloud connected (${data.phoneNumber})`);
      setApiKey('');
      await loadStatus();
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch('/api/whatsapp/ycloud/config', {
        method: 'DELETE',
      });
      if (res.ok) {
        setConnected(false);
        setSavedPhone('');
        toast.success('YCloud disconnected');
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    toast.success('YCloud webhook URL copied');
  };

  return (
    <Card className="glass-card scaleora-gradient-border mb-6">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 text-emerald-400">
              <PlugZap className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base">
                Simple WhatsApp Connection (YCloud)
              </CardTitle>
              <CardDescription>
                Connect your WhatsApp Business number in 60 seconds with just your YCloud API key.
              </CardDescription>
            </div>
          </div>

          {loading ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          ) : connected ? (
            <Badge className="gap-1 bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="size-3" />
              Connected · {savedPhone}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">
              Not connected
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={handleConnect} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="yc-key">YCloud API Key</Label>
            <div className="relative">
              <Input
                id="yc-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                disabled={!canEditSettings}
                placeholder={connected ? '•••••••••••• (enter to update)' : 'Paste your X-API-Key from YCloud'}
                className="pr-9"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Toggle API key visibility"
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="yc-phone">
              WhatsApp Number <span className="text-xs text-muted-foreground">(optional auto-detect)</span>
            </Label>
            <Input
              id="yc-phone"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              disabled={!canEditSettings}
              placeholder="+919876543210"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="yc-secret">
              Webhook Signing Secret <span className="text-xs text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="yc-secret"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              disabled={!canEditSettings}
              placeholder="Paste YCloud webhook secret if enabled"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button type="submit" disabled={!canEditSettings || saving}>
              {saving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              {connected ? 'Update YCloud Connection' : 'Connect YCloud'}
            </Button>
            {connected && (
              <Button
                type="button"
                variant="ghost"
                disabled={!canEditSettings || disconnecting}
                onClick={handleDisconnect}
                className="text-destructive hover:text-destructive"
              >
                <Unplug className="mr-1.5 size-4" />
                Disconnect
              </Button>
            )}
          </div>
        </form>

        <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-1.5">
          <p className="text-xs font-medium text-foreground">
            Step 2: Paste this Webhook URL in YCloud → Developers → Webhooks
          </p>
          <p className="text-[11px] text-muted-foreground">
            Select event <code className="rounded bg-muted px-1">whatsapp.inbound_message.received</code> so customer messages appear live in Conversations.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <Input readOnly value={webhookUrl} className="h-8 font-mono text-xs" />
            <Button type="button" size="sm" variant="outline" onClick={copyWebhook}>
              <Copy className="mr-1 size-3.5" />
              Copy
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
