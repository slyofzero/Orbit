// Online courses with Firestore itself: the class of scripts/checks/onlineClass.ts through lib/courses/server/firestore.ts.
//
//   bun run firebase:test          against the emulator on this computer (Java 21+, and the internet the first time)
//   bun run firebase:try           against the real project whose key is in .env.local; it cleans up after itself
import { firestoreDb, readServiceAccount } from "@/lib/courses/server/firestore";
import { results } from "@/scripts/checks/helpers";
import { onlineClass } from "@/scripts/checks/onlineClass";

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const real = process.argv.includes("--real");
if (!real && !emulator) throw new Error("Run this with: bun run firebase:test");
const key = real
  ? readServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT)
  : { project_id: "demo-orbit", client_email: "demo", private_key: "demo" };
if (!key) throw new Error("FIREBASE_SERVICE_ACCOUNT is missing in .env.local (docs/FIREBASE_SETUP.md).");

console.log(`online: a class on Firestore (${real ? `the real project ${key.project_id}` : "emulator"})`);
await onlineClass(firestoreDb(key, real ? undefined : emulator), 30_000);

// the rules: nobody gets in without the key
const root = real ? "https://firestore.googleapis.com" : `http://${emulator}`;
const r = await fetch(`${root}/v1/projects/${key.project_id}/databases/(default)/documents/users/u`);
if (r.status !== 403) results.failed++;
console.log(`  ${r.status === 403 ? "ok  " : "FAIL"} the database refuses everybody but the backend`);

console.log(results.failed ? `\n${results.failed} FAILED` : "\nALL OK");
process.exit(results.failed ? 1 : 0);
