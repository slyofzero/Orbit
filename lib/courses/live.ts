// The user's own courses. Not connected yet: until it is, the Courses app only shows the sample course.
import type { CoursesApi } from "@/lib/courses/sync";

export const liveApi: (() => CoursesApi) | null = null;
