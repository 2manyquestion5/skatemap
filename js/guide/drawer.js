// On a phone the panel is a drawer: low while you look at the map, half when something opens, full while you read.
// While you type, only the thing you type in is on the screen. On a wide screen none of this happens.

const $ = (id) => document.getElementById(id);
const LOW = 48, BELOW = 76;                    // pixels: the closed drawer, and the bar with the space around it
export const isPhone = () => innerWidth <= 820;
const drawer = $("drawer"), grip = $("grip"), panel = $("panel");
let at = "half";

const tall = () => { const small = drawer.classList.contains("small"), half = small ? 28 + panel.scrollHeight : innerHeight * 0.44; return { low: LOW, half, full: small ? half : innerHeight - BELOW - 62 }; };
export const isLow = () => isPhone() && at === "low";
// How much of the bottom of the map is covered.
export const covers = () => BELOW + (at === "low" ? LOW : innerHeight * 0.44);
export function settle(where) {
  at = where; drawer.dataset.at = where; drawer.style.height = "";
  panel.inert = isLow(); grip.setAttribute("aria-expanded", where !== "low");
}
export function title(words) { $("grip-name").textContent = words; grip.setAttribute("aria-label", words + ": open or close"); }
const down = () => settle(at === "full" ? "half" : "low");

// The handle follows your finger. A tap opens or closes.
let held = null, dragged = false;
grip.onpointerdown = (event) => { dragged = false; held = { y: event.clientY, from: drawer.offsetHeight, now: drawer.offsetHeight, last: event.clientY, speed: 0, time: event.timeStamp }; grip.setPointerCapture(event.pointerId); };
grip.onpointermove = (event) => {
  if (!held) return; const moved = held.y - event.clientY; if (!dragged && Math.abs(moved) < 6) return;
  dragged = true; drawer.classList.add("held"); held.now = Math.max(LOW, Math.min(tall().full, held.from + moved)); drawer.style.height = held.now + "px";
  held.speed = (held.last - event.clientY) / Math.max(1, event.timeStamp - held.time); held.last = event.clientY; held.time = event.timeStamp;
};
grip.onpointerup = grip.onpointercancel = () => {
  if (!held) return; const { now, speed } = held; held = null; drawer.classList.remove("held"); if (!dragged) return;
  const aim = now + speed * 150; settle(Object.entries(tall()).sort(([, a], [, b]) => Math.abs(a - aim) - Math.abs(b - aim))[0][0]);
};
grip.onclick = () => { if (dragged) { dragged = false; return; } settle(at === "half" ? "low" : "half"); };

// Scrolling what is inside makes it bigger; pulling down from the top makes it smaller.
let finger = null;
panel.addEventListener("touchstart", (event) => { const [one] = event.touches; finger = event.touches.length > 1 || event.target.closest("canvas, input, textarea, .deck-view") ? null : { x: one.clientX, y: one.clientY, top: panel.scrollTop <= 0 }; }, { passive: true });
panel.addEventListener("touchmove", (event) => { if (!finger || at !== "half" || drawer.classList.contains("small") || !isPhone()) return; const [one] = event.touches, up = finger.y - one.clientY; if (up > 24 && up > 1.5 * Math.abs(one.clientX - finger.x) && panel.scrollHeight > panel.clientHeight) { settle("full"); finger = null; } }, { passive: true });
panel.addEventListener("touchend", (event) => { const [one] = event.changedTouches, pulled = finger ? one.clientY - finger.y : 0; if (isPhone() && finger?.top && panel.scrollTop <= 0 && pulled > 50 && pulled > 1.5 * Math.abs(one.clientX - finger.x)) down(); finger = null; }, { passive: true });

// ---------------------------------------------------------------- typing

const WRITES = "textarea, input:not([type=range]):not([type=checkbox]):not([type=file])";
let later = 0;
export const isTyping = () => document.body.classList.contains("typing");
// Some browsers lay the keyboard over the page, others make the page smaller. This works for both.
function measure() {
  const seen = visualViewport, root = document.documentElement.style, over = isTyping() && seen && seen.scale < 1.05;
  root.setProperty("--keys", (over ? Math.max(0, innerHeight - seen.height - seen.offsetTop) : 0) + "px");
  root.setProperty("--seen", (over ? seen.height : innerHeight) + "px");
}
document.addEventListener("focusin", ({ target }) => {
  if (!isPhone() || !target.matches(WRITES)) return; clearTimeout(later);
  document.body.classList.add("typing"); document.body.classList.toggle("searching", target.id === "ask"); measure();
  if (target.id !== "ask") setTimeout(() => { if (document.activeElement === target) target.scrollIntoView({ block: "center" }); }, 350);
});
// A moment later, so that a button you tap does not move away under your finger.
document.addEventListener("focusout", () => { clearTimeout(later); later = setTimeout(() => { document.body.classList.remove("typing", "searching"); measure(); }, 250); });
visualViewport?.addEventListener("resize", measure); visualViewport?.addEventListener("scroll", measure);
addEventListener("resize", () => { panel.inert = isLow(); measure(); });
export const stopTyping = () => { if (document.activeElement?.matches(WRITES)) document.activeElement.blur(); };
// Moving the map has to wait until the keyboard is gone, or it aims at the wrong middle.
export const afterTyping = (act) => (isTyping() ? setTimeout(act, 400) : act());

settle("half"); measure();

// Looking at the map puts the drawer away. Only your own fingers count, not the app moving the map.
export function watch(map) { for (const what of ["dragstart", "zoomstart", "rotatestart", "pitchstart"]) map.on(what, (event) => { if (event.originalEvent && isPhone()) settle("low"); }); }
