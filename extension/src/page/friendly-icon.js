const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const FRIENDLY_ICON_MARK = "connoisseur-icon";
const FRIENDLY_LINES =
  "M65.5 86L176.6 194.7M179 58.5L176.6 194.7M27.5 194L176.6 194.7M405.5 194.5L176.6 194.7M170 425L176.6 194.7M350.5 370L176.6 194.7";
const FRIENDLY_NODES = [
  [176.6, 194.7, 66],
  [179, 58.5, 36],
  [65.5, 86, 36],
  [27.5, 194, 36],
  [405.5, 194.5, 36],
  [350.5, 370, 36],
  [170, 425, 36],
];

function createFriendlyIcon(document) {
  const icon = createSvgElement(document, "svg", {
    [FRIENDLY_ICON_MARK]: "",
    viewBox: "-12 19 457 446",
    width: 24,
    height: 24,
    fill: "currentColor",
    stroke: "currentColor",
    "stroke-width": 26,
    "stroke-linecap": "round",
  });
  icon.append(createSvgElement(document, "path", { d: FRIENDLY_LINES, fill: "none" }));
  for (const [cx, cy, r] of FRIENDLY_NODES) icon.append(createSvgElement(document, "circle", { cx, cy, r, stroke: "none" }));
  return icon;
}

function hasFriendlyIcon(element) {
  return element.querySelector(`svg[${FRIENDLY_ICON_MARK}]`) !== null;
}

function createSvgElement(document, tag, attributes) {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}
