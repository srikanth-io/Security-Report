import { useEffect, useRef, useState } from 'react';
import { ui } from '@security-report/content';
import { useToast } from '../providers/toast.provider';

/**
 * Keeps what is typed in a form through a refresh, the back button or a
 * session that ends, until it is saved or discarded (user decision 2026-12-31).
 * The record itself changes only on Save.
 *
 * Kept in this tab only (sessionStorage), per person, and gone after sign-out
 * or when the tab closes: it can hold client findings. Never use it for a
 * password or a code.
 */
const PREFIX = 'draft:';
let owner: string | null = null;

/** Called before the signed-in screens are drawn. Someone else's drafts are dropped. */
export function setDraftOwner(userId: string) {
  owner = userId;
  for (const k of storedKeys()) if (!k.startsWith(`${PREFIX}${userId}:`)) sessionStorage.removeItem(k);
}

export function forgetDrafts() {
  for (const k of storedKeys()) sessionStorage.removeItem(k);
}

const storedKeys = () => Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX));
const nameOf = (key: string) => `${PREFIX}${owner}:${key}`;

function write(key: string, json: string) {
  if (!owner) return;
  try {
    sessionStorage.setItem(nameOf(key), json);
  } catch {
    // Full: the form still works, only without a kept copy.
  }
}

/** One text that is saved when the field loses focus. */
export const keptText = {
  read: (key: string) => (owner ? sessionStorage.getItem(nameOf(key)) : null),
  write,
  forget: (key: string) => sessionStorage.removeItem(nameOf(key)),
};

type Options<T> = {
  /** Names the form and the record it edits. */
  key: string;
  /** Everything the person can type or choose. Plain data only. */
  value: T;
  /** Puts a kept value back into the form. */
  restore: (value: T) => void;
  /** A page: true once the form holds the stored record. */
  ready?: boolean;
  /** A dialog, instead of `ready`: closing it throws the draft away. */
  open?: boolean;
};

export function useKeptDraft<T>({ key, value, restore, ready, open }: Options<T>) {
  const toast = useToast();
  const active = open ?? ready ?? true;
  const json = JSON.stringify(value) ?? 'null';
  // What the form started from. Read one render after `active`, because the form fills itself in an effect too.
  const [started, setStarted] = useState<string | null>(null);
  const base = useRef<{ key: string; json: string } | null>(null);
  const put = useRef(restore);
  put.current = restore;

  useEffect(() => {
    setStarted(active ? key : null);
    return () => {
      base.current = null;
    };
  }, [active, key]);

  // Closed by the person, not by leaving the page: then nothing is drawn again.
  const wasOpen = useRef<string | null>(null);
  useEffect(() => {
    if (open === undefined) return;
    if (open) wasOpen.current = key;
    else if (wasOpen.current) {
      keptText.forget(wasOpen.current);
      wasOpen.current = null;
    }
  }, [open, key]);

  useEffect(() => {
    if (!active || started !== key) return;
    if (base.current?.key !== key) {
      base.current = { key, json };
      const kept = keptText.read(key);
      if (kept === null || kept === json) return;
      put.current(JSON.parse(kept) as T);
      toast.snackbar(ui.common.keptDraft.restored, {
        action: { label: ui.common.keptDraft.discard, onClick: () => put.current(JSON.parse(base.current?.json ?? json) as T) },
      });
      return;
    }
    if (json === base.current.json) keptText.forget(key);
    else write(key, json);
  }, [active, started, key, json, toast]);

  return {
    /** The value the server now holds. */
    saved: (now: T) => {
      if (!base.current) return;
      base.current.json = JSON.stringify(now) ?? 'null';
      keptText.forget(base.current.key);
    },
  };
}
