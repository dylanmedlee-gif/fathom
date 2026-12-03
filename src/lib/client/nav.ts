"use client";

/** Updates the address bar without navigating (swapped out by the standalone browser build). */
export function replaceUrl(url: string) {
  window.history.replaceState(null, "", url);
}
