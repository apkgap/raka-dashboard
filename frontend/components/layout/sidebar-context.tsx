"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type SidebarContextValue = {
  collapsed: boolean;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const inSettings = usePathname() === "/settings";
  const [settingsCollapsed, setSettingsCollapsed] = useState(true);
  const [normalCollapsed, setCollapsed] = useState(false);
  const collapsed = inSettings ? settingsCollapsed : normalCollapsed;
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("raka.sidebar.collapsed");
    if (saved === "1") {
      setCollapsed(true);
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    if (inSettings) {
      setSettingsCollapsed((current) => !current);
      return;
    }
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("raka.sidebar.collapsed", next ? "1" : "0");
      return next;
    });
  }, [inSettings]);

  const value = useMemo(
    () => ({ collapsed, toggleCollapsed, mobileOpen, setMobileOpen }),
    [collapsed, toggleCollapsed, mobileOpen],
  );

  return (
    <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
  );
}

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used inside SidebarProvider");
  }
  return context;
}
