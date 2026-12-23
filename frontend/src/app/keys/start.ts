// The keys themselves: arrows move, OK / Enter presses, held it opens the menu, and a slider moves only once taken hold of.
import { usePlayer } from "@/stores/playerStore";
import { keysOn, mark, setKeys, TV } from "./mode";
import { entry, go, leavePlace, remember, select, type Dir } from "./move";
import { rowAt, topDialog } from "./stops";
import { startTyping, TEXT } from "./typing";

const DIRS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
const HOLD_MS = 500;

let held: HTMLElement | null = null; // the slider the arrows move now
let press: { el: HTMLElement; timer: ReturnType<typeof setTimeout>; done: boolean } | null = null;
let early = false; // something else was selected because the tracks were not there yet: the first track takes over
let waitUntil = 0; // a page still loading its tracks: wait before settling for something else

const openList = () => document.querySelector<HTMLElement>('[role="menu"][data-state="open"], [role="listbox"]');
const active = () => (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);

/** The selected stop, or null when the focus is nowhere useful (its element went away, a dialog just opened). */
function current(): HTMLElement | null {
  const el = active(), top = topDialog();
  if (!el || el === top || (top && !top.contains(el) && !openList())) return null;
  return el;
}

function hold(el: HTMLElement | null) {
  held?.closest("[data-key-at]")?.removeAttribute("data-key-held");
  held = el;
  el?.closest("[data-key-at]")?.setAttribute("data-key-held", "");
}

function settle() {
  const to = (early ? entry("bar") : null) ?? entry(topDialog() ? "dialog" : "main") ?? entry("bar");
  if (to) select(to);
}

const swallow = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };

/** In a text field the arrows move the cursor until its end. */
function inText(el: HTMLElement, dir: Dir): boolean {
  if (!el.matches(TEXT)) return false;
  const { value, selectionStart: a, selectionEnd: b } = el as HTMLInputElement;
  if (a === null || a !== b) return dir === "left" || dir === "right" ? a !== null : false;
  if (el.matches("textarea")) return dir === "up" || dir === "left" ? a > 0 : a < value.length;
  return dir === "left" ? a > 0 : dir === "right" ? a < value.length : false;
}

function onDown(e: KeyboardEvent) {
  early = false;
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (press && e.key === "Enter" && e.repeat) return swallow(e); // OK is still down: its repeats press nothing
  if (press) letGo(); // another key, or OK anew: its release never came
  if (e.key === "Tab") {
    hold(null);
    setKeys(true);
    return;
  }
  if (!keysOn()) return;
  const at = current(), dir = DIRS[e.key];
  if (e.key === "Escape") {
    if (held) { hold(null); swallow(e); }
    else if (e.isTrusted && topDialog() && document.querySelector("[role=tooltip]")) escAgain(topDialog());
    else if (!TV && !openList() && !topDialog()) { active()?.blur(); setKeys(false); }
    return;
  }
  // An open menu or list, and a grip that carries its row, use the arrows themselves.
  if (openList() || at?.matches('[aria-expanded="true"][role="combobox"], [aria-roledescription][aria-pressed="true"]')) return;
  if (dir) {
    if (e.shiftKey && !TV) return;
    if (held && at === held) return;
    if (at && inText(at, dir)) return;
    swallow(e);
    if (at) go(at, dir);
    else settle();
    return;
  }
  if (e.key !== "Enter" || !at) return;
  if (at.matches("[role=slider]")) { swallow(e); hold(held ? null : at); return; }
  if (startTyping(at)) return swallow(e);
  if (at.matches("input[type=search], [role=searchbox]")) { swallow(e); toResults(); return; }
  if (at.matches("[aria-haspopup=menu]")) setTimeout(() => firstItem(30));
  if (at.matches(TEXT) || at.matches("[aria-haspopup], select, [aria-roledescription]")) return;
  swallow(e);
  press = { el: at, done: false, timer: setTimeout(() => {
    if (!press) return;
    const r = at.getBoundingClientRect();
    press.done = !at.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + Math.min(r.width / 2, 200), clientY: r.top + r.height / 2 }));
    if (press.done) firstItem(30);
  }, HOLD_MS) };
}

