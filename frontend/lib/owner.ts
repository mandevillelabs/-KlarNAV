// Anonymous ownership: a random token kept in this browser only.
// Losing it (clearing site data) means losing access to the cases - by design.
const KEY = "klarnav.ownerToken";

export function getOwnerToken(): string {
  if (typeof window === "undefined") return "";
  let token = window.localStorage.getItem(KEY);
  if (!token) {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    window.localStorage.setItem(KEY, token);
  }
  return token;
}

export function forgetOwnerToken(): void {
  window.localStorage.removeItem(KEY);
}
