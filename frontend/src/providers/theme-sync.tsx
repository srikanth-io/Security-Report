import { useEffect, useRef } from 'react';
import { api } from '../lib/api';
import { useSession } from './session.provider';
import { useTheme, type ThemeChoice } from './theme.provider';

/** Takes the theme from the account at sign-in, and saves a later change to it. */
export function ThemeSync() {
  const { state } = useSession();
  const { choice, set } = useTheme();
  const me = state.status === 'authed' ? state.me : null;
  // What the account holds, for the person it was read for.
  const saved = useRef<{ id: string; theme: ThemeChoice } | null>(null);

  useEffect(() => {
    if (!me) {
      saved.current = null;
      return;
    }
    if (saved.current?.id !== me.id) {
      // No choice on the account yet: keep this device's, and save only a change to it.
      saved.current = { id: me.id, theme: me.theme ?? choice };
      if (me.theme && me.theme !== choice) set(me.theme);
      return;
    }
    if (saved.current.theme === choice) return;
    saved.current = { id: me.id, theme: choice };
    // The theme has already changed on screen and on this device; a failed save only means other browsers do not get it.
    api.patch('/profile/updateProfile', { theme: choice }, { quiet: true }).catch(() => undefined);
  }, [me, choice, set]);

  return null;
}
