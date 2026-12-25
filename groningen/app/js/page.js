// Small helpers for building the page. Text always goes in as text, never as HTML, so a name in
// a data source or in a file somebody shared cannot run anything.

export const $ = (id) => document.getElementById(id);

// make("button", { class: "main", onclick: save }, "Save")
export function make(tag, properties = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) element[name] = value;
    else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

// The same for drawings: svg("circle", { r: 4, fill: "red" })
export function svg(tag, properties = {}, ...children) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(properties)) {
    if (value !== undefined && value !== null && value !== false) element.setAttribute(name, value);
  }
  element.append(...children.flat(Infinity).filter(Boolean));
  return element;
}

export const fill = (element, ...children) => element.replaceChildren(...children.flat(Infinity).filter(Boolean));

export function say(text, forSeconds = 0) {
  $("message").textContent = text;
  $("message").hidden = !text;
  clearTimeout(say.timer);
  if (text && forSeconds) say.timer = setTimeout(() => say(""), forSeconds * 1000);
}
