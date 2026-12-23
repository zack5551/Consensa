"use client";

import { useSyncExternalStore } from "react";
import { readCall, subscribeCalls } from "@/lib/calls-store";

/**
 * The "Canada says" heading before a number can show. "Be one of the first to call" until this browser has a call
 * here, then "You're one of the first to call", so a fresh call never reads as if it didn't register (testers, 2026-12-20).
 */
export function FirstCallLabel({ slug, label, doneLabel }: { slug: string; label: string; doneLabel: string }) {
  const called = useSyncExternalStore(subscribeCalls, () => readCall(slug) !== null, () => false);
  return <>{called ? doneLabel : label}</>;
}
