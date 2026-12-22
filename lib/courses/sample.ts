// The sample course: made-up people and made-up content, so every screen can be tried without a class. Two browsers'
// worth of data (an instructor's and a student's) joined by a pretend server (lib/courses/memoryService.ts), all in
// memory. It is built by the same functions a real course uses, so it can't drift away from them.
// The screens say "Sample" whenever it is showing (components/courses/SampleBar.tsx).

import { addDays, type IsoDate } from "@/lib/dates";
import { hashImage } from "@/lib/images";
import {
  COURSE_READS,
  COURSE_WRITES,
  postVersion,
  type Ctx,
  type ItemInput,
  type QuestionInput,
} from "@/lib/courses/logic";
import { MemoryCloud } from "@/lib/courses/memoryService";
import { mondayOf } from "@/lib/courses/rules";
import { samplePdf, sampleText } from "@/lib/courses/samplePdf";
import { memoryStore, type CourseStore, type StoredFile } from "@/lib/courses/store";
import type { CourseAnswer, CoursePostRow } from "@/types/platform/courses";

export const SAMPLE_STUDENT = { id: "sample-you", name: "Sam (you)", email: null };
export const SAMPLE_TEACHER = { id: "sample-teacher", name: "Dr. Lena Vega", email: null };

export interface Sample {
  cloud: MemoryCloud;
  student: CourseStore;
  teacher: CourseStore;
}

const W = COURSE_WRITES;
const R = COURSE_READS;
const DAY = 86_400_000;

const notesPdf = () =>
  samplePdf([
    {
      lines: [
        { text: "Shadows and projections", y: 90, size: 24, bold: true },
        { text: "Notes for week 2. Sample text written for Orbit.", y: 116, size: 11 },
        ...sampleText(
          "Hold a pencil over a table at noon. Its shadow is the point-by-point drop of the pencil onto the table. A projection is that same idea for vectors: it drops a vector onto a line or a plane and keeps only the part that lies there.",
          156,
        ),
        { text: "1. Dropping onto a line", y: 260, size: 15, bold: true },
        ...sampleText(
          "Take a line through the origin in the direction of a vector a. The projection of b onto that line is the point p = x a that sits closest to b. Closest means that the leftover part, e = b - p, makes a right angle with a.",
          286,
        ),
        { text: "x = (a . b) / (a . a)", y: 372, size: 14, x: 210 },
        ...sampleText(
          "The number x says how many copies of a fit into the shadow of b. If x is negative, the shadow falls on the other side of the origin. If x is zero, b stands at a right angle to the line and casts no shadow at all.",
          406,
        ),
        { text: "Figure 1. The vector b, its shadow p, and the leftover part e.", y: 730, size: 10, x: 150 },
        { text: "b", y: 520, x: 372, size: 13, bold: true },
        { text: "p", y: 700, x: 300, size: 13, bold: true },
        { text: "e", y: 610, x: 390, size: 13, bold: true },
      ],
      draw: "1.6 w 0.2 0.35 0.45 RG 160 162 m 460 162 l S 0.05 0.5 0.45 RG 2.4 w 180 162 m 376 310 l S 0.85 0.25 0.35 RG [5 4] 0 d 1.6 w 376 310 m 376 162 l S",
    },
    {
      lines: [
        { text: "2. The projection matrix", y: 90, size: 15, bold: true },
        ...sampleText(
          "Projecting is linear, so a matrix can do it. For the line along a, that matrix is P = a a^T / (a^T a). Multiply any b by P and out comes its shadow.",
          116,
        ),
        { text: "Two facts are worth remembering", y: 186, size: 13, bold: true },
        ...sampleText("P P = P. A shadow that already lies on the table does not move when you project it again.", 210),
        ...sampleText("P^T = P. The matrix of a projection at right angles is symmetric.", 254),
        { text: "3. Dropping onto a plane", y: 300, size: 15, bold: true },
        ...sampleText(
          "When the target is the column space of a matrix A, the leftover part must be at a right angle to every column. That gives A^T (b - A x) = 0, better known as the normal equations: A^T A x = A^T b.",
          326,
        ),
        ...sampleText(
          "This is why the same idea turns up when a straight line is fitted to scattered points. The points rarely sit on one line, so we settle for the closest one: the projection of what we measured onto what the model can say.",
          410,
        ),
      ],
    },
    {
      lines: [
        { text: "4. Check yourself", y: 90, size: 15, bold: true },
        ...sampleText("Project b = (3, 4) onto the line along a = (1, 0). What is left over?", 116),
        ...sampleText("Is there a vector whose projection onto a line is longer than the vector itself?", 160),
        ...sampleText("What happens to P when a is replaced by 5a? Explain it without calculating.", 204),
        { text: "Before the class", y: 268, size: 13, bold: true },
        ...sampleText(
          "Mark the one sentence you would keep if you could keep only one, and post a question about whatever still feels like a trick.",
          292,
        ),
      ],
    },
  ]);

