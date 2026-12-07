function readElementData(element, path = "data") {
  return askPageWorld(element, "connoisseur-read-data", "connoisseur-element-data", path);
}

function writeElementData(element, data) {
  const { CustomEvent } = element.ownerDocument.defaultView;
  element.dispatchEvent(new CustomEvent("connoisseur-write-data", { bubbles: true, detail: JSON.stringify(data) }));
}

function replaceListItem(element, path, index, item) {
  const { CustomEvent } = element.ownerDocument.defaultView;
  const detail = JSON.stringify({ path, index, item });
  element.dispatchEvent(new CustomEvent("connoisseur-replace-item", { bubbles: true, detail }));
}

function readPageContext(document) {
  return askPageWorld(document, "connoisseur-read-context", "connoisseur-context");
}

function askPageWorld(target, question, answer, detail) {
  const { CustomEvent } = (target.ownerDocument ?? target).defaultView;
  let answered = null;
  const receive = (event) => (answered = JSON.parse(event.detail));
  target.addEventListener(answer, receive);
  target.dispatchEvent(new CustomEvent(question, { bubbles: true, detail }));
  target.removeEventListener(answer, receive);
  return answered;
}
