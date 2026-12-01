{
  const readTileData = (event) => {
    const data = JSON.stringify(event.target.data ?? null);
    event.target.dispatchEvent(new CustomEvent("connoisseur-tile-data", { detail: data }));
  };

  const writeTileData = (event) => {
    event.target.data = JSON.parse(event.detail);
  };

  document.addEventListener("connoisseur-read-tile", readTileData);
  document.addEventListener("connoisseur-write-tile", writeTileData);
}
