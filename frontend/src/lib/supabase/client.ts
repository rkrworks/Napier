import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { getRuntimeSupabaseConfig } from "../runtimeConfig";

export class SupabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseConfigError";
  }
}

export class SupabaseQueryError extends Error {
  code?: string;
  details?: string;
  constructor(message: string, code?: string, details?: string) {
    super(message);
    this.name = "SupabaseQueryError";
    this.code = code;
    this.details = details;
  }
}

let cachedClient: SupabaseClient<Database> | null = null;
let cachedSignature = "";

export function resetSupabaseClient(): void {
  cachedClient = null;
  cachedSignature = "";
}

export function getSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (url && anonKey) {
    return { url, anonKey };
  }
  return getRuntimeSupabaseConfig();
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function getSupabaseClient(): SupabaseClient<Database> {
  const config = getSupabaseConfig();
  if (!config) {
    throw new SupabaseConfigError(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }

  const signature = `${config.url}::${config.anonKey}`;
  if (cachedClient && cachedSignature === signature) return cachedClient;

  cachedSignature = signature;
  cachedClient = createClient<Database>(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });

  return cachedClient;
}

/**
 * Ensures the browser visitor has an authenticated Supabase session using
 * Supabase Anonymous Sign-In so every user gets a real auth.uid() for RLS.
 */
export async function ensureAnonymousSession(): Promise<string> {
  const client = getSupabaseClient();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();

  if (sessionError) {
    throw new SupabaseQueryError(
      `Failed to read Supabase auth session: ${sessionError.message}`,
      sessionError.code
    );
  }

  if (sessionData.session?.user?.id) {
    return sessionData.session.user.id;
  }

  const { data: signInData, error: signInError } = await client.auth.signInAnonymously();
  if (signInError) {
    throw new SupabaseQueryError(
      `Anonymous sign-in failed: ${signInError.message}`,
      signInError.code
    );
  }

  const userId = signInData.user?.id ?? signInData.session?.user?.id;
  if (!userId) {
    throw new SupabaseQueryError("Anonymous sign-in succeeded without a user ID.");
  }
  return userId;
}
