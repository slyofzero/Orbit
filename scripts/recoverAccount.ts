// For whoever runs this Orbit: a new recovery code for somebody who lost theirs and their password.
//
//   bun run courses:recover USERNAME
//
// It needs the key in .env.local. Be sure it is really them who asks: the code lets its holder into the account.
import { accounts } from "@/lib/courses/server/accounts";
import { firestoreDb, readServiceAccount } from "@/lib/courses/server/firestore";

const [username] = process.argv.slice(2);
const key = readServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
if (!username || !key) {
  console.log("Use: bun run courses:recover USERNAME (with FIREBASE_SERVICE_ACCOUNT in .env.local)");
  process.exit(1);
}
const code = await accounts(firestoreDb(key), key.private_key, Date.now).renew(username);
console.log(code ? `The new recovery code of ${username}: ${code}` : `Nobody is called ${username}.`);
process.exit(code ? 0 : 1);
