import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Layout } from "@/components/layout/Layout";
import { useGetSaasSummary, useListSaas, customFetch } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateSaasModal } from "@/components/CreateSaasModal";
import { SaasDetailsModal } from "@/components/SaasDetailsModal";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedSaasId, setSelectedSaasId] = useState<number | null>(null);

  const { data: summary, isLoading: isLoadingSummary } = useGetSaasSummary();
  const { data: saasList, isLoading: isLoadingList } = useListSaas();
  const { data: importsSummary } = useQuery({
    queryKey: ["emailImportsSummary"],
    queryFn: () =>
      customFetch<{ pending: number; matched: number; unmatched: number; failed: number; total: number; needsReview: number }>(
        "/api/email-imports/summary",
        { method: "GET" },
      ),
    refetchInterval: 15000,
  });

  const handleOpenDetails = (id: number) => {
    setSelectedSaasId(id);
    setDetailsModalOpen(true);
  };

  const handleManage = (id: number) => {
    setLocation(`/saas/${id}/billing`);
  };

  return (
    <Layout>
      {/* Page Header */}
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-extrabold text-primary tracking-tight font-headline">Gestão de Assinaturas SaaS</h1>
          <p className="text-muted-foreground mt-1">Monitore e otimize o ecossistema de software da sua empresa.</p>
        </div>
        <div className="flex gap-3">
          <button className="px-5 py-2.5 rounded-md border border-border text-foreground font-medium text-sm hover:bg-muted transition-colors" data-testid="btn-export">
            Exportar Relatório
          </button>
          <button 
            onClick={() => setCreateModalOpen(true)}
            className="px-5 py-2.5 rounded-md bg-gradient-to-br from-primary to-accent text-primary-foreground font-semibold text-sm shadow-md active:scale-95 transition-all"
            data-testid="btn-new-saas"
          >
            Nova Assinatura
          </button>
        </div>
      </div>

      {/* Bento Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Stat Card 1 */}
        <div className="bg-card p-6 rounded-3xl border border-card-border flex items-center justify-between overflow-hidden relative shadow-sm glass-card">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-primary/5 rounded-full blur-2xl"></div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Custo Mensal Total</p>
            {isLoadingSummary ? (
              <Skeleton className="h-9 w-32" />
            ) : (
              <>
                <p className="text-3xl font-bold text-primary font-headline" data-testid="stat-total-cost">{formatCurrency(summary?.totalMonthlyCost || 0)}</p>
                <div className="flex items-center gap-1 mt-2">
                  <span className="material-symbols-outlined text-secondary text-sm">trending_down</span>
                  <span className="text-xs text-secondary font-medium">-4.2% este mês</span>
                </div>
              </>
            )}
          </div>
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
            <span className="material-symbols-outlined text-primary">payments</span>
          </div>
        </div>

        {/* Stat Card 2 */}
        <div className="bg-card p-6 rounded-3xl border border-card-border flex items-center justify-between overflow-hidden relative shadow-sm glass-card">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-secondary/5 rounded-full blur-2xl"></div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Total de Assinaturas</p>
            {isLoadingSummary ? (
              <Skeleton className="h-9 w-24" />
            ) : (
              <>
                <p className="text-3xl font-bold text-primary font-headline" data-testid="stat-total-subs">{summary?.totalSubscriptions || 0} Serviços</p>
                <div className="flex items-center gap-1 mt-2">
                  <span className="text-xs text-muted-foreground">3 novas adicionadas</span>
                </div>
              </>
            )}
          </div>
          <div className="w-12 h-12 bg-secondary/10 rounded-xl flex items-center justify-center">
            <span className="material-symbols-outlined text-secondary">apps</span>
          </div>
        </div>

        {/* Stat Card 3 */}
        <div className="bg-card p-6 rounded-3xl border border-card-border flex items-center justify-between overflow-hidden relative shadow-sm glass-card">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-accent/5 rounded-full blur-2xl"></div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Custo Médio / Usuário</p>
            {isLoadingSummary ? (
              <Skeleton className="h-9 w-28" />
            ) : (
              <>
                <p className="text-3xl font-bold text-primary font-headline" data-testid="stat-avg-cost">{formatCurrency(summary?.avgCostPerUser || 0)}</p>
                <div className="flex items-center gap-1 mt-2 text-accent-foreground">
                  <span className="material-symbols-outlined text-sm">verified</span>
                  <span className="text-xs font-medium">Dentro do orçamento</span>
                </div>
              </>
            )}
          </div>
          <div className="w-12 h-12 bg-accent/20 rounded-xl flex items-center justify-center">
            <span className="material-symbols-outlined text-accent-foreground">person_pin</span>
          </div>
        </div>
      </div>

      {/* Inbound email banner */}
      {importsSummary && importsSummary.needsReview > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-500/20 rounded-full flex items-center justify-center">
              <span className="material-symbols-outlined text-amber-700 dark:text-amber-300">mark_email_unread</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{importsSummary.needsReview} {importsSummary.needsReview === 1 ? "fatura precisa" : "faturas precisam"} de revisão</p>
              <p className="text-xs text-muted-foreground">{importsSummary.unmatched} não vinculada{importsSummary.unmatched === 1 ? "" : "s"}, {importsSummary.failed} com erro de extração.</p>
            </div>
          </div>
          <button
            onClick={() => setLocation("/importacoes")}
            className="text-xs font-bold text-amber-800 dark:text-amber-200 hover:underline px-4"
            data-testid="btn-review-imports"
          >
            Revisar agora →
          </button>
        </div>
      )}

      {/* Top Spend Insight */}
      {!isLoadingSummary && summary?.topCategoryName && (
        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
              <span className="material-symbols-outlined text-primary">lightbulb</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-primary">Insight de Otimização</p>
              <p className="text-xs text-muted-foreground">Sua categoria de maior gasto é <strong className="text-foreground">{summary.topCategoryName}</strong> ({formatCurrency(summary.topCategoryAmount)}). Considere consolidar ferramentas.</p>
            </div>
          </div>
          <button className="text-xs font-bold text-primary hover:underline px-4">Ver Análise Completa</button>
        </div>
      )}

      {/* SaaS Management Table Section */}
      <div className="bg-card rounded-[2rem] border border-card-border overflow-hidden shadow-sm">
        <div className="px-8 py-6 flex items-center justify-between bg-muted/20 border-b border-border/50">
          <h3 className="font-bold text-foreground font-headline text-lg">Inventário de Software</h3>
          <div className="flex items-center gap-4">
            <button className="text-xs font-medium text-primary flex items-center gap-1 hover:text-primary/80 transition-colors">
              <span className="material-symbols-outlined text-sm">filter_list</span>
              Filtrar
            </button>
            <button className="text-xs font-medium text-primary flex items-center gap-1 hover:text-primary/80 transition-colors">
              <span className="material-symbols-outlined text-sm">sort</span>
              Ordenar
            </button>
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-muted/30 border-b border-border/50">
              <tr>
                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Serviço</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Responsável</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Usuários (Ativos/Pagos)</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right whitespace-nowrap">Preço Mensal</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground whitespace-nowrap">Próximo Pagto</th>
                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {isLoadingList ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td className="px-8 py-5"><Skeleton className="h-12 w-full" /></td>
                    <td className="px-6 py-5"><Skeleton className="h-6 w-24" /></td>
                    <td className="px-6 py-5"><Skeleton className="h-4 w-32" /></td>
                    <td className="px-6 py-5"><Skeleton className="h-6 w-24 ml-auto" /></td>
                    <td className="px-6 py-5"><Skeleton className="h-6 w-20" /></td>
                    <td className="px-8 py-5"><Skeleton className="h-8 w-32 mx-auto" /></td>
                  </tr>
                ))
              ) : saasList?.map((saas) => (
                <tr key={saas.id} className="hover:bg-muted/20 transition-colors group" data-testid={`saas-row-${saas.id}`}>
                  <td className="px-8 py-5">
                    <div className="flex items-center gap-3">
                      <div className={`${saas.iconBg || 'bg-primary/10'} w-10 h-10 rounded-lg flex items-center justify-center border border-border/30`}>
                        <span className={`material-symbols-outlined ${saas.iconColor || 'text-primary'}`}>{saas.iconName || 'apps'}</span>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground" data-testid={`saas-name-${saas.id}`}>{saas.name}</p>
                        <p className="text-[11px] text-muted-foreground">{saas.plan}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-secondary/10 text-secondary text-[10px] flex items-center justify-center font-bold border border-secondary/20">
                        {saas.ownerName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                      </div>
                      <span className="text-xs font-medium text-foreground">{saas.ownerName}</span>
                    </div>
                  </td>
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden max-w-[80px]">
                        <div 
                          className={`h-full rounded-full ${saas.activeUsers / saas.totalSeats > 0.9 ? 'bg-destructive' : 'bg-secondary'}`} 
                          style={{ width: `${Math.min(100, (saas.activeUsers / saas.totalSeats) * 100)}%` }}
                        ></div>
                      </div>
                      <span className={`text-xs font-mono font-medium ${saas.activeUsers / saas.totalSeats > 0.9 ? 'text-destructive font-bold' : 'text-foreground'}`}>
                        {saas.activeUsers} / {saas.totalSeats}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-5 text-right">
                    <p className="text-sm font-bold text-primary font-mono tracking-tight">{formatCurrency(saas.monthlyCost)}</p>
                  </td>
                  <td className="px-6 py-5">
                    <span className="text-xs font-medium bg-muted text-foreground px-2 py-1 rounded border border-border/50">
                      {new Date(saas.renewalDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </td>
                  <td className="px-8 py-5">
                    <div className="flex justify-center gap-2">
                      <button 
                        onClick={() => handleOpenDetails(saas.id)}
                        className="px-3 py-1.5 rounded bg-muted/50 border border-border/50 text-[11px] font-bold text-primary hover:bg-muted transition-colors"
                        data-testid={`btn-details-${saas.id}`}
                      >
                        Detalhes
                      </button>
                      <button 
                        onClick={() => handleManage(saas.id)}
                        className="px-3 py-1.5 rounded bg-primary text-[11px] font-bold text-primary-foreground hover:opacity-90 transition-all shadow-sm"
                        data-testid={`btn-manage-${saas.id}`}
                      >
                        Gerenciar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {saasList?.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-8 py-12 text-center text-muted-foreground">
                    Nenhuma assinatura encontrada. Clique em "Nova Assinatura" para começar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateSaasModal open={createModalOpen} onOpenChange={setCreateModalOpen} />
      <SaasDetailsModal saasId={selectedSaasId} open={detailsModalOpen} onOpenChange={setDetailsModalOpen} />
    </Layout>
  );
}
