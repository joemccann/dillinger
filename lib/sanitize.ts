import sanitizeHtml from "sanitize-html";

const SAFE_CSS_VALUE = /^(?!.*(?:url\s*\(|expression\s*\(|@import|javascript:))[^;{}<>]+$/i;

const SAFE_CSS_PROPERTIES: Record<string, RegExp[]> = {
  color: [SAFE_CSS_VALUE],
  "text-align": [/^(?:left|right|center|justify)$/i],
  "vertical-align": [SAFE_CSS_VALUE],
  "font-size": [SAFE_CSS_VALUE],
  "font-weight": [SAFE_CSS_VALUE],
  "font-style": [SAFE_CSS_VALUE],
  display: [/^(?:inline|block|inline-block|table|table-cell|table-row|flex|inline-flex|none)$/i],
  position: [/^(?:static|relative|absolute)$/i],
  top: [SAFE_CSS_VALUE],
  right: [SAFE_CSS_VALUE],
  bottom: [SAFE_CSS_VALUE],
  left: [SAFE_CSS_VALUE],
  width: [SAFE_CSS_VALUE],
  height: [SAFE_CSS_VALUE],
  "min-width": [SAFE_CSS_VALUE],
  "max-width": [SAFE_CSS_VALUE],
  "min-height": [SAFE_CSS_VALUE],
  "max-height": [SAFE_CSS_VALUE],
  margin: [SAFE_CSS_VALUE],
  "margin-top": [SAFE_CSS_VALUE],
  "margin-right": [SAFE_CSS_VALUE],
  "margin-bottom": [SAFE_CSS_VALUE],
  "margin-left": [SAFE_CSS_VALUE],
  padding: [SAFE_CSS_VALUE],
  "padding-top": [SAFE_CSS_VALUE],
  "padding-right": [SAFE_CSS_VALUE],
  "padding-bottom": [SAFE_CSS_VALUE],
  "padding-left": [SAFE_CSS_VALUE],
  "border-top-width": [SAFE_CSS_VALUE],
  "border-right-width": [SAFE_CSS_VALUE],
  "border-bottom-width": [SAFE_CSS_VALUE],
  "border-left-width": [SAFE_CSS_VALUE],
  opacity: [/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/],
};

const ALLOWED_TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  "img",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "del",
  "s",
  "u",
  "ins",
  "mark",
  "sub",
  "sup",
  "abbr",
  "dl",
  "dt",
  "dd",
  "section",
  "details",
  "summary",
  "figure",
  "figcaption",
  "kbd",
  "var",
  "samp",
  "cite",
  "q",
  "small",
  "colgroup",
  "col",
  "caption",
  "input",
  "label",
  // KaTeX MathML tags
  "math",
  "semantics",
  "mrow",
  "mi",
  "mo",
  "mn",
  "ms",
  "mtext",
  "mspace",
  "msqrt",
  "mroot",
  "mfrac",
  "msup",
  "msub",
  "msubsup",
  "mover",
  "munder",
  "munderover",
  "mtable",
  "mtr",
  "mtd",
  "mstyle",
  "mpadded",
  "mphantom",
  "mfenced",
  "menclose",
  "annotation",
  "mprescripts",
  "none",
  // KaTeX safe SVG tags (deliberately excludes <use>, <script>, <foreignObject>)
  "svg",
  "path",
  "line",
  "rect",
  "circle",
  "g",
  "polygon",
  "polyline",
  "ellipse",
];

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    "*": [
      "class",
      "id",
      "title",
      "dir",
      "lang",
      "aria-hidden",
      "data-line-start",
      "data-line-end",
      "style",
    ],
    a: ["href", "name", "target", "rel"],
    img: ["src", "alt", "width", "height", "loading"],
    input: ["type", "checked", "disabled"],
    label: ["for"],
    ol: ["start", "type"],
    th: ["colspan", "rowspan", "align", "valign", "scope"],
    td: ["colspan", "rowspan", "align", "valign"],
    svg: [
      "viewbox",
      "width",
      "height",
      "preserveaspectratio",
      "xmlns",
      "role",
      "focusable",
    ],
    path: ["d", "fill", "stroke", "stroke-width"],
    line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width"],
    rect: ["x", "y", "width", "height", "rx", "ry", "fill", "stroke"],
    circle: ["cx", "cy", "r", "fill", "stroke"],
    math: ["xmlns", "display"],
    annotation: ["encoding"],
    mspace: ["width", "height", "depth"],
    mpadded: ["width", "height", "depth", "lspace", "voffset"],
    mfrac: ["linethickness"],
    mo: [
      "fence",
      "stretchy",
      "symmetric",
      "maxsize",
      "minsize",
      "largeop",
      "movablelimits",
      "accent",
      "lspace",
      "rspace",
    ],
    mstyle: ["scriptlevel", "displaystyle"],
    mtable: ["columnalign", "rowalign", "columnspacing", "rowspacing"],
  },
  allowedStyles: {
    "*": SAFE_CSS_PROPERTIES,
  },
  allowedSchemes: ["https", "http", "mailto"],
  allowedSchemesByTag: {
    img: ["https", "http", "data"],
  },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  transformTags: {
    input: (_tagName, attribs) => {
      if (attribs.type !== "checkbox") {
        return { tagName: "span", attribs: {} };
      }
      const safeAttribs: Record<string, string> = {
        type: "checkbox",
        disabled: "",
      };
      if (attribs.checked !== undefined) {
        safeAttribs.checked = "";
      }
      return { tagName: "input", attribs: safeAttribs };
    },
    img: (tagName, attribs) => {
      if (
        attribs.src &&
        attribs.src.trim().toLowerCase().startsWith("data:") &&
        !attribs.src.trim().toLowerCase().startsWith("data:image/")
      ) {
        const rest = { ...attribs };
        delete rest.src;
        return { tagName, attribs: rest };
      }
      return { tagName, attribs };
    },
  },
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeRenderedHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}
