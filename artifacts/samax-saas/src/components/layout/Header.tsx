export function Header() {
  return (
    <header className="flex justify-between items-center h-16 px-8 bg-background border-b border-border/40 text-sm sticky top-0 z-10">
      <div className="flex items-center flex-1">
        <div className="relative w-96">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-lg">search</span>
          <input 
            className="w-full bg-muted/50 border-none rounded-full py-2 pl-10 pr-4 text-xs focus:ring-1 focus:ring-primary outline-none transition-all" 
            placeholder="Search arboretum resources..." 
            type="text"
            data-testid="input-search-header"
          />
        </div>
      </div>
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-muted-foreground cursor-pointer hover:text-primary transition-colors">notifications</span>
          <span className="material-symbols-outlined text-muted-foreground cursor-pointer hover:text-primary transition-colors">help_outline</span>
        </div>
        <div className="h-8 w-px bg-border/60"></div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs font-bold text-foreground">Admin Samax</p>
            <p className="text-[10px] text-muted-foreground">Premium Plan</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-primary/10 border-2 border-background shadow-sm flex items-center justify-center overflow-hidden">
            <img 
              alt="User Profile" 
              className="w-full h-full object-cover" 
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuAdcMC9yTYxbPgKsyvk4vhYWiIWhivn9WO-Q9jGqfmsTA89-sGq7oK4PUjLon-_AKQmhO_f5eWMioOJCB051w6MBwMkTpo21uLuA0RaUThkXCVNC9nJXZlg0JwYzwYGncxgj-DHX-qiSl1ZUsNXxGdzIJ0rmr0n7id4t4bM8AoQV3pUSpQsTF0YNvB5ItvXQjBwBg6S24l_0J2RK-1mUvp8Nm7u5K_uAx3LFDOAZY28TtK-6Tqt6BSUDBdpmo975jpH5RP7FxPkTw"
            />
          </div>
        </div>
      </div>
    </header>
  );
}
