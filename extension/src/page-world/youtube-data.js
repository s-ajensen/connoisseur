{
  const readElementData = (event) => {
    const data = event.detail.split(".").reduce((holder, key) => holder?.[key], event.target);
    event.target.dispatchEvent(new CustomEvent("connoisseur-element-data", { detail: JSON.stringify(data ?? null) }));
  };

  const writeElementData = (event) => {
    event.target.data = JSON.parse(event.detail);
  };

  const replaceListItem = (event) => {
    const { path, index, item } = JSON.parse(event.detail);
    event.target.splice(path, index, 1, item);
  };

  const readPageContext = () => {
    const context = JSON.stringify(window.ytcfg?.get("INNERTUBE_CONTEXT") ?? null);
    document.dispatchEvent(new CustomEvent("connoisseur-context", { detail: context }));
  };

  document.addEventListener("connoisseur-read-data", readElementData);
  document.addEventListener("connoisseur-write-data", writeElementData);
  document.addEventListener("connoisseur-replace-item", replaceListItem);
  document.addEventListener("connoisseur-read-context", readPageContext);
}
