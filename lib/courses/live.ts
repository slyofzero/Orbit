// The user's own courses: every call is a named query of the browser database (lib/db/queries/courses.ts), and the
// online part is whatever is connected. lib/courses/sampleApi.ts is the same thing for the sample course.

import { firebaseService } from "@/lib/courses/firebase";
import { firebaseConfig } from "@/lib/courses/firebaseConfig";
import { offService } from "@/lib/courses/service";
import type { CoursesApi } from "@/lib/courses/sync";
import { dbCall, dbOnChange } from "@/lib/db/client";
import type { QueryName } from "@/lib/db/queries";

const config = firebaseConfig();
const live: CoursesApi = {
  sample: false,
  service: config ? firebaseService(config) : offService,
  call: (name, params) => (dbCall as (n: string, p: unknown) => Promise<never>)(`courses.${name}`, params),
  onChange: (name, fn) => dbOnChange(`courses.${name}` as QueryName, fn),
};
export const liveApi: (() => CoursesApi) | null = () => live;
