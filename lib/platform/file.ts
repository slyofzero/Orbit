/** A profile's database file in the browser's private storage. (On its own: the page needs it too, without the rest.) */
export const platformFile = (profile: string) => `/orbit-${profile}-platform.sqlite3`;
