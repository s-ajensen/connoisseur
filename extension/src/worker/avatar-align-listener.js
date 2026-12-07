export function createAvatarAlignListener({ loadSettings }) {
  return (message, sender, sendResponse) => {
    if (!message?.whichAvatarAlign) return false;
    loadSettings().then(({ avatarAlign = "left" }) => sendResponse(avatarAlign));
    return true;
  };
}