const syllabusPdf = () =>
  samplePdf([
    {
      lines: [
        { text: "Data sheet: five measured points", y: 90, size: 20, bold: true },
        { text: "Sample data, made up for Orbit. Use it for question 5.", y: 116, size: 11 },
        ...[
          ["x", "y"],
          ["0", "1.1"],
          ["1", "2.9"],
          ["2", "5.2"],
          ["3", "6.8"],
          ["4", "9.1"],
        ].flatMap(([x, y], i) => [
          { text: x, x: 200, y: 170 + i * 26, bold: i === 0 },
          { text: y, x: 320, y: 170 + i * 26, bold: i === 0 },
        ]),
      ],
      draw: "0.8 w 0.5 0.55 0.6 RG 180 660 m 380 660 l S",
    },
  ]);

const BLANK: ItemInput = {
  name: "",
  kind: "page",
  topic: "",
  on_date: null,
  note: null,
  url: null,
  from_sec: null,
  to_sec: null,
  file_hash: null,
  file_name: null,
  file_size: null,
  attachments: [],
  results: "later",
};
const q = (
  type: QuestionInput["type"],
  stem: string,
  marks: number,
  body: QuestionInput["body"],
  answer: QuestionInput["answer"],
  negative_marks = 0,
): QuestionInput => ({ type, stem, marks, negative_marks, body, answer });
const typed = (t: string): CourseAnswer => ({ choice: null, typed: t });
const pick = (...choice: number[]): CourseAnswer => ({ choice, typed: null });

const fileOf = async (bytes: Uint8Array): Promise<StoredFile> => ({
  hash: await hashImage(bytes),
  mime: "application/pdf",
  bytes,
});

