import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

// Small pop-up notifications in the corner: "waiting for MetaMask", "confirmed", "failed".

export type ToastKind = "pending" | "ok" | "error";
export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
  link?: string; // e.g. the transaction on Etherscan
}
type ToastInput = Omit<Toast, "id">;

interface ToastApi {
  show: (t: ToastInput) => number;
  update: (id: number, t: ToastInput) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  // finished toasts (ok / error) disappear by themselves after a few seconds
  const autoHide = useCallback((t: Toast) => {
    if (t.kind !== "pending") setTimeout(() => dismiss(t.id), t.kind === "error" ? 9000 : 7000);
  }, [dismiss]);

  const show = useCallback((input: ToastInput) => {
    const t = { ...input, id: nextId.current++ };
    setToasts((all) => [...all, t].slice(-5));
    autoHide(t);
    return t.id;
  }, [autoHide]);

  const update = useCallback((id: number, input: ToastInput) => {
    const t = { ...input, id };
    setToasts((all) => (all.some((x) => x.id === id) ? all.map((x) => (x.id === id ? t : x)) : [...all, t]));
    autoHide(t);
  }, [autoHide]);

  return (
    <ToastContext.Provider value={{ show, update, dismiss }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <span className="toast-icon">{t.kind === "pending" ? <span className="spinner" /> : t.kind === "ok" ? "✔" : "✖"}</span>
            <div className="toast-text">
              <b>{t.title}</b>
              {t.body && <span>{t.body}</span>}
              {t.link && (
                <a href={t.link} target="_blank" rel="noreferrer">
                  View on Etherscan ↗
                </a>
              )}
            </div>
            <button className="toast-close" aria-label="Close" onClick={() => dismiss(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>");
  return api;
}
