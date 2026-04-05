import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGetSaasUsers, getGetSaasUsersQueryKey } from "@workspace/api-client-react";
import { formatRelativeTime } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface SaasDetailsModalProps {
  saasId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SaasDetailsModal({ saasId, open, onOpenChange }: SaasDetailsModalProps) {
  const { data, isLoading, isError } = useGetSaasUsers(saasId as number, {
    query: {
      enabled: !!saasId && open,
      queryKey: saasId ? getGetSaasUsersQueryKey(saasId) : ["saasUsers", null]
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] bg-card text-card-foreground border-border max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl text-primary font-bold">
            {isLoading ? <Skeleton className="h-8 w-48" /> : `Detalhes: ${data?.saasName || "SaaS"}`}
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4 py-4">
            <div className="flex justify-between items-center bg-muted/30 p-4 rounded-xl border border-border/50">
              <div>
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-10 w-16" />
              </div>
              <Skeleton className="h-12 w-12 rounded-full" />
            </div>
            <div className="space-y-3 mt-6">
              {[1, 2, 3, 4].map(i => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          </div>
        ) : isError ? (
          <div className="py-8 text-center text-destructive">
            Erro ao carregar detalhes dos usuários.
          </div>
        ) : data ? (
          <div className="flex-1 overflow-hidden flex flex-col gap-6 py-2">
            <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 flex items-center justify-between overflow-hidden relative shadow-sm glass-card">
              <div className="absolute -right-4 -top-4 w-24 h-24 bg-primary/5 rounded-full blur-2xl"></div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Utilização de Licenças</p>
                <div className="flex items-baseline gap-2">
                  <p className="text-4xl font-bold text-primary font-headline" data-testid="text-active-users">{data.activeUsers}</p>
                  <p className="text-sm text-muted-foreground font-medium">/ {data.totalUsers} ativos</p>
                </div>
              </div>
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center">
                <span className="material-symbols-outlined text-primary text-2xl">group</span>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <h3 className="font-bold text-foreground mb-4 sticky top-0 bg-card py-2 z-10">Lista de Usuários</h3>
              <div className="space-y-2 pb-4">
                {data.users.map((user) => (
                  <div key={user.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/30 transition-colors border border-border/40" data-testid={`user-row-${user.id}`}>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm border border-primary/20">
                        {user.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground" data-testid={`text-user-name-${user.id}`}>{user.name}</p>
                        <p className="text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-[10px] uppercase text-muted-foreground font-medium">Último Login</p>
                        <p className="text-xs font-medium text-foreground">{formatRelativeTime(user.lastLoginAt)}</p>
                      </div>
                      <Badge variant={user.isActive ? "default" : "secondary"} className={user.isActive ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"}>
                        {user.isActive ? "Ativo" : "Inativo"}
                      </Badge>
                    </div>
                  </div>
                ))}
                {data.users.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    Nenhum usuário encontrado para este serviço.
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
