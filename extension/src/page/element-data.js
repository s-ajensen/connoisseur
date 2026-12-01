function readElementData(element) {
  let data = null;
  const receive = (event) => (data = JSON.parse(event.detail));
  element.addEventListener("connoisseur-element-data", receive);
  element.dispatchEvent(new element.ownerDocument.defaultView.CustomEvent("connoisseur-read-data", { bubbles: true }));
  element.removeEventListener("connoisseur-element-data", receive);
  return data;
}

function writeElementData(element, data) {
  const { CustomEvent } = element.ownerDocument.defaultView;
  element.dispatchEvent(new CustomEvent("connoisseur-write-data", { bubbles: true, detail: JSON.stringify(data) }));
}
