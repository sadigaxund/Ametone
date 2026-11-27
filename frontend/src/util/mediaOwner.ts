/** Which player (download preview vs library) last claimed the OS media session. */
export type MediaOwner = "preview" | "library" | null;

let owner: MediaOwner = null;

export const getMediaOwner = () => owner;
export const setMediaOwner = (next: MediaOwner) => {
  owner = next;
};
