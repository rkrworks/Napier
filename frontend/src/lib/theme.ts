"use client";

import { useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";
export type ThemePreference = ThemeMode | "system";

const STORAGE_KEY = "napier-theme";

function getSystemTheme(): ThemeMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function getStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    /* ignore storage errors */
  }
  return "system";
}

export function resolveEffectiveTheme(pref: ThemePreference = getStoredPreference()): ThemeMode {
  return pref === "system" ? getSystemTheme() : pref;
}

function applyThemeToDocument(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark");
  root.setAttribute("data-theme", mode);
}

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};

  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });

  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;

  const onMediaChange = () => {
    if (getStoredPreference() === "system") {
      applyThemeToDocument(getSystemTheme());
    }
    callback();
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      applyThemeToDocument(resolveEffectiveTheme());
      callback();
    }
  };

  media?.addEventListener("change", onMediaChange);
  window.addEventListener("storage", onStorage);

  return () => {
    observer.disconnect();
    media?.removeEventListener("change", onMediaChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (typeof document === "undefined") return false;
      return document.documentElement.classList.contains("dark");
    },
    () => false
  );
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getStoredPreference, () => "system");
}

export function setThemePreference(pref: ThemePreference) {
  if (typeof window === "undefined") return;
  try {
    if (pref === "system") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, pref);
    }
  } catch {
    /* ignore storage errors */
  }
  applyThemeToDocument(resolveEffectiveTheme(pref));
}

export function toggleTheme() {
  if (typeof document === "undefined") return;
  const currentlyDark = document.documentElement.classList.contains("dark");
  setThemePreference(currentlyDark ? "light" : "dark");
}
