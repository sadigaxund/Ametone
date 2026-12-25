/** Which player (Import's preview, the library's, Study's sound) last claimed the OS media session. */
export type MediaOwner = "preview" | "library" | "study" | null;

let owner: MediaOwner = null;

export const getMediaOwner = () => owner;
export const setMediaOwner = (next: MediaOwner) => {
  owner = next;
};
