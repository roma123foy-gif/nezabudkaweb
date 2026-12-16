"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ROLE_HOME } from "./auth";
import { useStore } from "./store";

/** Уже вошедшего пользователя отправляет на экран его роли */
export function useRedirectIfAuthed() {
  const router = useRouter();
  const profile = useStore((s) => s.profile);
  const recovery = useStore((s) => s.recovery);
  useEffect(() => {
    if (profile && !recovery) router.replace(ROLE_HOME[profile.role]);
  }, [profile, recovery, router]);
  return Boolean(profile) && !recovery;
}
