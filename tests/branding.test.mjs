import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// A deliberately tiny DOM double: enough to execute client.js and prove that
// only the chelaile connector row is decorated and that React reverts are healed.
class FakeNode {
  constructor(type, value = "") {
    this.nodeType = type;
    this.nodeValue = value;
    this.parentNode = null;
  }
}

class FakeElement {
  constructor(tagName, { className = "", text = null, attributes = {} } = {}) {
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.className = className;
    this.attributes = { ...attributes };
    this.children = [];
    this._nodes = [];
    this.style = {};
    this.parentNode = null;
    if (text !== null) this.textContent = text;
  }

  get firstChild() {
    return this._nodes[0] ?? null;
  }

  get textContent() {
    return this._nodes.map((node) => node.nodeType === 3 ? node.nodeValue : node.textContent).join("");
  }

  set textContent(value) {
    this.children = [];
    this._nodes = [new FakeNode(3, String(value))];
    this._nodes[0].parentNode = this;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null;
  }

  appendChild(child) {
    this._nodes.push(child);
    if (child.nodeType === 1) this.children.push(child);
    child.parentNode = this;
    return child;
  }

  matches(selector) {
    return selector.split(",").some((part) => {
      const s = part.trim();
      if (s === "h3") return this.tagName === "H3";
      if (s === '[class$="_icon"]') return this.className.endsWith("_icon");
      if (s === '[class$="_main"]') return this.className.endsWith("_main");
      if (s === '[class$="_name"]') return this.className.endsWith("_name");
      if (s === '[class$="_summary"]') return this.className.endsWith("_summary");
      if (s === 'img[data-dsh-chelaile-brand-icon]') return this.tagName === "IMG" && this.getAttribute("data-dsh-chelaile-brand-icon") !== null;
      if (s === '[aria-label*="chelaile"]') return (this.getAttribute("aria-label") ?? "").includes("chelaile");
      if (s === 'li[data-custom-server="chelaile"]') return this.tagName === "LI" && this.getAttribute("data-custom-server") === "chelaile";
      const attr = /^\[([a-z-]+)="([^"]+)"\]$/.exec(s);
      if (attr) return this.getAttribute(attr[1]) === attr[2];
      return false;
    });
  }

  querySelectorAll(selector) {
    const out = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

const observers = [];
const frames = [];
let moduleDefinition;
const windowObject = {
  __ModuleLoader__: {
    load(definition) { moduleDefinition = definition; },
  },
};
const documentObject = {
  body: new FakeElement("body"),
  createElement(tag) { return new FakeElement(tag); },
  querySelectorAll(selector) { return this.body.querySelectorAll(selector); },
};
class FakeMutationObserver {
  constructor(callback) { this.callback = callback; this.connected = false; observers.push(this); }
  observe() { this.connected = true; }
  disconnect() { this.connected = false; }
}
const context = vm.createContext({
  window: windowObject,
  document: documentObject,
  Node: { TEXT_NODE: 3 },
  MutationObserver: FakeMutationObserver,
  requestAnimationFrame(callback) { frames.push(callback); return frames.length; },
  cancelAnimationFrame(id) { frames[id - 1] = null; },
  console,
});
vm.runInContext(fs.readFileSync(new URL("../client.js", import.meta.url), "utf8"), context);

assert.equal(moduleDefinition.id, "dsh-chelaile-transit");
const plugin = moduleDefinition.factory();
assert.equal(plugin.name, "chelaile-transit-branding");

const icon = new FakeElement("span", { className: "-PnIza_icon" });
const defaultArtwork = new FakeElement("svg");
icon.appendChild(defaultArtwork);
const name = new FakeElement("span", { className: "-PnIza_name", text: "chelaile" });
const summary = new FakeElement("span", { className: "-PnIza_summary", text: "node" });
const main = new FakeElement("div", { className: "-PnIza_main" });
main.appendChild(name);
main.appendChild(summary);
const row = new FakeElement("li", { attributes: { "data-custom-server": "chelaile" } });
row.appendChild(icon);
row.appendChild(main);

const heading = new FakeElement("h3", { text: "编辑 chelaile" });
const settings = new FakeElement("button", { attributes: { "aria-label": "chelaile 的设置" } });
const page = new FakeElement("div", { attributes: { "data-custom-server-page": "chelaile" } });
page.appendChild(heading);
page.appendChild(settings);

// A different MCP row must never be touched.
const otherName = new FakeElement("span", { className: "-PnIza_name", text: "github" });
const otherMain = new FakeElement("div", { className: "-PnIza_main" });
otherMain.appendChild(otherName);
const otherRow = new FakeElement("li", { attributes: { "data-custom-server": "github" } });
otherRow.appendChild(otherMain);

documentObject.body.appendChild(row);
documentObject.body.appendChild(page);
documentObject.body.appendChild(otherRow);

let cleanup;
plugin.apply({
  effect(setup) { cleanup = setup(); },
});

const brandName = "公交地铁查询";
const brandDescription = "在对话中使用公交地铁查询线路、站点、实时车辆与到站预测、首站发车预测和换乘方案。";
assert.equal(name.textContent, brandName);
assert.equal(summary.textContent, brandDescription);
assert.equal(heading.textContent, "编辑 公交地铁查询");
assert.equal(settings.getAttribute("aria-label"), "公交地铁查询 的设置");
assert.equal(otherName.textContent, "github", "unrelated MCP rows stay untouched");
assert.equal(defaultArtwork.style.display, "none", "default artwork is hidden without removing React's node");
const image = icon.querySelector("img[data-dsh-chelaile-brand-icon]");
assert.ok(image, "brand icon is appended");
assert.equal(image.width, 36);
assert.equal(image.height, 36);
assert.equal(image.alt, "");
assert.match(image.src, /^data:image\/svg\+xml;base64,/);
assert.equal(Buffer.from(image.src.split(",")[1], "base64").toString("utf8"), fs.readFileSync(new URL("../icon.svg", import.meta.url), "utf8"));

// Simulate React resetting a text node on a later render; the observer must heal it.
assert.equal(typeof cleanup, "function");
assert.ok(observers.some((observer) => observer.connected));
name.firstChild.nodeValue = "chelaile";
summary.firstChild.nodeValue = "node";
const activeObserver = observers.find((observer) => observer.connected);
activeObserver.callback([]);
assert.equal(frames.length, 1);
frames[0]();
assert.equal(name.textContent, brandName);
assert.equal(summary.textContent, brandDescription);

cleanup();
assert.ok(observers.every((observer) => !observer.connected));

console.log("connector branding regression tests passed");
