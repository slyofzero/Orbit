// Whether this copy of Orbit has an online part, and where. The values come from the environment at build time
// (.env.example, docs/FIREBASE_SETUP.md). They aren't secrets: they only say which project to talk to, and
// firestore.rules decides what anybody may do there.

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  /** the host of the Firebase emulators, for trying things out */
  emulator?: string;
}

/** Null when anything is missing: courses then travel as files. Next.js fills these in only when written out in full. */
export function firebaseConfig(): FirebaseConfig | null {
  const c = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "",
  };
  if (Object.values(c).some((v) => !v)) return null;
  return { ...c, emulator: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR?.trim() || undefined };
}