function letGo() {
  clearTimeout(press?.timer);
  press = null;
}

/** A menu opened with OK, or by holding it, starts on its first item. */
function firstItem(tries: number) {
  const list = openList(), at = active();
  if (list && at?.matches("[role^=menuitem]")) return;
  list?.querySelector<HTMLElement>("[role=menuitem]:not([data-disabled])")?.focus();
  if (tries) setTimeout(() => firstItem(tries - 1), 40);
}

/** The selected button's tooltip takes the first Esc: the dialog it is in gets one too, unless it closed. */
function escAgain(was: HTMLElement | null) {
  setTimeout(() => {
    if (topDialog() === was) (active() ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  }, 50);
}

function onUp(e: KeyboardEvent) {
  if (e.key !== "Enter" || !press) return;
  const { el, done } = press;
  letGo();
  swallow(e);
  if (done || !el.isConnected) return;
  leavePlace(el);
  el.click();
}

/** From the search field to the first track found. */
function toResults() {
  const first = rowAt(0);
  if (first) select(first);
  return !!first;
}

/** Android's Back: lets go of a slider or closes an open menu; false leaves it to the page. */
export function keysBack(): boolean {
  if (!keysOn()) return false;
  if (held) { hold(null); return true; }
  const list = openList();
  if (!list) return false;
  (active() ?? list).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  return true;
}

/** The remote's Menu key: the full player from anywhere; again closes it and selects the bar at the bottom. */
function menuKey(): boolean {
  const { track, expanded, patch } = usePlayer.getState();
  if (!track || (topDialog() && !expanded)) return false;
  toBar = expanded;
  patch({ expanded: !expanded });
  return true;
}

let toBar = false;
/** The full player has closed: after the Menu key the selection goes to the bar (true), else back to where it was. */
export function selectBar(): boolean {
  const to = toBar && keysOn() ? entry("dock") : null;
  toBar = false;
  if (to) select(to);
  return !!to;
}

export function startKeys(): () => void {
  const onFocus = (e: FocusEvent) => {
    if (!keysOn() || !(e.target instanceof HTMLElement)) return;
    if (held && e.target !== held) hold(null);
    mark(e.target);
    if (!openList()) remember(e.target);
  };
  // Reached with Tab, a slider answers the arrows at once, as sliders do on a computer.
  const afterTab = (e: KeyboardEvent) => { const el = active(); if (e.key === "Tab" && el?.matches("[role=slider]")) hold(el); };
  const onPointer = (e: PointerEvent) => { if (!TV && e.isTrusted) { hold(null); setKeys(false); } };
  const onHash = () => { waitUntil = Date.now() + 800; };
  // Something is always selected: what was selected may have gone from the page.
  const tick = setInterval(() => {
    if (!keysOn() || !document.hasFocus() || openList()) return;
    if (early && !topDialog() && toResults()) early = false;
    if (current()) return;
    const loading = !topDialog() && !!document.getElementById("app-main") && /^(#?\/?|#\/library.*)$/.test(location.hash) && !document.querySelector("#app-main [data-pick-index]");
    if (loading && Date.now() < waitUntil) return;
    early = loading;
    settle();
  }, 300);
  onHash();
  if (TV) setKeys(true);
  (window as unknown as { ametoneMenu?: () => boolean }).ametoneMenu = menuKey;
  window.addEventListener("keydown", onDown, true);
  window.addEventListener("keyup", onUp, true);
  window.addEventListener("keyup", afterTab);
  window.addEventListener("focusin", onFocus);
  window.addEventListener("pointerdown", onPointer, true);
  window.addEventListener("hashchange", onHash);
  return () => {
    clearInterval(tick);
    window.removeEventListener("keydown", onDown, true);
    window.removeEventListener("keyup", onUp, true);
    window.removeEventListener("keyup", afterTab);
    window.removeEventListener("focusin", onFocus);
    window.removeEventListener("pointerdown", onPointer, true);
    window.removeEventListener("hashchange", onHash);
  };
}
