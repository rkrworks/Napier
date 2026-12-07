export const RUNTIME_API_KEY = "napier.runtime.apiUrl";
export const RUNTIME_SUPABASE_URL_KEY = "napier.runtime.supabaseUrl";
export const RUNTIME_SUPABASE_ANON_KEY = "napier.runtime.supabaseAnonKey";
const RUNTIME_EVENT = "napier:runtime-config-changed";

let snapshotVersion = 0;

export function normalizeHttpUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function getRuntimeApiUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return normalizeHttpUrl(window.localStorage.getItem(RUNTIME_API_KEY));
  } catch {
    return null;
  }
}

export function getRuntimeSupabaseConfig(): { url: string; anonKey: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const url = normalizeHttpUrl(window.localStorage.getItem(RUNTIME_SUPABASE_URL_KEY));
    const anonKey = (window.localStorage.getItem(RUNTIME_SUPABASE_ANON_KEY) ?? "").trim();
    if (!url || !anonKey) return null;
    return { url, anonKey };
  } catch {
    return null;
  }
}

export function saveRuntimeConfig(config: {
  apiUrl?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}): void {
  if (typeof window === "undefined") return;
  const cleanApi = normalizeHttpUrl(config.apiUrl);
  const cleanSupaUrl = normalizeHttpUrl(config.supabaseUrl);
  const cleanAnon = (config.supabaseAnonKey ?? "").trim();

  if (cleanApi) {
    window.localStorage.setItem(RUNTIME_API_KEY, cleanApi);
  } else {
    window.localStorage.removeItem(RUNTIME_API_KEY);
  }

  if (cleanSupaUrl && cleanAnon) {
    window.localStorage.setItem(RUNTIME_SUPABASE_URL_KEY, cleanSupaUrl);
    window.localStorage.setItem(RUNTIME_SUPABASE_ANON_KEY, cleanAnon);
  } else {
    window.localStorage.removeItem(RUNTIME_SUPABASE_URL_KEY);
    window.localStorage.removeItem(RUNTIME_SUPABASE_ANON_KEY);
  }

  snapshotVersion += 1;
  window.dispatchEvent(new CustomEvent(RUNTIME_EVENT));
}

export function clearRuntimeConfig(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(RUNTIME_API_KEY);
  window.localStorage.removeItem(RUNTIME_SUPABASE_URL_KEY);
  window.localStorage.removeItem(RUNTIME_SUPABASE_ANON_KEY);
  snapshotVersion += 1;
  window.dispatchEvent(new CustomEvent(RUNTIME_EVENT));
}

export function subscribeRuntimeConfig(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(RUNTIME_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(RUNTIME_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function getRuntimeConfigVersion(): number {
  return snapshotVersion;
}
