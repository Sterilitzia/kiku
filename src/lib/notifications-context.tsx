"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";

export type NotificationKind = "success" | "error" | "info";

export type Notification = {
  id: string;
  kind: NotificationKind;
  title?: string;
  message: string;
};

type Ctx = {
  notifications: Notification[];
  notify: (n: Omit<Notification, "id">) => string;
  dismiss: (id: string) => void;
};

const NotificationCtx = createContext<Ctx | null>(null);

export function useNotifications() {
  const ctx = useContext(NotificationCtx);
  if (!ctx)
    throw new Error(
      "useNotifications must be inside NotificationProvider"
    );
  return ctx;
}

const AUTO_DISMISS_MS = 5000;

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const notify = useCallback(
    (n: Omit<Notification, "id">) => {
      counterRef.current += 1;
      const id = `n-${counterRef.current}-${Date.now()}`;
      setNotifications((prev) => [...prev, { ...n, id }]);
      setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      return id;
    },
    [dismiss]
  );

  return (
    <NotificationCtx.Provider value={{ notifications, notify, dismiss }}>
      {children}
    </NotificationCtx.Provider>
  );
}
