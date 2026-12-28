import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'edgeterminal_supabase_url_v1';
const STORAGE_KEY_KEY = 'edgeterminal_supabase_key_v1';

export function getStoredSupabaseConfig(): { url: string; anonKey: string } {
  const envUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').trim().replace(/^["']|["']$/g, '');
  const envKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '').trim().replace(/^["']|["']$/g, '');

  let localUrl = '';
  let localKey = '';
  try {
    localUrl = (localStorage.getItem(STORAGE_URL_KEY) ?? '').trim().replace(/^["']|["']$/g, '');
    localKey = (localStorage.getItem(STORAGE_KEY_KEY) ?? '').trim().replace(/^["']|["']$/g, '');
  } catch {
    // ignore localStorage errors
  }

  const url = localUrl || envUrl;
  const anonKey = localKey || envKey;
  return { url, anonKey };
}

export function saveSupabaseConfig(url: string, anonKey: string): void {
  try {
    localStorage.setItem(STORAGE_URL_KEY, url.trim().replace(/^["']|["']$/g, ''));
    localStorage.setItem(STORAGE_KEY_KEY, anonKey.trim().replace(/^["']|["']$/g, ''));
    client = null;
  } catch {
    // ignore
  }
}

export function clearSupabaseConfig(): void {
  try {
    localStorage.removeItem(STORAGE_URL_KEY);
    localStorage.removeItem(STORAGE_KEY_KEY);
    client = null;
  } catch {
    // ignore
  }
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getStoredSupabaseConfig();
  return Boolean(
    url &&
      anonKey &&
      url.startsWith('http') &&
      !url.includes('your-project-ref'),
  );
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getStoredSupabaseConfig();
  if (!isSupabaseConfigured() || !url || !anonKey) return null;
  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

