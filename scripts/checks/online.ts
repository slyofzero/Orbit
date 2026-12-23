// Online courses with a database in memory: scripts/checks/onlineClass.ts.
import { memoryDb } from "@/lib/courses/server/db";
import { onlineClass } from "@/scripts/checks/onlineClass";

console.log("courses: online, through the backend");
await onlineClass(memoryDb());
