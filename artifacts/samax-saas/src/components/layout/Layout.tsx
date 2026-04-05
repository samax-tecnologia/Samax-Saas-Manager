import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Sidebar />
      <div className="ml-64 flex flex-col flex-1 min-h-screen">
        <Header />
        <main className="p-8 space-y-8 flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
