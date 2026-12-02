// One-time copy of this browser's saved settings from the Youtify names to Ametone (3.4.0). Imported first in main.tsx,
// before any module reads its setting. Old entries stay (a downgrade still finds them); delete this file, and the old
// entries with it, once the user says the migration can go.
try {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !(key.startsWith("youtify.") || key.startsWith("youtify_"))) continue;
    const next = "ametone" + key.slice("youtify".length);
    const value = localStorage.getItem(key);
    if (value !== null && localStorage.getItem(next) === null) localStorage.setItem(next, value);
  }
} catch {
  /* storage blocked: nothing saved to move */
}

export {};
