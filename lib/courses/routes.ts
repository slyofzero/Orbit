// The Courses app's addresses. Every page is static and the course lives in the browser, so what a page is about is in
// its query (?course=…&item=…), never in the path.

const q = (path: string, params: Record<string, string | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const t = s.toString();
  return t ? `${path}?${t}` : path;
};
const C = "/courses/c";
const T = "/courses/teach/c";

export const to = {
  home: "/courses",
  start: "/courses/start",
  make: "/courses/teach/new",
  join: (code: string) => q("/courses/join", { code }),
  week: (course: string) => q(C, { course }),
  readings: (course: string) => q(`${C}/readings`, { course }),
  reading: (course: string, item: string, at?: string) => q(`${C}/reading`, { course, item, at }),
  assignments: (course: string) => q(`${C}/assignments`, { course }),
  assignment: (course: string, item: string) => q(`${C}/assignment`, { course, item }),
  /** a reading or an assignment, whichever it is */
  item: (course: string, item: { id: string; kind: string }, at?: string) =>
    q(item.kind === "assignment" ? `${C}/assignment` : `${C}/reading`, { course, item: item.id, at }),
  content: (course: string) => q(T, { course }),
  edit: (course: string, p: { item?: string; kind?: string }) => q(`${T}/item`, { course, ...p }),
  work: (course: string) => q(`${T}/work`, { course }),
  marking: (course: string, item: string, student?: string) => q(`${T}/marking`, { course, item, student }),
  share: (course: string) => q(`${T}/share`, { course }),
  discussion: (course: string, teach: boolean) => q(`${teach ? T : C}/discussion`, { course }),
  post: (course: string, teach: boolean, post: string) => q(`${teach ? T : C}/discussion/post`, { course, post }),
  newPost: (course: string, teach: boolean, item?: string) => q(`${teach ? T : C}/discussion/new`, { course, item }),
};

/** Every page of the app, for prefetching (components/app/AppFrame.tsx). */
export const COURSE_PAGES = [
  "/courses",
  "/courses/start",
  "/courses/join",
  "/courses/teach/new",
  C,
  `${C}/readings`,
  `${C}/reading`,
  `${C}/assignments`,
  `${C}/assignment`,
  `${C}/discussion`,
  `${C}/discussion/post`,
  `${C}/discussion/new`,
  T,
  `${T}/item`,
  `${T}/work`,
  `${T}/marking`,
  `${T}/share`,
  `${T}/discussion`,
  `${T}/discussion/post`,
  `${T}/discussion/new`,
];
export const inCourses = (path: string) => path === "/courses" || path.startsWith("/courses/");
/** Which side of a course a page belongs to; null = a page outside any course (no sidebar). */
export const courseSide = (path: string): "take" | "teach" | null =>
  path === C || path.startsWith(`${C}/`) ? "take" : path === T || path.startsWith(`${T}/`) ? "teach" : null;
