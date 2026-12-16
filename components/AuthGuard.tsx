"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth";
import { isConfigured } from "@/lib/supabase";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { SetupNotice } from "./SetupNotice";
import { Button } from "./ui/button";
import { Splash } from "./Splash";

/** Пускает на экран только вошедшего пользователя нужной роли */
export function AuthGuard({
  role,
  children,
}: {
  role?: Role;
  children: ReactNode;
}) {
  const ready = useStore((s) => s.ready);
  const profile = useStore((s) => s.profile);
  const userId = useStore((s) => s.userId);
  const authError = useStore((s) => s.authError);
  const router = useRouter();

  const allowed = role ? profile?.role === role : Boolean(profile);

  useEffect(() => {
    if (ready && !authError && !allowed)
      router.replace(profile ? "/" : "/login");
  }, [ready, authError, allowed, profile, router]);

  if (!isConfigured) return <SetupNotice />;
  if (!ready) return <Splash />;
  if (authError && userId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
        <h1 className="text-2xl font-bold">Не удалось загрузить данные</h1>
        <p className="text-lg text-muted">{authError}</p>
        <Button onClick={() => window.location.reload()}>Повторить</Button>
        <Button variant="outline" onClick={() => void signOut()}>
          Выйти
        </Button>
      </div>
    );
  }
  if (!allowed) return <Splash />;
  return <>{children}</>;
}

export { Splash };
