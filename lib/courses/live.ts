// The user's own courses: every call is a named query of the browser database (lib/db/queries/courses.ts), and the
// online part is whatever is connected. lib/courses/sampleApi.ts is the same thing for the sample course.

import { backendService } from "@/lib/courses/backendService";
import { offService } from "@/lib/courses/service";
import type { CoursesApi } from "@/lib/courses/sync";
import { dbCall, dbOnChange } from "@/lib/db/client";
import type { QueryName } from "@/lib/db/queries";

/** Whether this Orbit's backend has the key to its database: next.config.mjs says so when the site is built. */
const online = process.env.COURSES_ONLINE === "yes";
const live: CoursesApi = {
  sample: false,
  service: online ? backendService() : offService,
  call: (name, params) => (dbCall as (n: string, p: unknown) => Promise<never>)(`courses.${name}`, params),
  onChange: (name, fn) => dbOnChange(`courses.${name}` as QueryName, fn),
};
export const liveApi: (() => CoursesApi) | null = () => live;
