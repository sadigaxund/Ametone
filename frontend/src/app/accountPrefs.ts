// Display settings belong to the account (docs/plan.md phase 7): on a browser shared by two accounts, each keeps its
// own Background, Background Sound, rain, interface size, start view and stories choices. They stay in this browser's
// storage; when another account signs in here, the current ones are set aside under the last account's id and that
// account's come back (the page reloads once so every setting reads them).

const KEYS = ["ametone.backdrop", "ametone.ambient", "ametone.rain", "ametone.uiScale", "ametone.libraryStart", "ametone.stories.daily", "ametone.stats.range", "ametone.stats.top"];
const LAST = "ametone.account";

/** Called with the signed-in account's id (or "" when sign-in is off). Returns true when the page is reloading. */
export function switchAccountPrefs(uid: string): boolean {
  let last: string | null;
  try {
    last = localStorage.getItem(LAST);
  } catch {
    return false;
  }
  if (last === uid) return false;
  if (last === null || !uid) {
    // The first account on this browser (or sign-in turned off) keeps what is here.
    localStorage.setItem(LAST, uid);
    return false;
  }
  for (const k of KEYS) {
    const v = localStorage.getItem(k);
    if (v === null) localStorage.removeItem(`${LAST}.${last}.${k}`);
    else localStorage.setItem(`${LAST}.${last}.${k}`, v);
    const mine = localStorage.getItem(`${LAST}.${uid}.${k}`);
    if (mine === null) localStorage.removeItem(k);
    else localStorage.setItem(k, mine);
  }
  localStorage.setItem(LAST, uid);
  location.reload();
  return true;
}
