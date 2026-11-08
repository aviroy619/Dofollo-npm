// src/pages.tsx
import Head from "next/head";
import { jsx, jsxs } from "react/jsx-runtime";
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
  return /* @__PURE__ */ jsxs(Head, { children: [
    title && /* @__PURE__ */ jsx("title", { children: title }),
    metadata.description && /* @__PURE__ */ jsx("meta", { name: "description", content: metadata.description }),
    canonicalText && /* @__PURE__ */ jsx("link", { rel: "canonical", href: canonicalText }),
    robots && /* @__PURE__ */ jsx("meta", { name: "robots", content: robots }),
    googleBot && /* @__PURE__ */ jsx("meta", { name: "googlebot", content: googleBot }),
    titleText(og?.title) && /* @__PURE__ */ jsx("meta", { property: "og:title", content: titleText(og?.title) }),
    og?.description && /* @__PURE__ */ jsx("meta", { property: "og:description", content: og.description }),
    og?.url && /* @__PURE__ */ jsx("meta", { property: "og:url", content: String(og.url) }),
    og?.siteName && /* @__PURE__ */ jsx("meta", { property: "og:site_name", content: og.siteName }),
    og?.type && /* @__PURE__ */ jsx("meta", { property: "og:type", content: og.type }),
    images.map((image, index) => /* @__PURE__ */ jsx("meta", { property: "og:image", content: typeof image === "object" && image && "url" in image ? String(image.url) : String(image) }, `og-image-${index}`))
  ] });
}

export {
  PagesSeoHead
};