/** `make`: where each side's data goes (the tests also build it in a real database). */
export async function buildSample(now: number, today: IsoDate, make: () => CourseStore = memoryStore): Promise<Sample> {
  const at = (days: number, minutes = 0): Ctx => ({ now: now + days * DAY + minutes * 60_000, today });
  const monday = mondayOf(today);
  const teacher = make();
  const student = make();
  const cloud = new MemoryCloud();
  teacher.setName(SAMPLE_TEACHER.name);
  student.setName(SAMPLE_STUDENT.name);

  const course = W.make(
    teacher,
    {
      name: "Linear Algebra, Slowly",
      about:
        "One idea a week, with pictures first and formulas second. This is a sample course: everyone in it is made up.",
      teacher: SAMPLE_TEACHER.name,
    },
    at(-20),
  ).id;
  teacher.put("courses", { ...teacher.get("courses", course)!, code: "SHADW" });
  W.becomeMember(teacher, { course, id: SAMPLE_TEACHER.id, online: true }, at(-20));

  const pdf = await fileOf(notesPdf());
  const data = await fileOf(syllabusPdf());
  const add = (item: Partial<ItemInput>, questions?: QuestionInput[], files?: StoredFile[], share = true) => {
    const { id } = W.saveItem(teacher, { course, item: { ...BLANK, ...item }, questions, files }, at(-12));
    if (share) W.shareItems(teacher, { ids: [id], shared: true }, at(-12));
    return id;
  };

  add({
    name: "Welcome, and how this course works",
    topic: "Start here",
    note: "Each week has **one reading** before the class and **one short assignment** after it.\n\n- Read with a pencil: mark what matters, and write the main point in your own words.\n- Ask in the discussion. A question asked once helps everybody.\n- Late is better than never.",
  });
  const warmup = add(
    {
      name: "Warm-up: lengths and angles",
      kind: "assignment",
      topic: "Week 1: Vectors",
      on_date: addDays(monday, -3),
      note: "A gentle start. You see the answers right after you finish.",
      results: "now",
    },
    [
      q(
        "mcq",
        "Which of these is the length of $(3, 4)$?",
        1,
        { options: ["$5$", "$7$", "$12$", "$25$"] },
        { correct: 0, explanation: "$\\sqrt{3^2 + 4^2} = \\sqrt{25} = 5$." },
      ),
      q(
        "nat",
        "What is $(1, 2) \\cdot (3, -1)$?",
        1,
        {},
        { value: 1, tolerance: 0, explanation: "$1 \\cdot 3 + 2 \\cdot (-1) = 1$." },
      ),
    ],
  );
  add({
    name: "Vectors as arrows and as lists",
    kind: "link",
    topic: "Week 1: Vectors",
    on_date: addDays(monday, -6),
    url: "https://en.wikipedia.org/wiki/Vector_space",
    note: "Read only the introduction. Come with one example of a vector that is not an arrow.",
  });
  const reading = add(
    {
      name: "Shadows and projections",
      kind: "pdf",
      topic: "Week 2: Projections",
      on_date: today,
      note: "Three pages. Look for the sentence that explains why the leftover part must be at a right angle.",
      file_hash: pdf.hash,
      file_name: "shadows-and-projections.pdf",
      file_size: pdf.bytes.byteLength,
    },
    undefined,
    [pdf],
  );
  const video = add({
    name: "Directions that don't turn",
    kind: "video",
    topic: "Week 2: Projections",
    on_date: addDays(monday, 4),
    url: "https://www.youtube.com/watch?v=PFDu9oVAE-g",
    from_sec: 75,
    to_sec: 410,
    note: "Watch for what happens to the arrows that stay on their own line.",
  });
  const homework = add(
    {
      name: "Projections by hand",
      kind: "assignment",
      topic: "Week 2: Projections",
      on_date: addDays(today, 2),
      note: "Show your thinking where there is room for it. The data sheet belongs to the last question.",
      results: "later",
      attachments: [
        { kind: "pdf", name: "data-sheet.pdf", hash: data.hash, size: data.bytes.byteLength, url: null },
        {
          kind: "link",
          name: "Projection, on Wikipedia",
          hash: null,
          size: null,
          url: "https://en.wikipedia.org/wiki/Projection_(linear_algebra)",
        },
      ],
    },
    [
      q(
        "mcq",
        "The projection of $b = (3, 4)$ onto the line along $a = (1, 0)$ is",
        1,
        { options: ["$(0, 4)$", "$(3, 0)$", "$(3, 4)$", "$(5, 0)$"] },
        { correct: 1, explanation: "Only the part along $a$ stays: $(3, 0)$." },
      ),
      q(
        "msq",
        "Which of these are true for a projection matrix $P$ at right angles?",
        2,
        {
          options: [
            "$P^2 = P$",
            "$P^T = P$",
            "$P$ always has an inverse",
            "$P b = b$ for every $b$ already on the line",
          ],
        },
        {
          correct: [0, 1, 3],
          explanation:
            "Projecting twice changes nothing, and $P$ is symmetric. It has no inverse unless it is $I$: the leftover part is lost.",
        },
      ),
      q(
        "nat",
        "Find $x = \\dfrac{a \\cdot b}{a \\cdot a}$ for $a = (1, 1)$ and $b = (2, 5)$.",
        1,
        {},
        { value: 3.5, tolerance: 0.01, explanation: "$7 / 2 = 3.5$." },
      ),
      q(
        "str",
        "What are the equations $A^T A x = A^T b$ called?",
        1,
        { match: "exact", case_sensitive: false },
        {
          accepted: ["normal equations", "the normal equations"],
          explanation: "They say that the leftover part is normal (at a right angle) to every column.",
        },
      ),
      q(
        "code",
        "Write `fit(xs, ys)` that returns the slope and the intercept of the closest line through the points on the data sheet. Say in a comment how you checked it.",
        5,
        { starter: "def fit(xs, ys):\n    # your code\n    return slope, intercept\n" },
        { explanation: "Slope about 1.99 and intercept about 1.04." },
      ),
    ],
    [data],
  );
  add(
    {
      name: "Least squares, the long way",
      kind: "page",
      topic: "Week 3: Fitting lines",
      on_date: addDays(monday, 8),
      note: "Still writing this one.",
    },
    undefined,
    undefined,
    false,
  );
  add(
    {
      name: "Fit your own data",
      kind: "assignment",
      topic: "Week 3: Fitting lines",
      on_date: addDays(monday, 13),
      note: "Bring five measurements of anything.",
    },
    undefined,
    undefined,
    false,
  );

  // what others said, before you came
  let n = 0;
  const say = (
    who: { id: string; name: string },
    days: number,
    body: string,
    more: Partial<CoursePostRow> = {},
  ): string => {
    const id = `sample-post-${++n}`;
    const when = now + days * DAY;
    teacher.put("course_posts", {
      id,
      course_id: course,
      item_id: null,
      parent_id: null,
      title: "",
      body,
      author_id: who.id,
      author: who.name,
      teacher: who.id === SAMPLE_TEACHER.id,
      anchor: null,
      created_at: when,
      updated_at: when,
      deleted_at: null,
      pinned: false,
      answer_id: null,
      flags_at: 0,
      sent_at: when,
      ...more,
    });
    return id;
  };
  const mira = { id: "sample-mira", name: "Mira" };
  const tomas = { id: "sample-tomas", name: "Tomas" };
  const june = { id: "sample-june", name: "June" };
  const kiran = { id: "sample-kiran", name: "Kiran" };
  say(SAMPLE_TEACHER, -11, "Office hours are on Thursdays after class. Bring half-finished ideas, not finished ones.", {
    title: "Office hours",
    pinned: true,
  });
  const why = say(
    mira,
    -2,
    "The notes say the leftover part makes a right angle with $a$. Why is that the *closest* point? Couldn't a slanted drop land nearer?",
    {
      title: "Why does the closest point need a right angle?",
      item_id: reading,
      anchor: {
        page: 1,
        quote: "Closest means that the leftover part, e = b - p, makes a right angle with a.",
      },
    },
  );
  say(tomas, -1.9, "I drew it with $b = (3, 4)$ and it works, but I can't say why.", {
    parent_id: why,
    item_id: reading,
  });
  const because = say(
    june,
    -1.7,
    "Any slanted drop is the long side of a right triangle, and the straight drop is one of its short sides:\n\n$$ \\|b - q\\|^2 = \\|b - p\\|^2 + \\|p - q\\|^2 $$\n\nSo it can only get longer.",
    { parent_id: why, item_id: reading },
  );
  teacher.put("course_posts", { ...teacher.get("course_posts", why)!, answer_id: because, flags_at: now - 1.5 * DAY });
  say(SAMPLE_TEACHER, -1.5, "Exactly this. Remember June's picture, we use it again in week 3.", {
    parent_id: why,
    item_id: reading,
  });
  say(kiran, -0.6, "Is there a reason the arrows here keep their direction but not their length?", {
    item_id: video,
    anchor: { sec: 182 },
  });
  say(kiran, -0.4, "For the last question, are we allowed to use a library, or should it be written by hand?", {
    title: "Libraries in question 5?",
    item_id: homework,
  });
  say(tomas, -4, "What does everybody use to draw vectors on a computer? Paper is getting expensive.", {
    title: "Drawing tools",
  });

  // the class: work on the warm-up, and two early birds on the homework
  const hand = (who: { id: string; name: string }, item: string, answers: CourseAnswer[], days: number) => {
    const qs = teacher.list("course_questions", { item_id: item }).sort((a, b) => a.position - b.position);
    W.applyWork(
      teacher,
      {
        course,
        members: [who],
        submissions: [
          {
            id: `${item}~${who.id}`,
            item_id: item,
            student_id: who.id,
            student: who.name,
            answers: Object.fromEntries(qs.flatMap((x, i) => (answers[i] ? [[x.id, answers[i]]] : []))),
            started_at: now + (days - 0.1) * DAY,
            submitted_at: now + days * DAY,
            updated_at: now + days * DAY,
          },
        ],
      },
      at(days),
    );
    return `${item}~${who.id}`;
  };
  const back = [
    hand(mira, warmup, [pick(0), typed("1")], -5),
    hand(june, warmup, [pick(0), typed("1")], -5.2),
    hand(tomas, warmup, [pick(1), typed("1")], -4.8),
  ];
  hand(
    mira,
    homework,
    [
      pick(1),
      pick(0, 1),
      typed("3.5"),
      typed("Normal equations"),
      typed(
        "def fit(xs, ys):\n    n = len(xs)\n    mx, my = sum(xs) / n, sum(ys) / n\n    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)\n    # checked: the leftovers add up to zero\n    return slope, my - slope * mx",
      ),
    ],
    -0.5,
  );
  hand(
    june,
    homework,
    [
      pick(1),
      pick(0, 1, 3),
      typed("3.5"),
      typed("least squares"),
      typed(
        "def fit(xs, ys):\n    # slope from the first and the last point\n    slope = (ys[-1] - ys[0]) / (xs[-1] - xs[0])\n    return slope, ys[0]",
      ),
    ],
    -0.3,
  );
  W.applyWork(teacher, { course, submissions: [], members: [kiran, SAMPLE_STUDENT] }, at(-9));
  W.returnMarks(teacher, { submissions: back }, at(-4));
  for (const id of back) W.markSent(teacher, { marks: [[id, teacher.get("course_marks", id)!.updated_at]] }, at(-4));

  // online: the same thing a real "share" does
  const { file, files } = R.buildCourse(teacher, { course }, { now: now - DAY / 2, today });
  cloud.rooms.set(course, {
    postsAt: 0,
    card: file.course,
    file: structuredClone({ ...file, posts: [] }),
    keys: R.buildKeys(teacher, { course }),
    members: new Map([mira, tomas, june, kiran, SAMPLE_STUDENT].map((m) => [m.id, { id: m.id, name: m.name }])),
    posts: new Map(file.posts.map((p) => [p.id, { row: structuredClone(p), at: cloud.now() }])),
    work: new Map(),
    marks: new Map(),
    files: new Map(files.map((f) => [f.hash, f])),
  });
  W.shared(
    teacher,
    { course, revision: file.revision, at: now, online: true, posts: file.posts.map(postVersion) },
    at(-0.5),
  );

  // you, the student: a little way in
  W.applyCourse(student, { file, me: SAMPLE_STUDENT.id, online: true }, at(-0.4));
  const s = student;
  const readFirst = s.list("course_items", { course_id: course }).find((i) => i.kind === "page")!;
  W.tick(s, { item: readFirst.id, done: true }, at(-8));
  W.saveNote(
    s,
    {
      item: video,
      label: "key",
      anchor: { sec: 128 },
      body: "An arrow that stays on its own line only gets **stretched**.",
    },
    at(-0.3),
  );

  // a second course each, so the lists aren't lonely
  const maps = memoryStore();
  const other = W.make(
    maps,
    {
      name: "Reading Old Maps",
      about: "What a map leaves out says as much as what it shows. (Sample)",
      teacher: "Prof. Ada Finch",
    },
    at(-15),
  ).id;
  const { id: page } = W.saveItem(
    maps,
    {
      course: other,
      item: {
        ...BLANK,
        name: "Why is the sea full of monsters?",
        topic: "First steps",
        note: "Empty corners looked unfinished, so mapmakers filled them. Next time you see a sea monster, ask what nobody had measured there.",
      },
    },
    at(-15),
  );
  W.shareItems(maps, { ids: [page], shared: true }, at(-15));
  W.applyCourse(s, { file: R.buildCourse(maps, { course: other }, at(-14)).file }, at(-13));
  W.make(
    teacher,
    { name: "Curves and Surfaces", about: "Planned for next term. (Sample)", teacher: SAMPLE_TEACHER.name },
    at(-3),
  );

  return { cloud, student, teacher };
}
