export const DEFAULT_SHARE = 0.25;

export async function readShare(storage) {
  const { share } = await storage.get("share");
  return share ?? DEFAULT_SHARE;
}
