// One thing over everything else, for a moment.

import { $, fill } from "../page.js";

export const isOpen = () => !$("sheet").hidden;
export function openSheet(draw) {
  const sheet = $("sheet"), again = isOpen();
  sheet.hidden = false;
  draw(sheet);
  if (!again) { sheet.scrollTop = 0; sheet.focus({ preventScroll: true }); }
}
export function closeSheet() { $("sheet").hidden = true; fill($("sheet")); }
