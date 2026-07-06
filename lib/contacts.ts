"use client";

/**
 * Address book (localStorage). Contacts are sent with every chat request and
 * injected into the agent's system prompt — the agent may ONLY use addresses
 * from here or ones the user pasted; it is instructed never to invent one.
 */
export interface Contact {
  name: string;
  address: string;
}

const KEY = "steward.contacts";

export function loadContacts(): Contact[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Contact =>
        !!c && typeof c === "object" && typeof (c as Contact).name === "string" && typeof (c as Contact).address === "string",
    );
  } catch {
    return [];
  }
}

export function saveContacts(contacts: Contact[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(contacts));
}

/** "SP2J6Z…9EJ7" style shortening for display. */
export function shortAddress(addr: string): string {
  return addr.length <= 12 ? addr : `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
