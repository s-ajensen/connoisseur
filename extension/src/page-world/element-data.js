{
  const readElementData = (event) => {
    const data = JSON.stringify(event.target.data ?? null);
    event.target.dispatchEvent(new CustomEvent("connoisseur-element-data", { detail: data }));
  };

  const writeElementData = (event) => {
    event.target.data = JSON.parse(event.detail);
  };

  document.addEventListener("connoisseur-read-data", readElementData);
  document.addEventListener("connoisseur-write-data", writeElementData);
}
