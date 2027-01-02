// Live webcams of others: a small camera on the map, and a page with a button to the page of its owner. There is no video in the app: that needs their
// permission, and the owner would see who looks at the map. Each one was checked on the day in "checked". One that stops working goes out of this list.
import { CITY, toMap, lines, circle } from "./world.js";

const checked = "2026-12-26", CAMS = {
  groningen: [{ id: "grote-markt", name: "Webcam Grote Markt", at: [6.56812, 53.21827], says: "The square, seen from the south side.", owner: "Bouwwebcam, with café De Drie Gezusters", link: "https://bouwwebcam.nl/grotemarkt/" }],
  "santa-barbara": [{ id: "harbor", name: "Webcam of the harbor", at: [-119.6935, 34.4037], says: "The harbor, seen from the office of the Waterfront Department.", owner: "City of Santa Barbara", link: "https://santabarbaraca.gov/things-do/waterfront", note: "Scroll down a bit on their page. The picture can take half a minute to come." }],
  "long-beach": [{ id: "harbor", name: "Webcam of the harbor", at: [-118.19651, 33.76218], says: "Boats and the waterfront, close to the aquarium.", owner: "HDOnTap", link: "https://hdontap.com/stream/247822/long-beach-harbor-live-webcam/", note: "Their page has ads." }],
};
export const ICON = "M3.5 7.500h11v9h-11zM14.500 10.500l6-3v9l-6-3", all = (CAMS[CITY] ?? []).map((one) => { const [x, z] = toMap(...one.at); return { ...one, x, z, webcam: true }; });
export function setup({ h, PAGES, takeMe }) {
  PAGES.webcam = ({ id }) => {
    const one = all.find((each) => each.id === id); if (!one) return [h("p", {}, "This webcam is not here any more.")]; lines("ring", circle(one.x, one.z, 7), "#0d0f14", 2.5);
    return [h("h1", {}, one.name), h("p", {}, one.says), h("a", { class: "main", href: one.link, target: "_blank", rel: "noopener noreferrer" }, "Look live"), h("p", { class: "soft" }, "This opens the page of the owner, " + one.owner + ". They can see that you visit, as with every website." + (one.note ? " " + one.note : "")), h("button", { class: "quiet", onclick: () => takeMe({ x: one.x, z: one.z, name: one.name }) }, "Take me here"),
      h("p", { class: "soft" }, "The place on the map is about right. Checked on " + new Date(checked).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + ".")];
  };
}
