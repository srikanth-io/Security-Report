import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Toast, ToastClose, ToastDescription, ToastProvider as RadixToastProvider, ToastTitle, ToastViewport } from '../components/ui/toast';

type ToastEntry = {
  id: number;
  title: string;
  description?: string;
  variant?: 'default' | 'destructive';
};

type Ctx = {
  push: (t: Omit<ToastEntry, 'id'>) => void;
};

const ToastCtx = createContext<Ctx | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<ToastEntry[]>([]);

  const push = useCallback((t: Omit<ToastEntry, 'id'>) => {
    setList((prev) => [...prev, { id: Date.now() + Math.random(), ...t }]);
  }, []);

  const remove = (id: number) => setList((prev) => prev.filter((t) => t.id !== id));

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastCtx.Provider value={value}>
      <RadixToastProvider swipeDirection="right" duration={4000}>
        {children}
        {list.map((t) => (
          <Toast key={t.id} variant={t.variant} onOpenChange={(open) => { if (!open) remove(t.id); }}>
            <div className="grid gap-0.5">
              <ToastTitle className="text-sm font-semibold">{t.title}</ToastTitle>
              {t.description && <ToastDescription className="text-xs opacity-90">{t.description}</ToastDescription>}
            </div>
            <ToastClose />
          </Toast>
        ))}
        <ToastViewport />
      </RadixToastProvider>
    </ToastCtx.Provider>
  );
}

export function useToast(): Ctx {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
