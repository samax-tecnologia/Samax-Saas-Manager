import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateSaas, getListSaasQueryKey, getGetSaasSummaryQueryKey } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";

const formSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório"),
  vendor: z.string().min(1, "Fornecedor é obrigatório"),
  category: z.string().min(1, "Categoria é obrigatória"),
  plan: z.string().min(1, "Plano é obrigatório"),
  monthlyCost: z.coerce.number().min(0, "Custo mensal deve ser maior ou igual a zero"),
  renewalDate: z.string().min(1, "Data de renovação é obrigatória"),
  ownerName: z.string().min(1, "Responsável é obrigatório"),
  totalSeats: z.coerce.number().min(1, "O total de licenças deve ser no mínimo 1"),
});

type FormValues = z.infer<typeof formSchema>;

interface CreateSaasModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CATEGORIES = [
  "Marketing",
  "Design",
  "Comunicação",
  "AI & ML",
  "DevOps",
  "Produtividade",
  "Segurança",
  "Financeiro",
];

export function CreateSaasModal({ open, onOpenChange }: CreateSaasModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createSaas = useCreateSaas();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      vendor: "",
      category: "",
      plan: "",
      monthlyCost: 0,
      renewalDate: new Date().toISOString().split('T')[0],
      ownerName: "",
      totalSeats: 1,
    },
  });

  const onSubmit = (data: FormValues) => {
    createSaas.mutate(
      { data: { ...data, iconName: "apps", iconColor: "text-primary", iconBg: "bg-primary/10" } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSaasQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetSaasSummaryQueryKey() });
          toast({
            title: "Assinatura criada",
            description: "A assinatura SaaS foi adicionada com sucesso ao inventário.",
          });
          onOpenChange(false);
          form.reset();
        },
        onError: () => {
          toast({
            title: "Erro ao criar",
            description: "Ocorreu um erro ao tentar criar a assinatura.",
            variant: "destructive",
          });
        }
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] bg-card text-card-foreground border-border">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl text-primary font-bold">Nova Assinatura</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Adicione um novo serviço SaaS ao seu inventário para começar a monitorá-lo.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome do Serviço</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: HubSpot" {...field} data-testid="input-saas-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="vendor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fornecedor</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: HubSpot, Inc." {...field} data-testid="input-saas-vendor" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-saas-category">
                          <SelectValue placeholder="Selecione a categoria" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CATEGORIES.map((cat) => (
                          <SelectItem key={cat} value={cat} data-testid={`select-item-category-${cat}`}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="plan"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Plano</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Enterprise" {...field} data-testid="input-saas-plan" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="monthlyCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Custo Mensal (R$)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" {...field} data-testid="input-saas-cost" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="totalSeats"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Total de Licenças</FormLabel>
                    <FormControl>
                      <Input type="number" {...field} data-testid="input-saas-seats" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="renewalDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data de Renovação</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} data-testid="input-saas-renewal" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="ownerName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Responsável (Owner)</FormLabel>
                  <FormControl>
                    <Input placeholder="Nome do responsável interno" {...field} data-testid="input-saas-owner" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-border/50 mt-6">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-saas">
                Cancelar
              </Button>
              <Button type="submit" disabled={createSaas.isPending} data-testid="button-submit-saas">
                {createSaas.isPending ? "Criando..." : "Criar Assinatura"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
