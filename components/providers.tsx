"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GraphData, Mode, Profile } from "@/lib/domain";
import type { ThemeMode } from "@/components/uistacks/theme-toggle";
import { analyze } from "@/lib/graph";
import { cacheGraph, cachedGraph, syncQueue } from "@/lib/offline";
import { message, RequestError } from "@/lib/client";

const THEME_STORAGE_KEY = "lokaakses-theme";

function applyThemeToDom(next: ThemeMode) {
  const root = document.documentElement;
  root.classList.toggle("dark", next === "dark");
  root.style.colorScheme = next;
}

function readStoredTheme(): ThemeMode | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : null;
  } catch {
    return null;
  }
}

function useAppState(profile: Profile | null) {
  const [data, setData] = useState<GraphData | null>(null);
  const [mode, setMode] = useState<Mode>("confirmed");
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [themeHydrated, setThemeHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [cached, setCached] = useState(false);
  const [now, setNow] = useState(Date.now());
  const etagRef = useRef<string | null>(null);
  const hasDataRef = useRef(false);

  const refresh = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const headers: HeadersInit = !force && etagRef.current ? { "If-None-Match": etagRef.current } : {};
      const response = await fetch("/api/data", { cache: "no-cache", headers });
      if (response.status === 304 && hasDataRef.current) {
        setCached(false);
        setError("");
        return;
      }
      const payload = await response.json().catch(() => ({ error: "Respons layanan tidak dapat dibaca." }));
      if (!response.ok) {
        throw new RequestError(payload.error ?? "Permintaan gagal.", response.status, payload.code);
      }
      const result = payload as GraphData;
      const nextEtag = response.headers.get("etag");
      if (nextEtag) etagRef.current = nextEtag;
      hasDataRef.current = true;
      setData(result);
      setCached(false);
      setError("");
      void cacheGraph(result).catch(() => {});
    } catch (err) {
      setError(message(err));
      if (!hasDataRef.current) {
        try {
          const saved = await cachedGraph();
          if (saved) {
            hasDataRef.current = true;
            setData(saved);
            setCached(true);
          }
        } catch {
          /* Browser storage may be disabled. */
        }
      } else {
        setCached(true);
      }
    } finally {
      setLoading(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    let alive = true;
    // Hydrate instantly from IndexedDB while fetching fresh snapshot in background
    void cachedGraph()
      .then((saved) => {
        if (alive && saved && !hasDataRef.current) {
          hasDataRef.current = true;
          setData(saved);
          setCached(true);
          setLoading(false);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) void refresh();
      });

    setOffline(!navigator.onLine);
    const online = () => {
      setOffline(false);
      void refresh();
    };
    const lost = () => setOffline(true);
    window.addEventListener("online", online);
    window.addEventListener("offline", lost);
    const timer = setInterval(() => {
      setNow(Date.now());
      if (navigator.onLine && document.visibilityState === "visible") void refresh();
    }, 60_000);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      alive = false;
      window.removeEventListener("online", online);
      window.removeEventListener("offline", lost);
      clearInterval(timer);
    };
  }, [refresh]);

  useEffect(() => {
    if (!profile || profile.must_change_password) return;
    const sync = () => {
      void syncQueue(profile.id).catch(() => {});
    };
    sync();
    const timer = setInterval(sync, 60_000);
    window.addEventListener("online", sync);
    window.addEventListener("queue-changed", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("queue-changed", sync);
    };
  }, [profile]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    applyThemeToDom(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* Ignore private browsing storage errors. */
    }
  }, []);

  useEffect(() => {
    const initial: ThemeMode = document.documentElement.classList.contains("dark") ? "dark" : "light";
    setThemeState(initial);
    setThemeHydrated(true);
    applyThemeToDom(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = (event: MediaQueryListEvent) => {
      if (readStoredTheme() !== null) return;
      const next: ThemeMode = event.matches ? "dark" : "light";
      setThemeState(next);
      applyThemeToDom(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next: ThemeMode =
        event.newValue === "dark" || event.newValue === "light"
          ? event.newValue
          : media.matches
            ? "dark"
            : "light";
      setThemeState(next);
      applyThemeToDom(next);
    };
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const analysis = useMemo(() => (data ? analyze(data, mode) : null), [data, mode, now]);
  return {
    profile,
    data,
    analysis,
    mode,
    setMode,
    theme,
    themeHydrated,
    setTheme,
    loading,
    error,
    offline,
    cached,
    now,
    refresh: () => refresh(true),
  };
}

const AppContext = createContext<ReturnType<typeof useAppState> | null>(null);

export function AppProvider({ profile, children }: { profile: Profile | null; children: ReactNode }) {
  const value = useAppState(profile);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("AppProvider missing");
  return context;
}
