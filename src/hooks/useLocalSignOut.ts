'use client';

import { useCallback } from 'react';
import { useRouter } from '@/i18n/navigation';
import { clearStorage } from '@/lib/logout';
import { clearAllPostDrafts } from '@/hooks/usePostDraft';
import { useAuthStore } from '@/store/useAuthStore';
import { useUserStore } from '@/store/useUserStore';

/**
 * Ends the session in THIS browser and goes to sign-in. The one place that knows what
 * "signed out locally" means, shared by the account menu and the More page; the server
 * call (LogoutConfirmModal) is best-effort and runs before this.
 */
export function useLocalSignOut(): () => void {
  const router = useRouter();
  return useCallback(() => {
    clearStorage();
    // Unfinished posts (and their photos) must not wait in this browser for the next person.
    void clearAllPostDrafts();
    useAuthStore.getState().clearAuth();
    useUserStore.getState().clearUser();
    router.replace('/signin');
  }, [router]);
}
