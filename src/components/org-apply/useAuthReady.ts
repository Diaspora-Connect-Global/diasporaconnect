'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';

/** `ready` once the persisted sign-in state has loaded; `authed` is only meaningful then. */
export function useAuthReady(): { ready: boolean; authed: boolean } {
  const [ready, setReady] = useState(false);
  const authed = useAuthStore((s) => s.isAuthenticated());
  useEffect(() => {
    const off = useAuthStore.persist.onFinishHydration(() => setReady(true));
    if (useAuthStore.persist.hasHydrated()) setReady(true);
    return off;
  }, []);
  return { ready, authed: ready && authed };
}
