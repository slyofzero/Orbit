# Courses: what comparable products do

A short study made before building the Courses app (22 Dec 2026), from public help pages, university guides and search summaries of them. No sign-ups were made and no product was used hands-on, so treat it as "how they describe themselves". The owner's mock-up decisions win over anything here.

## Reading together

| Pattern | Who | Adopt? | Why |
| --- | --- | --- | --- |
| Select text, then act on it from a small bar beside the selection | Perusall, Hypothesis, Kami | Yes | The fastest way in, and it needs no "highlight mode" to be found first |
| Panel beside the page listing every conversation; a click jumps to the passage, and a click on the passage opens its conversation | Perusall ("All conversations" / "Current conversation") | Yes | Reading and talking stay in one place; it works both ways |
| The instructor's comments look different from students' | Perusall (another colour), Piazza (an "i" mark) | Yes, as a badge with a word | Colour alone can't be seen by everyone |
| Choose who sees a note right where it is written ("Only me" or the group), with a padlock on private ones | Hypothesis | Yes, private is the default | Privacy has to be visible at the moment of writing. We don't offer "make public later": a private note stays private, and you write a new class comment instead |
| Highlights are private even in a public layer | Hypothesis | Yes | Same reason |
| Automatic scoring of comment quality | Perusall | No | It needs a server and invites writing for the score |
| Boxes and shapes on the page | Kami | Only a box ("Mark area") | It covers figures and scanned pages, where text can't be selected |
| Underline, strike-through, drawing, media stamps | Kami | No | More tools than reading needs |
| Zoom, page field, fit width, find, full screen | Every PDF reader | Yes | Expected |

## Video

| Pattern | Who | Adopt? | Why |
| --- | --- | --- | --- |
| A note keeps the moment it was written at; clicking the time jumps there | Most video-note extensions | Yes | The whole point of a video note |
| The time is caught when typing starts, not when saving | YouTube Timestamp Notes and others | Yes | By the time a note is saved, the moment has passed |
| Export notes as Markdown | Several | Yes ("Copy notes") | Notes belong to the student |
| Screenshots of the frame | ClipMargin | No | A page can't read another site's video frame |

## Setting work

| Pattern | Who | Adopt? | Why |
| --- | --- | --- | --- |
| Everything starts as a draft and is shared on purpose; the state shows on every row | Canvas (publish / unpublish), Google Classroom (drafts) | Yes | Prevents accidents; students never see half-made work |
| Items grouped under topics or weeks | Google Classroom, Canvas modules, Moodle | Yes | Matches how courses are taught |
| Publishing a group quietly publishes everything in it | Canvas modules | No | Guides warn about it. "Share all in this group" says how many first |
| A student view for the instructor | Canvas ("Student View") | Yes, read-only | Canvas makes a pretend student who then shows up in the gradebook; ours writes nothing |
| Scheduled publishing | Google Classroom | No | Without a server nothing runs at that time |
| When students see answers is a setting, in several time windows | Moodle (four review windows) | Yes, but only two choices: right after submitting, or when you return the work | The four windows are a well-known source of confusion |

## Marking

| Pattern | Who | Adopt? | Why |
| --- | --- | --- | --- |
| "Next ungraded" is the main button while marking | Gradescope | Yes | Marking is a queue |
| Mark one question across everybody | Gradescope | Yes, as a switch: by student or by question | Fairer and faster for written answers |
| Marks stay hidden until the instructor publishes them | Gradescope | Yes ("Return") | Lets them change their mind |
| Reusable rubric items on number keys | Gradescope | Partly: full, half and zero buttons, and feedback you already wrote on the same question is offered again | A full rubric builder is a lot of setup for small classes |
| Hand in, returned, missing shown per student | Google Classroom, Canvas | Yes | The first thing an instructor looks for |

## Discussion

