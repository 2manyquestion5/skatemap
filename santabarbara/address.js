// The one address of the makers of this map. The app never sends anything to it: you do that yourself, from your own email.
export const ADDRESS = "email@opensourceoutside.org";
let ui = null; export const setup = (given) => { ui = given; };
export async function copyIt() { try { await navigator.clipboard.writeText(ADDRESS); ui.say("Copied: " + ADDRESS); } catch { ui.say("Copying did not work. The address is " + ADDRESS + "."); } }
// Said before you share, not after.
export const part = (how = "Share opens the menu of your device. Choose your email there, and put in this address:") => { const { h } = ui; return h("section", { class: "mailto" }, h("p", {}, how), h("div", { class: "know" }, h("b", {}, ADDRESS), h("button", { class: "chip", onclick: copyIt }, "Copy the address")), h("p", { class: "soft" }, "We see your own email address and your name then. They never go on the map or in the app. Your email is deleted once it is handled, and after three months at the latest.")); };
