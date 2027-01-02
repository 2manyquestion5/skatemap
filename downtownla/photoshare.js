// One photo, big: what goes along when you share it, what it may be used for, and faces and number plates blurred by you.
// Nothing leaves this browser here. Sharing itself is in sharing.js, and there every photo is ticked by itself.
import * as store from "./app/js/store.js";
import * as known from "./app/js/guide/spots.js";
import * as phone from "./app/js/guide/city.js";
import * as reports from "./app/js/guide/reports.js";
import { CITY, toEarth } from "./world.js";
import * as fixing from "./fixing.js";
import * as shots from "./shots.js";

const { network } = phone; let ui = null, asThing = () => null; export const eventsAre = (find) => { asThing = find; };
// How much goes along with a photo. What the camera wrote only goes along with "more", and never a serial number, an owner or the exact time.
export const LEVELS = { little: ["Little", "the photo, the month and the street"], normal: ["Normal", "the photo, the day and the thing it is about"], more: ["More, for training", "also the phone model, the lens, the zoom, the direction and the part of the day"] };
export const standard = () => store.read("photo-level", "normal"), setStandard = (id) => store.keep("photo-level", id), levelOf = (one) => LEVELS[one.level] ? one.level : standard();

// What a photo is about: { name, at, key, home, secret }. Null when that is in another city, or not on the map any more.
export function aboutOf(ref) {
  const near = (at) => known.nameNear(at); if (ref === "new") return { name: "Not said what it is about", at: null, key: null };
  if (ref.startsWith("report/")) { const one = reports.list.find((each) => each.id === ref.split("/")[1]); return one ? { name: reports.name(one), at: one.at, key: "report/" + one.id } : null; }
  if (ref.startsWith("house/")) { const at = ref.slice(6).split(",").map(Number); return inHere(at) ? { name: fixing.fixes.get(ref)?.said.name ?? "A building", at, key: ref, home: true, secret: !!fixing.fixes.get(ref)?.secret } : null; }
  if (ref.startsWith("street/")) { const at = ref.split("/")[1].split(",").slice(0, 2).map(Number); return inHere(at) ? { name: near(at), at, key: ref } : null; }
  if (ref.startsWith("at/")) { const [, city, x, z] = ref.split("/"), at = toEarth(x * 3, z * 3); return city === CITY ? { name: near(at), at, key: null } : null; }
  if (ref.startsWith("event/")) return asThing(ref);
  const one = fixing.target(ref), spot = one?.spot ?? one?.place; return spot ? { name: spot.name ?? near(spot.at), at: spot.at, key: ref, secret: !!spot.secret || !!fixing.fixes.get(ref)?.secret } : null;
}
const inHere = (at) => !!network.nearest(at, 3000);
const streetAt = (at) => { const one = at && network.nearest(at, 60, (i) => !!network.name(i)); return one ? network.name(one.street) : null; };
// Exactly what goes along with it, and nothing else.
export function toShare(one, n) {
  const level = levelOf(one), about = aboutOf(one.ref), out = { file: "photo-" + n + ".jpg", level, city: CITY, training: !!one.training, open: !!one.open, blurred: !!one.blurred, looked: !!one.looked, street: streetAt(about?.at) };
  if (level === "little") return { ...out, month: one.date.slice(0, 7) }; Object.assign(out, { day: one.date, about: about?.at ? { name: about.name, key: about.key, at: about.at } : null });
  if (level === "more" && one.camera) { const { phone: model, lens, part, wide, zoom, direction } = one.camera; out.camera = JSON.parse(JSON.stringify({ phone: model, lens, part, wide, zoom, direction })); } return out;
}
const MONTH = (date) => new Date(date + "T12:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }), DAY = (date) => new Date(date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
export function inWords(one) { const it = toShare(one, 1), c = it.camera ?? {}; return ["The photo", it.month ? MONTH(it.month + "-01") : DAY(it.day), it.about ? it.about.name : it.street ?? "no street", c.phone, c.lens, c.wide ? c.wide + " mm" : null, c.zoom ? c.zoom + "× zoom" : null, c.direction !== undefined ? "direction " + c.direction + "°" : null, c.part ? "in the " + c.part : null].filter(Boolean).join(", "); }
export const usesOf = (one) => (one.training && one.open ? "For training and for everybody" : one.training ? "For training, not for everybody" : one.open ? "For everybody, not for training" : "Only to check the map");
export const byId = (id) => shots.every().find((one) => one.id === id);

// ================================================================ blurring. Big soft squares, so coarse that nobody can work back what was there

const BLOCKS = 34; let work = null;                        // { id, page, coarse, strokes }
async function begin(one, canvas) {
  const image = await createImageBitmap(one.blob), { width, height } = image; canvas.width = width; canvas.height = height; const pen = canvas.getContext("2d"); pen.drawImage(image, 0, 0);
  // Made smaller step by step, so that every square is the average of what was there.
  let small = canvas, w = width, h1 = height; const least = Math.max(4, Math.round((width / Math.max(width, height)) * BLOCKS)); while (w / 2 > least) { const next = document.createElement("canvas"); next.width = w = Math.max(1, Math.round(w / 2)); next.height = h1 = Math.max(1, Math.round(h1 / 2)); next.getContext("2d").drawImage(small, 0, 0, w, h1); small = next; }
  const coarse = document.createElement("canvas"); coarse.width = width; coarse.height = height; const soft = coarse.getContext("2d"); soft.imageSmoothingEnabled = false; soft.drawImage(small, 0, 0, width, height); image.close(); return (work = { id: one.id, canvas, coarse, touched: false });
}
export function dab(x, y, r) { const { canvas, coarse } = work, pen = canvas.getContext("2d"); pen.save(); pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.clip(); pen.drawImage(coarse, 0, 0); pen.restore(); work.touched = true; }
// Some browsers can find faces by themselves, on your own device. Number plates nothing here can find. So you always look yourself.
async function faces(canvas) { if (!("FaceDetector" in window)) return null; try { return (await new window.FaceDetector({ maxDetectedFaces: 20 }).detect(canvas)).map(({ boundingBox: b }) => [b.x + b.width / 2, b.y + b.height / 2, Math.max(b.width, b.height) * 0.65]); } catch { return null; } }

export function setup(given) {
  ui = given; const { h, PAGES } = ui;
  const gone = () => [h("p", {}, "This photo is not here any more.")], change = async (one, about) => { try { await shots.change(one, about); } catch (error) { store.trouble.tell(error); } ui.render(); };
  const chip = (name, on, act) => h("button", { class: "chip", "aria-pressed": String(on), onclick: act }, name);
  PAGES.photo = (page) => {
    const one = byId(page.id); if (!one) return gone(); const about = aboutOf(one.ref), level = levelOf(one);
    return [h("div", {}, h("h1", {}, "Your photo"), h("p", { class: "soft" }, (about?.name ?? "Something in another city") + ", " + DAY(one.date) + ". Only you see it, until you share it yourself.")), h("img", { class: "big-shot", src: one.url, alt: "Your photo" }),
      h("section", {}, h("h2", {}, "Faces and number plates"), h("p", {}, one.blurred ? "You blurred something in it." : one.looked ? "You looked: there are none in it." : "Is somebody or a number plate in it? Blur that before you share it."), h("div", { class: "chips" }, chip(one.blurred ? "Blur more" : "Blur something", false, () => ui.open({ kind: "blur", id: one.id })), one.blurred ? null : chip("There are none in it", !!one.looked, () => change(one, { looked: !one.looked })))),
      h("section", {}, h("h2", {}, "How much goes along, if you share it"), h("div", { class: "chips" }, Object.entries(LEVELS).map(([id, [name]]) => chip(name, level === id, () => change(one, { level: id })))), h("p", { class: "soft" }, inWords(one) + ".")),
      h("section", {}, h("h2", {}, "What may we do with it, if you share it?"), h("label", { class: "tick" }, h("input", { type: "checkbox", checked: !!one.training, onchange: (e) => change(one, { training: e.target.checked }) }), "Teach a computer to see what a street or a spot is like"), h("label", { class: "tick" }, h("input", { type: "checkbox", checked: !!one.open, onchange: (e) => change(one, { open: e.target.checked }) }), "Show it to everybody, after a person looked at it"),
        h("p", { class: "soft" }, "Without a tick it is only used to check the map. You can take a photo back later: then it goes away for everybody." + (one.training ? " But a computer that already learned from it only forgets it when it is taught again from the start." : ""))),
      about?.home ? h("p", { class: "care" }, "This is a building. If somebody lives there, ask first before everybody can see it.") : null,
      h("div", { class: "row" }, page.take && (one.looked || one.blurred) ? h("button", { class: "main", onclick: () => { ui.take(one.id); ui.goBack(); } }, "Take it along") : h("button", { class: page.take ? "quiet" : "main", onclick: () => ui.goBack() }, "Done"), h("button", { class: "quiet", onclick: () => shots.remove(one).then(() => { ui.goBack(); ui.say("The photo is gone."); }).catch(store.trouble.tell) }, "Remove"))];
  };
  PAGES.blur = (page) => {
    const one = byId(page.id); if (!one) return gone(); const canvas = h("canvas", { class: "big-shot blur", "aria-label": "Your photo. Rub over what nobody should see." }), said = h("p", { class: "soft", role: "status" }), save = h("button", { class: "main", disabled: true }, "Save"), size = { small: 0.025, middle: 0.05, big: 0.1 }; page.size ??= "middle";
    const start = async () => { work = null; await begin(one, canvas); save.disabled = true; const found = await faces(canvas); if (work?.canvas !== canvas) return; for (const [x, y, r] of found ?? []) dab(x, y, r); save.disabled = !work.touched; said.textContent = found?.length ? "Your browser found " + found.length + (found.length === 1 ? " face" : " faces") + " and blurred it. Look yourself if that is all, and look for number plates." : "Nothing is found by itself here, so look well: faces, and number plates of cars."; }; start().catch(() => { said.textContent = "This photo can’t be opened."; });
    let last = null; const rub = (e) => { if (!work) return; const b = canvas.getBoundingClientRect(), k = canvas.width / b.width, x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k, r = Math.max(canvas.width, canvas.height) * size[page.size], [x0, y0] = last ?? [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / (r / 3))); for (let i = 1; i <= n; i++) dab(x0 + ((x - x0) * i) / n, y0 + ((y - y0) * i) / n, r); last = [x, y]; save.disabled = false; };
    canvas.onpointerdown = (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); last = null; rub(e); }; canvas.onpointermove = (e) => { if (last) rub(e); }; canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
    save.onclick = () => { save.disabled = true; canvas.toBlob(async (blob) => { const was = { blob: one.blob, blurred: one.blurred, looked: one.looked }; try { if (!blob) throw new Error("The photo could not be saved."); const next = await shots.change(one, { blob, blurred: true, looked: true }); ui.goBack(); ui.say("Saved. The sharp one is gone.", ["Undo", () => shots.change(byId(next.id), was).then(ui.render)]); } catch (error) { ui.say(error.message); save.disabled = false; } }, "image/jpeg", 0.85); };
    const sizes = h("div", { class: "chips" }, [["small", "Small"], ["middle", "Middle"], ["big", "Big"]].map(([id, name]) => h("button", { class: "chip", "aria-pressed": String(page.size === id), onclick: (e) => { page.size = id; for (const each of sizes.children) each.setAttribute("aria-pressed", String(each === e.target)); } }, name)));
    return [h("div", {}, h("h1", {}, "Blur"), h("p", {}, "Rub over faces and number plates.")), canvas, said, sizes, h("div", { class: "row" }, save, h("button", { class: "quiet", onclick: () => start() }, "Start over"), h("button", { class: "quiet", onclick: () => ui.goBack() }, "Cancel"))];
  };
}
