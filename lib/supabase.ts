import { createClient } from "@supabase/supabase-js";

// Адрес проекта и publishable-ключ (он публичный, защита данных — правила RLS в базе).
// Переменные окружения NEXT_PUBLIC_SUPABASE_* при желании переопределяют эти значения.
const DEFAULT_URL = "https://ggvveaakeqbczljeqldq.supabase.co";
const DEFAULT_KEY = "sb_publishable_M7Y1ejxv5p2goVA33dX2gA_vFB9DKcv";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_KEY;

export const isConfigured = Boolean(url && key);

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
