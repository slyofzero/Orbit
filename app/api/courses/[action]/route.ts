// The door to online courses. All of it is in lib/courses/server/; this only gives it the database and its key.

import { coursesBackend } from "@/lib/courses/server/api";
import { firestoreDb, readServiceAccount } from "@/lib/courses/server/firestore";
import { ONLINE_MESSAGES } from "@/lib/courses/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
/** Mumbai, beside the database (asia-south1). With a database somewhere else, name the Vercel region next to it. */
export const preferredRegion = "bom1";

let backend: ReturnType<typeof coursesBackend> | null = null;
function open() {
  if (backend) return backend;
  const key = readServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!key) return null;
  return (backend = coursesBackend({
    db: firestoreDb(key, process.env.FIRESTORE_EMULATOR_HOST),
    secret: key.private_key,
  }));
}

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }): Promise<Response> {
  const { action } = await params;
  try {
    const run = open();
    if (run) return await run(req, action);
  } catch (e) {
    console.error("courses:", e instanceof Error ? e.message : "the key can't be read");
  }
  return Response.json({ kind: "off", message: ONLINE_MESSAGES.off }, { status: 503 });
}
