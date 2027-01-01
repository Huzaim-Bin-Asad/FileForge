"use client";

import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

export function useLogout() {
  const router = useRouter();
  return async function logout() {
    const ok = await fetch("/api/auth/logout", { method: "POST" })
      .then((r) => r.ok)
      .catch(() => false);
    if (!ok) {
      toast.error("Couldn’t log you out. Check your connection and try again.");
      return;
    }
    router.push("/");
    router.refresh();
  };
}
