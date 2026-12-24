/** Splits a line into the pieces a reader can tap. Both sides must agree on the indexes, so this lives in shared. */
export const storyTokens = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/** Lower-case letters and digits only, so "Teapot!" and "teapot" match. */
export const bareWord = (token: string): string =>
  token
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Index of the token carrying `word`, or -1. Plurals and suffixes count ("teapots" carries "teapot"). */
export const findWord = (text: string, word: string): number => {
  const w = bareWord(word);
  return storyTokens(text).findIndex((t) => bareWord(t).startsWith(w));
};
