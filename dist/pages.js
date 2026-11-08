"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/pages.tsx
var pages_exports = {};
__export(pages_exports, {
  PagesSeoHead: () => PagesSeoHead
});
module.exports = __toCommonJS(pages_exports);
var import_head = __toESM(require("next/head"));
var import_jsx_runtime = require("react/jsx-runtime");
var titleText = (title) => {
  if (typeof title === "string") return title;
  if (title && typeof title === "object") {
    const t = title;
    return t.absolute ?? t.default;
  }
};
function robotsText(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return;
  return Object.entries(value).flatMap(([key, v]) => {
    if (key === "googleBot" || v === void 0 || v === null) return [];
    if (key === "index" || key === "follow") return [v ? key : `no${key}`];
    if (typeof v === "boolean") return v ? [key] : [];
    return [`${key}:${Array.isArray(v) ? v.join(",") : v}`];
  }).join(", ");
}
function PagesSeoHead({ metadata }) {
  const title = titleText(metadata.title);
  const canonical = metadata.alternates?.canonical;
  const canonicalText = canonical && typeof canonical === "object" && "url" in canonical ? String(canonical.url) : canonical ? String(canonical) : void 0;
  const og = metadata.openGraph;
  const robots = robotsText(metadata.robots);
  const googleBot = metadata.robots && typeof metadata.robots === "object" ? robotsText(metadata.robots.googleBot) : void 0;
  const images = og?.images ? Array.isArray(og.images) ? og.images : [og.images] : [];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_head.default, { children: [
    title && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("title", { children: title }),
    metadata.description && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { name: "description", content: metadata.description }),
    canonicalText && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("link", { rel: "canonical", href: canonicalText }),
    robots && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { name: "robots", content: robots }),
    googleBot && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { name: "googlebot", content: googleBot }),
    titleText(og?.title) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { property: "og:title", content: titleText(og?.title) }),
    og?.description && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { property: "og:description", content: og.description }),
    og?.url && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { property: "og:url", content: String(og.url) }),
    og?.siteName && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { property: "og:site_name", content: og.siteName }),
    og?.type && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { property: "og:type", content: og.type }),
    images.map((image, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("meta", { property: "og:image", content: typeof image === "object" && image && "url" in image ? String(image.url) : String(image) }, `og-image-${index}`))
  ] });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PagesSeoHead
});
