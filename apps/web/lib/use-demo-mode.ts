"use client";

import { useEffect, useState } from "react";

export function useDemoMode(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/demo-status", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const result = (await response.json()) as { enabled?: boolean };
        if (active) setEnabled(result.enabled === true);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  return enabled;
}
