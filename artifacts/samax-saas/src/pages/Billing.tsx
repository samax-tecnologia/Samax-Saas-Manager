import { useLocation, useParams } from "wouter";
import { Layout } from "@/components/layout/Layout";
import { useGetSaasBilling, getGetSaasBillingQueryKey } from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

export default function Billing() {
  const params = useParams();
  const id = params.id ? parseInt(params.id) : 0;
  const [, setLocation] = useLocation();

  const { data, isLoading, isError } = useGetSaasBilling(id, {
    query: {
      enabled: !!id,
      queryKey: getGetSaasBillingQueryKey(id)
    }
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return <Badge className="bg-secondary/20 text-secondary hover:bg-secondary/30 border-secondary/20">Pago</Badge>;
      case "pending":
        return <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-400 hover:bg-amber-500/30 border-amber-500/20">Pendente</Badge>;
      case "failed":
        return <Badge className="bg-destructive/20 text-destructive hover:bg-destructive/30 border-destructive/20">Falhou</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <Layout>
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => setLocation("/")}
          className="w-10 h-10 rounded-full flex items-center justify-center bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shadow-sm"
          data-testid="btn-back"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </button>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold text-primary tracking-tight font-headline">
              {isLoading ? <Skeleton className="h-8 w-48 inline-block" /> : data?.saasName}
            </h1>
            <Badge variant="outline" className="text-xs font-mono bg-muted/50">
              {isLoading ? <Skeleton className="h-4 w-20 inline-block" /> : data?.plan}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1">Gerenciamento financeiro e histórico de faturamento.</p>
        </div>
      </div>

      {isError ? (
        <div className="bg-destructive/10 border border-destructive/20 rounded-2xl p-8 text-center text-destructive">
          <span className="material-symbols-outlined text-4xl mb-2">error</span>
          <h3 className="text-lg font-bold mb-1">Erro ao carregar dados</h3>
          <p>Não foi possível carregar as informações de faturamento deste serviço.</p>
          <button 
            onClick={() => setLocation("/")}
            className="mt-4 px-4 py-2 bg-destructive text-destructive-foreground rounded-lg text-sm font-semibold"
          >
            Voltar ao Dashboard
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-card p-6 rounded-3xl border border-card-border shadow-sm glass-card">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Custo Mensal Atual</p>
              {isLoading ? (
                <Skeleton className="h-9 w-32" />
              ) : (
                <p className="text-3xl font-bold text-primary font-headline font-mono">{formatCurrency(data?.monthlyCost || 0)}</p>
              )}
            </div>
            <div className="bg-card p-6 rounded-3xl border border-card-border shadow-sm glass-card">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Data de Renovação</p>
              {isLoading ? (
                <Skeleton className="h-9 w-32" />
              ) : (
                <div className="flex items-center gap-3">
                  <p className="text-2xl font-bold text-foreground font-headline">{data?.renewalDate ? formatDate(data.renewalDate) : ''}</p>
                  <span className="material-symbols-outlined text-muted-foreground">event</span>
                </div>
              )}
            </div>
            <div className="bg-primary/5 p-6 rounded-3xl border border-primary/20 shadow-sm glass-card relative overflow-hidden">
              <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-primary/10 to-transparent"></div>
              <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-2">Próxima Fatura</p>
              {isLoading ? (
                <Skeleton className="h-9 w-32" />
              ) : (
                <p className="text-3xl font-bold text-primary font-headline font-mono">{formatCurrency(data?.nextBillingAmount || 0)}</p>
              )}
            </div>
          </div>

          <div className="bg-card rounded-[2rem] border border-card-border overflow-hidden shadow-sm">
            <div className="px-8 py-6 bg-muted/20 border-b border-border/50 flex justify-between items-center">
              <h3 className="font-bold text-foreground font-headline text-lg flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">receipt_long</span>
                Histórico de Faturamento
              </h3>
              <button className="text-sm font-semibold text-primary hover:underline flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">download</span>
                Baixar Faturas
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-muted/30 border-b border-border/50">
                  <tr>
                    <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">ID da Fatura</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Data</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Descrição</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Origem</th>
                    <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right">Valor</th>
                    <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <tr key={i}>
                        <td className="px-8 py-5"><Skeleton className="h-5 w-24" /></td>
                        <td className="px-6 py-5"><Skeleton className="h-5 w-24" /></td>
                        <td className="px-6 py-5"><Skeleton className="h-5 w-48" /></td>
                        <td className="px-6 py-5"><Skeleton className="h-5 w-16" /></td>
                        <td className="px-6 py-5"><Skeleton className="h-5 w-24 ml-auto" /></td>
                        <td className="px-8 py-5"><Skeleton className="h-6 w-20 mx-auto rounded-full" /></td>
                      </tr>
                    ))
                  ) : data?.billingHistory.map((record) => (
                    <tr key={record.id} className="hover:bg-muted/20 transition-colors" data-testid={`billing-row-${record.id}`}>
                      <td className="px-8 py-5">
                        <span className="text-xs font-mono font-medium text-muted-foreground">{record.invoiceNumber || `INV-${record.id.toString().padStart(6, '0')}`}</span>
                      </td>
                      <td className="px-6 py-5">
                        <span className="text-sm font-medium text-foreground">{formatDate(record.billingDate)}</span>
                      </td>
                      <td className="px-6 py-5">
                        <span className="text-sm text-foreground">{record.description}</span>
                      </td>
                      <td className="px-6 py-5">
                        {record.source === "email" ? (
                          <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 text-[10px] gap-1">
                            <span className="material-symbols-outlined text-[12px]">mark_email_read</span>
                            Email
                          </Badge>
                        ) : record.source === "api" ? (
                          <Badge className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20 hover:bg-blue-500/20 text-[10px]">API</Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">Manual</Badge>
                        )}
                      </td>
                      <td className="px-6 py-5 text-right">
                        <span className="text-sm font-bold text-foreground font-mono">{formatCurrency(record.amount)}</span>
                      </td>
                      <td className="px-8 py-5 text-center">
                        {getStatusBadge(record.status)}
                      </td>
                    </tr>
                  ))}
                  {data?.billingHistory.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-8 py-12 text-center text-muted-foreground">
                        Nenhum histórico de faturamento encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}
