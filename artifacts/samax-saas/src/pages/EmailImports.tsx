import { useEffect, useMemo, useState } from "react";
import { useSearch } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout/Layout";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { customFetch } from "@workspace/api-client-react";
import { useListSaas, getListSaasQueryKey, getGetSaasBillingQueryKey } from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/format";

type StatusFilter = "all" | "pending" | "matched" | "unmatched" | "failed";

interface EmailImportListItem {
  id: number;
  receivedAt: string;
  fromEmail: string;
  fromName: string | null;
  subject: string;
  parsedStatus: "pending" | "matched" | "unmatched" | "failed";
  saasId: number | null;
  saasName: string | null;
  billingRecordId: number | null;
  vendor: string | null;
  amount: number | null;
  currency: string | null;
  billingDate: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  invoiceNumber: string | null;
  errorMessage: string | null;
}

function formatPeriod(start: string | null, end: string | null): string {
  if (!start && !end) return "—";
  const fmt = (d: string | null) => (d ? formatDate(d) : "?");
  if (start && end) return `${fmt(start)} → ${fmt(end)}`;
  return fmt(start ?? end);
}

interface ExtractedFields {
  vendor?: string | null;
  amount?: number | null;
  currency?: string | null;
  billingDate?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  invoiceNumber?: string | null;
  description?: string | null;
}

interface EmailImportDetail {
  id: number;
  messageId: string;
  receivedAt: string;
  fromEmail: string;
  fromName: string | null;
  subject: string;
  rawText: string;
  pdfText: string | null;
  parsedStatus: "pending" | "matched" | "unmatched" | "failed";
  saasId: number | null;
  saasName: string | null;
  billingRecordId: number | null;
  extractedData: ExtractedFields | null;
  errorMessage: string | null;
}

function statusBadge(status: EmailImportListItem["parsedStatus"]) {
  switch (status) {
    case "matched":
      return <Badge className="bg-secondary/20 text-secondary hover:bg-secondary/30 border-secondary/20">Vinculada</Badge>;
    case "unmatched":
      return <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-400 hover:bg-amber-500/30 border-amber-500/20">Não vinculada</Badge>;
    case "failed":
      return <Badge className="bg-destructive/20 text-destructive hover:bg-destructive/30 border-destructive/20">Falha</Badge>;
    case "pending":
    default:
      return <Badge variant="outline" className="text-xs">Processando…</Badge>;
  }
}

async function listImports(status: StatusFilter): Promise<{ items: EmailImportListItem[] }> {
  const url = status === "all" ? "/api/email-imports" : `/api/email-imports?status=${status}`;
  return customFetch(url, { method: "GET" });
}

async function getImport(id: number): Promise<EmailImportDetail> {
  return customFetch(`/api/email-imports/${id}`, { method: "GET" });
}

async function retryImport(id: number): Promise<EmailImportDetail> {
  return customFetch(`/api/email-imports/${id}/retry`, { method: "POST" });
}

