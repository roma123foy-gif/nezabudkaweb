import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendFcm } from "@/lib/fcm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ggvveaakeqbczljeqldq.supabase.co";
const KEY_ =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_M7Y1ejxv5p2goVA33dX2gA_vFB9DKcv";

// Приложение в телефоне открыто с адреса https://localhost, поэтому нужен CORS
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: CORS });

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** Рассылка push родственникам и врачу пациента. Пишет только сам пациент. */
export async function POST(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return json({ error: "no auth" }, 401);

  let body: { pid?: string; kind?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad json" }, 400);
  }
  const { pid, kind } = body;
  const text = String(body.text ?? "").slice(0, 140);
  if (!pid || (kind !== "sos" && kind !== "miss")) {
    return json({ error: "bad request" }, 400);
  }

  // Действуем от имени пользователя: права проверяет база (RLS и функция push_targets)
  const sb = createClient(URL_, KEY_, {
    global: { headers: { Authorization: header } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u.user || u.user.id !== pid) return json({ error: "forbidden" }, 403);

  const { data: prof } = await sb
    .from("profiles")
    .select("full_name")
    .eq("id", pid)
    .maybeSingle();
  const name = prof?.full_name ?? "Пациент";

  const { data: targets, error } = await sb.rpc("push_targets", { pid, k: kind });
  if (error) return json({ error: "targets" }, 500);
  const tokens: string[] = (targets ?? []).map((r: { token: string }) => r.token);
  if (tokens.length === 0) return json({ sent: 0 });

  const title = kind === "sos" ? `${name}: SOS!` : `${name}: пропуск лекарства`;
  const msgBody =
    kind === "sos" ? "Нажал(а) кнопку SOS. Свяжитесь срочно." : text || "Приём пропущен";
  const sent = await sendFcm(tokens, title, msgBody, { kind, pid });
  return json({ sent });
}
