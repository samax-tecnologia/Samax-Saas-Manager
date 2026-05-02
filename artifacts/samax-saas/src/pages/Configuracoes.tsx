import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout/Layout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { customFetch } from "@workspace/api-client-react";

interface NotificationSettings {
  notifyEmail: string | null;
  notifyOnUnmatched: boolean;
  notifyOnFailed: boolean;
  appBaseUrl: string | null;
}

interface SaasNotificationItem {
  id: number;
  name: string;
  vendor: string;
  notifyEmailOverride: string | null;
  notificationsEnabled: boolean;
}

const settingsKey = ["notificationSettings"] as const;
const saasNotifyKey = ["saasNotifications"] as const;

async function fetchSettings(): Promise<NotificationSettings> {
  return customFetch("/api/notification-settings", { method: "GET" });
}

async function patchSettings(patch: Partial<NotificationSettings>): Promise<NotificationSettings> {
  return customFetch("/api/notification-settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

async function fetchSaasNotifications(): Promise<{ items: SaasNotificationItem[] }> {
  return customFetch("/api/saas-notifications", { method: "GET" });
}

async function patchSaasNotifications(
  id: number,
  patch: { notifyEmailOverride?: string | null; notificationsEnabled?: boolean },
): Promise<SaasNotificationItem> {
  return customFetch(`/api/saas/${id}/notifications`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export default function Configuracoes() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: settings, isLoading } = useQuery({
    queryKey: settingsKey,
    queryFn: fetchSettings,
  });

  const { data: saasData, isLoading: isLoadingSaas } = useQuery({
    queryKey: saasNotifyKey,
    queryFn: fetchSaasNotifications,
  });

  const [notifyEmail, setNotifyEmail] = useState("");
  const [appBaseUrl, setAppBaseUrl] = useState("");
  const [notifyOnUnmatched, setNotifyOnUnmatched] = useState(true);
  const [notifyOnFailed, setNotifyOnFailed] = useState(true);

  // Hydrate the form whenever the server payload arrives. We only run this on
  // the initial fetch; subsequent saves come through the mutation's onSuccess
  // and don't need to clobber in-flight edits.
  useEffect(() => {
    if (!settings) return;
    setNotifyEmail(settings.notifyEmail ?? "");
    setAppBaseUrl(settings.appBaseUrl ?? "");
    setNotifyOnUnmatched(settings.notifyOnUnmatched);
    setNotifyOnFailed(settings.notifyOnFailed);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: (patch: Partial<NotificationSettings>) => patchSettings(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKey, updated);
      toast({ title: "Salvo", description: "Preferências de notificação atualizadas." });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao salvar",
        description: err.message ?? "Tente novamente.",
        variant: "destructive",
      });
    },
  });

  const saasMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: number;
      patch: { notifyEmailOverride?: string | null; notificationsEnabled?: boolean };
    }) => patchSaasNotifications(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: saasNotifyKey });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro",
        description: err.message ?? "Não foi possível atualizar.",
        variant: "destructive",
      });
    },
  });

  const handleSave = () => {
    saveMutation.mutate({
      notifyEmail: notifyEmail.trim() ? notifyEmail.trim() : null,
      notifyOnUnmatched,
      notifyOnFailed,
      appBaseUrl: appBaseUrl.trim() ? appBaseUrl.trim() : null,
    });
  };

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold text-primary tracking-tight font-headline">Configurações</h1>
        <p className="text-muted-foreground mt-1">
          Defina quem recebe notificações quando uma fatura precisa de revisão manual.
        </p>
      </div>

      <div className="bg-card rounded-2xl border border-card-border shadow-sm p-6 space-y-6 max-w-3xl">
        <div>
          <h2 className="text-lg font-bold text-foreground font-headline">Notificações de revisão</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Sempre que uma fatura recebida por email cair como <strong>não vinculada</strong> ou <strong>falha</strong>, enviaremos um email para o destinatário abaixo com link direto para revisar.
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="notifyEmail">Email do destinatário (global)</Label>
              <Input
                id="notifyEmail"
                type="email"
                placeholder="financeiro@empresa.com"
                value={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.value)}
                data-testid="input-notify-email"
              />
              <p className="text-[11px] text-muted-foreground">
                Deixe em branco para desativar globalmente.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="appBaseUrl">URL pública do app</Label>
              <Input
                id="appBaseUrl"
                type="url"
                placeholder="https://samax.example.com"
                value={appBaseUrl}
                onChange={(e) => setAppBaseUrl(e.target.value)}
                data-testid="input-app-base-url"
              />
              <p className="text-[11px] text-muted-foreground">
                Usada para montar o link no email (<span className="font-mono">/importacoes?focus=&lt;id&gt;</span>).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="flex items-start gap-3 p-3 rounded-lg border border-border/50 cursor-pointer">
                <Switch
                  checked={notifyOnUnmatched}
                  onCheckedChange={setNotifyOnUnmatched}
                  data-testid="switch-notify-unmatched"
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">Faturas sem vínculo</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Avise quando o remetente não bate com nenhum SaaS.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3 p-3 rounded-lg border border-border/50 cursor-pointer">
                <Switch
                  checked={notifyOnFailed}
                  onCheckedChange={setNotifyOnFailed}
                  data-testid="switch-notify-failed"
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">Falhas de extração</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Avise quando o LLM não conseguir extrair um valor.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex justify-end pt-2 border-t border-border/40">
              <Button
                onClick={handleSave}
                disabled={saveMutation.isPending}
                data-testid="btn-save-notification-settings"
              >
                {saveMutation.isPending ? "Salvando…" : "Salvar"}
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-card rounded-2xl border border-card-border shadow-sm p-6 mt-6 max-w-3xl">
        <h2 className="text-lg font-bold text-foreground font-headline">Override por SaaS</h2>
        <p className="text-xs text-muted-foreground mt-1 mb-4">
          Opcional. Se preenchido, o email da SaaS substitui o destinatário global para faturas matchadas com aquela assinatura. Desligue para silenciar uma SaaS específica.
        </p>

        {isLoadingSaas ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : !saasData?.items?.length ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Nenhum SaaS cadastrado ainda.</p>
        ) : (
          <div className="divide-y divide-border/40 -mx-2">
            {saasData.items.map((item) => (
              <SaasNotificationRow
                key={item.id}
                item={item}
                onUpdate={(patch) => saasMutation.mutate({ id: item.id, patch })}
                isPending={saasMutation.isPending && saasMutation.variables?.id === item.id}
              />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}

interface SaasRowProps {
  item: SaasNotificationItem;
  onUpdate: (patch: { notifyEmailOverride?: string | null; notificationsEnabled?: boolean }) => void;
  isPending: boolean;
}

function SaasNotificationRow({ item, onUpdate, isPending }: SaasRowProps) {
  const [override, setOverride] = useState(item.notifyEmailOverride ?? "");

  // Sync local input state when the parent payload changes (e.g. after save).
  useEffect(() => {
    setOverride(item.notifyEmailOverride ?? "");
  }, [item.notifyEmailOverride]);

  const dirty = (override.trim() || null) !== (item.notifyEmailOverride ?? null);

  const handleBlur = () => {
    if (!dirty) return;
    onUpdate({ notifyEmailOverride: override.trim() ? override.trim() : null });
  };

  return (
    <div
      className="flex flex-wrap items-center gap-3 px-2 py-3"
      data-testid={`saas-notify-row-${item.id}`}
    >
      <div className="flex-1 min-w-[180px]">
        <p className="text-sm font-semibold text-foreground">{item.name}</p>
        <p className="text-[11px] text-muted-foreground">{item.vendor}</p>
      </div>
      <Input
        type="email"
        placeholder="(usar destinatário global)"
        value={override}
        disabled={!item.notificationsEnabled}
        onChange={(e) => setOverride(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="w-72"
        data-testid={`input-saas-notify-${item.id}`}
      />
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <Switch
          checked={item.notificationsEnabled}
          onCheckedChange={(v) => onUpdate({ notificationsEnabled: v })}
          disabled={isPending}
          data-testid={`switch-saas-notify-${item.id}`}
        />
        <span>{item.notificationsEnabled ? "Ativo" : "Silenciado"}</span>
      </label>
    </div>
  );
}