async function assignImport(
  id: number,
  saasId: number,
  rememberDomain: boolean,
): Promise<EmailImportDetail> {
  return customFetch(`/api/email-imports/${id}/assign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ saasId, rememberDomain }),
  });
}

async function deleteImport(id: number): Promise<void> {
  await customFetch(`/api/email-imports/${id}`, { method: "DELETE" });
}

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "pending", label: "Processando" },
  { key: "matched", label: "Vinculadas" },
  { key: "unmatched", label: "Não vinculadas" },
  { key: "failed", label: "Falhas" },
];

export default function EmailImports() {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const search = useSearch();

  // Honor ?focus=<id> in the URL by auto-opening the detail sheet for that
  // import. Used by the "needs review" notification email to deep-link the
  // user straight into the import they need to triage. Runs whenever the
  // query string changes so navigating back into the page re-applies it.
  useEffect(() => {
    const params = new URLSearchParams(search);
    const focus = params.get("focus");
    if (!focus) return;
    const id = parseInt(focus, 10);
    if (Number.isFinite(id) && id > 0) {
      setSelectedId(id);
    }
  }, [search]);

  const { data, isLoading } = useQuery({
    queryKey: ["emailImports", filter],
    queryFn: () => listImports(filter),
    refetchInterval: 5000,
  });

  const { data: summary } = useQuery({
    queryKey: ["emailImportsSummary"],
    queryFn: () =>
      customFetch<{ pending: number; matched: number; unmatched: number; failed: number; total: number; needsReview: number }>(
        "/api/email-imports/summary",
        { method: "GET" },
      ),
    refetchInterval: 5000,
  });

  const { data: detail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ["emailImports", selectedId],
    queryFn: () => getImport(selectedId as number),
    enabled: selectedId != null,
  });

  const { data: saasList } = useListSaas();
  const [assignSaasId, setAssignSaasId] = useState<string>("");
  const [rememberDomain, setRememberDomain] = useState<boolean>(true);

  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ["emailImports"] });
    queryClient.invalidateQueries({ queryKey: ["emailImportsSummary"] });
    queryClient.invalidateQueries({ queryKey: getListSaasQueryKey() });
    if (detail?.saasId) {
      queryClient.invalidateQueries({ queryKey: getGetSaasBillingQueryKey(detail.saasId) });
    }
  };

  const retryMutation = useMutation({
    mutationFn: (id: number) => retryImport(id),
    onSuccess: () => {
      refreshLists();
      toast({ title: "Reprocessado", description: "A extração foi reexecutada." });
    },
    onError: () => toast({ title: "Erro", description: "Não foi possível reprocessar.", variant: "destructive" }),
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, saasId, rememberDomain: remember }: { id: number; saasId: number; rememberDomain: boolean }) =>
      assignImport(id, saasId, remember),
    onSuccess: (updated, variables) => {
      queryClient.invalidateQueries({ queryKey: ["emailImports"] });
      queryClient.invalidateQueries({ queryKey: ["emailImportsSummary"] });
      if (updated.saasId) {
        queryClient.invalidateQueries({ queryKey: getGetSaasBillingQueryKey(updated.saasId) });
      }
      if (variables.rememberDomain) {
        queryClient.invalidateQueries({ queryKey: getListSaasQueryKey() });
      }
      toast({
        title: "Vinculada",
        description: variables.rememberDomain
          ? "Fatura adicionada e domínio aprendido para futuras importações."
          : "Fatura adicionada ao SaaS escolhido.",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao vincular", description: err.message ?? "Falhou", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteImport(id),
    onSuccess: () => {
      refreshLists();
      setSelectedId(null);
      toast({ title: "Removida", description: "Importação descartada." });
    },
    onError: () => toast({ title: "Erro", description: "Não foi possível descartar.", variant: "destructive" }),
  });

  const items = data?.items ?? [];

  const counts = useMemo(
    () => ({
      pending: summary?.pending ?? 0,
      matched: summary?.matched ?? 0,
      unmatched: summary?.unmatched ?? 0,
      failed: summary?.failed ?? 0,
      total: summary?.total ?? 0,
    }),
    [summary],
  );

  return (
    <Layout>
      <div className="flex justify-between items-end mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-primary tracking-tight font-headline">Importações de Email</h1>
          <p className="text-muted-foreground mt-1">
            Faturas recebidas em <span className="font-mono text-primary">subscriptions@samax.io</span> são extraídas automaticamente e vinculadas à assinatura correspondente.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total", value: counts.total, color: "text-foreground" },
          { label: "Vinculadas", value: counts.matched, color: "text-secondary" },
          { label: "Não vinculadas", value: counts.unmatched, color: "text-amber-700 dark:text-amber-400" },
          { label: "Falhas", value: counts.failed, color: "text-destructive" },
        ].map((stat) => (
          <div key={stat.label} className="bg-card p-4 rounded-2xl border border-card-border shadow-sm">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">{stat.label}</p>
            <p className={`text-2xl font-bold font-headline mt-1 ${stat.color}`} data-testid={`stat-${stat.label.toLowerCase()}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <div className="bg-card rounded-[2rem] border border-card-border overflow-hidden shadow-sm">
        <div className="px-6 py-4 bg-muted/20 border-b border-border/50 flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                filter === f.key ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:bg-muted"
              }`}
              data-testid={`filter-${f.key}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-muted/30 border-b border-border/50">
              <tr>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Recebida em</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Remetente</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Fornecedor</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">SaaS</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Período</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Nº Fatura</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right">Valor</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="px-6 py-4">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-muted-foreground text-sm">
                    Nenhuma importação ainda. Encaminhe uma fatura para <span className="font-mono">subscriptions@samax.io</span>.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-muted/20 cursor-pointer transition-colors"
                    onClick={() => {
                      setSelectedId(item.id);
                      setAssignSaasId("");
                      setRememberDomain(true);
                    }}
                    data-testid={`import-row-${item.id}`}
                  >
                    <td className="px-6 py-4 text-xs text-muted-foreground whitespace-nowrap">{formatDate(item.receivedAt)}</td>
                    <td className="px-6 py-4">
                      <p className="text-sm font-bold text-foreground">{item.fromName ?? item.fromEmail}</p>
                      <p className="text-[11px] text-muted-foreground">{item.fromEmail}</p>
                    </td>
                    <td className="px-6 py-4 text-sm text-foreground">
                      {item.vendor ?? <span className="text-muted-foreground italic">—</span>}
                      {item.subject && (
                        <p className="text-[11px] text-muted-foreground truncate max-w-xs">{item.subject}</p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-foreground">{item.saasName ?? <span className="text-muted-foreground italic">—</span>}</td>
                    <td className="px-6 py-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatPeriod(item.periodStart, item.periodEnd)}
                    </td>
                    <td className="px-6 py-4 text-xs text-foreground font-mono">
                      {item.invoiceNumber ?? <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-6 py-4 text-right text-sm font-bold text-foreground font-mono">
                      {item.amount != null ? formatCurrency(item.amount) : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-6 py-4 text-center">{statusBadge(item.parsedStatus)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Sheet open={selectedId != null} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <SheetContent className="sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline text-xl text-primary">
              {isLoadingDetail ? <Skeleton className="h-7 w-64" /> : detail?.subject || "(sem assunto)"}
            </SheetTitle>
          </SheetHeader>

          {!detail || isLoadingDetail ? (
            <div className="space-y-4 py-6">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : (
            <div className="py-4 space-y-6">
              <div className="bg-muted/30 p-4 rounded-xl border border-border/40 text-xs space-y-1">
                <div><span className="text-muted-foreground">De:</span> <span className="font-mono">{detail.fromEmail}</span></div>
                <div><span className="text-muted-foreground">Recebida em:</span> {formatDate(detail.receivedAt)}</div>
                <div><span className="text-muted-foreground">Status:</span> {statusBadge(detail.parsedStatus)}</div>
                {detail.errorMessage && (
                  <div className="text-destructive mt-2 break-words"><strong>Erro:</strong> {detail.errorMessage}</div>
                )}
              </div>

              {detail.extractedData && (
                <div>
                  <h3 className="font-bold text-sm text-foreground mb-3">Campos extraídos</h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <Field label="Fornecedor" value={detail.extractedData.vendor} />
                    <Field label="Valor" value={detail.extractedData.amount != null ? formatCurrency(detail.extractedData.amount) : null} />
                    <Field label="Moeda" value={detail.extractedData.currency} />
                    <Field label="Data" value={detail.extractedData.billingDate} />
                    <Field label="Período início" value={detail.extractedData.periodStart} />
                    <Field label="Período fim" value={detail.extractedData.periodEnd} />
                    <Field label="Nº fatura" value={detail.extractedData.invoiceNumber} />
                    <Field label="Descrição" value={detail.extractedData.description} />
                  </div>
                </div>
              )}

              {(detail.parsedStatus === "unmatched" || detail.parsedStatus === "failed") && detail.extractedData?.amount != null && (() => {
                const selectedSaas = assignSaasId
                  ? saasList?.find((s) => String(s.id) === assignSaasId)
                  : undefined;
                return (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-3">
                    <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Vincular manualmente</p>
                    <p className="text-xs text-muted-foreground">
                      {detail.parsedStatus === "unmatched"
                        ? "Não encontramos um SaaS com domínio de email correspondente. Escolha qual assinatura registrar esta fatura."
                        : "A extração ficou parcial, mas há um valor disponível. Escolha o SaaS para registrar a fatura."}
                    </p>
                    <Select value={assignSaasId} onValueChange={setAssignSaasId}>
                      <SelectTrigger data-testid="select-assign-saas">
                        <SelectValue placeholder="Selecione um SaaS…" />
                      </SelectTrigger>
                      <SelectContent>
                        {saasList?.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>{s.name} <span className="text-muted-foreground">({s.vendor})</span></SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer select-none">
                      <Checkbox
                        checked={rememberDomain}
                        onCheckedChange={(v) => setRememberDomain(v === true)}
                        className="mt-0.5"
                        data-testid="checkbox-remember-domain"
                      />
                      <span>
                        Lembrar{" "}
                        <span className="font-mono text-primary">{detail.fromEmail}</span>
                        {" → "}
                        <span className="font-bold">{selectedSaas?.name ?? "este SaaS"}</span>{" "}
                        para vincular faturas futuras automaticamente.
                      </span>
                    </label>
                    <Button
                      onClick={() =>
                        assignSaasId &&
                        assignMutation.mutate({
                          id: detail.id,
                          saasId: parseInt(assignSaasId, 10),
                          rememberDomain,
                        })
                      }
                      disabled={!assignSaasId || assignMutation.isPending}
                      className="w-full"
                      data-testid="btn-assign-import"
                    >
                      {assignMutation.isPending ? "Vinculando…" : "Vincular e criar fatura"}
                    </Button>
                  </div>
                );
              })()}

              <div>
                <h3 className="font-bold text-sm text-foreground mb-2">Conteúdo do email</h3>
                <pre className="text-xs whitespace-pre-wrap bg-muted/30 p-4 rounded-xl border border-border/40 max-h-64 overflow-y-auto font-mono">
                  {detail.rawText || "(vazio)"}
                </pre>
              </div>

              {detail.pdfText && (
                <div>
                  <h3 className="font-bold text-sm text-foreground mb-2">Texto do PDF anexo</h3>
                  <pre className="text-xs whitespace-pre-wrap bg-muted/30 p-4 rounded-xl border border-border/40 max-h-48 overflow-y-auto font-mono">
                    {detail.pdfText}
                  </pre>
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-border/40">
                {(detail.parsedStatus === "failed" || detail.parsedStatus === "unmatched") && (
                  <Button
                    variant="outline"
                    onClick={() => retryMutation.mutate(detail.id)}
                    disabled={retryMutation.isPending}
                    data-testid="btn-retry-import"
                  >
                    {retryMutation.isPending ? "Reprocessando…" : "Tentar novamente"}
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="text-destructive hover:bg-destructive/10"
                  onClick={() => deleteMutation.mutate(detail.id)}
                  disabled={deleteMutation.isPending}
                  data-testid="btn-delete-import"
                >
                  Descartar
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </Layout>
  );
}

function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="bg-card p-3 rounded-lg border border-border/40">
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">{label}</p>
      <p className="text-sm text-foreground font-medium mt-0.5 break-words">
        {value != null && value !== "" ? value : <span className="text-muted-foreground italic">—</span>}
      </p>
    </div>
  );
}