| Pattern | Who | Adopt? | Why |
| --- | --- | --- | --- |
| List on the left, open thread on the right | Ed Discussion, Piazza | Partly: list page, then the thread page | The mock-up has separate pages, and they work on a phone |
| Filters for unanswered and mine, plus search | Ed, Piazza | Yes: All, Not answered, Mine | From the mock-up |
| The asker or the instructor accepts one reply as the answer, and it shows first | Ed | Yes | A later reader wants the answer, not the history |
| Pinned posts, only by the instructor | Ed, Piazza | Yes | Announcements |
| One shared, wiki-style student answer | Piazza | No | Merging edits from many people is fragile |
| Anonymous posts | Ed, Piazza | No | We couldn't keep the promise: the instructor's file and the database hold who wrote what |
| Endorse several replies | Ed, Piazza | No | "Marked as the answer" is enough |

## Joining

| Pattern | Who | Adopt? | Why |
| --- | --- | --- | --- |
| A short class code, or a link with the code in it | Google Classroom, Piazza | Yes, 5 letters | Can be read out loud or written on a board |
| Look before you join: name and teacher first, then one button | Google Classroom | Yes | Nobody should join the wrong course |

## Storage and hosting

- **Firestore, free Spark plan.** The [quotas page](https://firebase.google.com/docs/firestore/quotas) gives 1 GiB stored, 50,000 reads, 20,000 writes and 20,000 deletes a day, and 10 GiB out a month, for one database per project.
- **Cloudflare R2.** The [pricing page](https://developers.cloudflare.com/r2/pricing/) gives 10 GB a month free and no charge for downloads. But a browser may upload only with a [presigned URL](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), and making one needs a secret key, so a server function too. Not chosen: it adds a second account. PDFs sit behind their own small interface, so they can move there later.
- **MongoDB.** Would work behind the backend too. Not chosen: Firestore was there already.
- **A backend of Orbit's own** (the owner's decision, 23 Dec 2026): browsers talk to `app/api/courses` on Vercel, and only that reaches the database. Accounts are Orbit's own as well. The price is that nothing is pushed: an open course asks for news every 4 to 30 seconds.

## Sources

Perusall: [Yale](https://poorvucenter.yale.edu/teaching/canvas-yale/instructional-tools/perusall), [Bates](https://www.bates.edu/curricular-research-computing/lyceum-tutorials/perusall/adding-annotations/), [Boston College](https://cteresources.bc.edu/documentation/perusall/view-create-respond-to-comments). Hypothesis: [private annotations](https://web.hypothes.is/help/making-an-annotation-private/), [who can see them](https://web.hypothes.is/help/who-can-see-my-annotations). Google Classroom: [assignments](https://support.google.com/edu/classroom/answer/6020265). Canvas: [publishing](https://answers.illinois.edu/129501), [Student View](https://iu.pressbooks.pub/semesterchecklist/chapter/student-view/). Moodle: [review options](https://www.trinitydc.edu/moodle/?p=1372). Gradescope: [shortcuts](https://guides.gradescope.com/hc/en-us/articles/37290703633677-Submission-navigation-and-keyboard-shortcuts), [grading](https://www.bu.edu/tech/services/teaching/assessment/grading-support-tools/gradescope/services-teaching-assessment-grading-support-tools-gradescope-gradescope-faculty-tutorials/grading-in-gradescope). Ed: [NYU](https://technology.steinhardt.nyu.edu/hc/en-us/articles/16637243925403-Discussion-Q-A-Ed-Discussion), [Penn](https://infocanvas.upenn.edu/tools/ed-discussion-for-students/). Piazza: [filters](https://support.piazza.com/support/solutions/articles/48000616734-students-a-guide-to-your-feed), [follow-ups](https://piazzaassist.freshdesk.com/support/solutions/articles/48001158498-enabling-or-disabling-unresolved-resolved-followups). Kami: [toolbar](https://www.kamiapp.com/kami-academy/lessons/kami-toolbar-tour). Video notes: [Timestamp Notes](https://community.obsidian.md/plugins/obsidian-timestamp-notes), [ClipMargin](https://chromewebstore.google.com/detail/clipmargin-timestamp-note/iikabgdjbkoopobjpddmmlgmncpligdo).
