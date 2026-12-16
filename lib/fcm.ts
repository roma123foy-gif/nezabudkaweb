import { GoogleAuth } from "google-auth-library";

let auth: GoogleAuth | null = null;
let projectId = "";

function client() {
  if (auth) return auth;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const credentials = JSON.parse(raw);
  projectId = credentials.project_id;
  auth = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
  });
  return auth;
}

/** Отправить одно и то же уведомление на список токенов. Возвращает, сколько ушло. */
export async function sendFcm(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, string>,
): Promise<number> {
  if (!tokens.length) return 0;
  const a = client();
  if (!a) return 0;
  const access = await a.getAccessToken();
  let sent = 0;
  await Promise.all(
    tokens.map(async (token) => {
      try {
        const r = await fetch(
          `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${access}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: {
                token,
                notification: { title, body },
                data,
                android: {
                  priority: "HIGH",
                  notification: { channel_id: "alerts", sound: "default" },
                },
              },
            }),
          },
        );
        if (r.ok) sent++;
      } catch {
        /* один недоступный токен не должен ронять остальных */
      }
    }),
  );
  return sent;
}
