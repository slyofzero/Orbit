# Orbit UI components and the `/dev` workbench

Every screen in Orbit is built from a small set of shared components. This file explains **what each one is for**, **its main options**, and **the rules** that keep the app consistent. Each component is also shown live, in both themes, at **`/dev/components`**.

- Shared components: `components/ui/` (one file each; everything is exported from `components/ui/index.ts`)
- Question components: `components/question/`
- Styling: **Tailwind CSS v4 utility classes**, written in the components. All CSS lives in `styles/`: `styles/site.css` holds the theme, custom utilities and base rules, and imports the rest (see §3).

---

## 1. The `/dev` route

`/dev` is a **workbench for developers**, not part of the app the learner uses.

| Page | What it is |
|---|---|
| `/dev` | Index of the workbench pages |
| `/dev/components` | Every shared component and question type, live and interactive, with its normal, **special** (cool) and **warm** variants |

**Why it exists**
- To see and try every component in one place, in light and dark (toggle in the top bar), on a phone width and a desktop width.
- To catch regressions quickly. Every component on the page renders some maths, so a component that stops rendering markdown + LaTeX shows raw `$…$` text and stands out at once.
- To give new screens a reference: copy the usage from the demo.

**It only exists in development**
- `app/dev/layout.tsx` calls `notFound()` unless `NODE_ENV` is `development`, so in a production build (and on Vercel) **every `/dev` page returns 404**.
- It is marked `noindex`, and picture uploads on it are kept in memory only (lost on reload).

**Using it**
```
bun run dev
open http://localhost:3000/dev/components
```

**Rule:** when you add or change a shared component, add or update its demo on `/dev/components` in the same change (file: `app/dev/components/Showcase.tsx`).

🔴 **CAUTION:** never run a second dev server, or `bun run build`, against the same `.next` folder as a dev server that is already running; they corrupt each other ("`__webpack_modules__[moduleId] is not a function`"). For a second, throwaway server use its own folder: `NEXT_DIST_DIR=.next-check bun --bun next dev -p 3127`. Next.js then adds `.next-check/types/**/*.ts` to `tsconfig.json`; revert that afterwards and delete `.next-check`.

---

## 2. Rules every screen follows

1. **Only shared components.** No raw `<button>`, `<input>`, `<select>`, `<a>`, `<h1>`–`<h3>`, `<p>`, `<details>`, `<table>` or `<hr>` in pages. If something is missing, add it to `components/ui` (with a demo) first.
2. **No native `<select>`.** Its pop-up list is drawn by the browser: it can't be themed and can't show maths. Use `Dropdown`.
3. **All text is markdown + LaTeX.** Every component renders its text props through `txt()` automatically. In your own JSX, wrap text in `<Text>`, `<Rich>` or `txt()`. See §4.
4. **Colours only through theme tokens** (`bg-sheet text-ink border-line bg-accent text-gray …`). Tailwind's own palette (`gray-500`, `blue-600`…) is switched off: it doesn't follow light / dark. Both themes are required.
5. **Special sparingly.** The animated gradient ("special") is for moments worth celebrating: one or two per screen.
6. **Never start a class with `ad-`, `ads-`, `banner` or `sponsor`:** ad blockers hide those on the deployed site.

---

## 3. Styling, theme, "special" and "warm"

- **Rooftop look.** Fonts: Laila (headings, numbers), Hind (text), Kalam (`font-hand`, handwriting only), in `styles/fonts.css`. Bold is 600.
- **Five text sizes, no others:** `text-sm` 14, `text-base` 16, `text-lg` 20, `text-xl` 28, `text-2xl` 40 (28 under 900px). Only the exam screen (`components/exam`) keeps its own.
- **No focus outline or ring anywhere.** Keyboard focus uses the control's hover look (`focus-visible:` with the same classes as `hover:`).
- **Scene colours** (`bg-sky-1`, `text-on-sky`, `bg-wall`, `bg-wood`, `bg-leaf`…) are in `styles/rooftop.css`, for `components/rooftop/` only.

- **Tailwind CSS v4.** Components carry utility classes; CSS lives in the root `styles/` folder. `styles/site.css` contains only:
  - the **theme tokens** (`--pad --sheet --ink --accent …`, light and dark) and the `@theme` mapping that makes them Tailwind's only colours (`bg-sheet`, `text-ink`, `border-line`, `bg-accent-soft`, `text-on-hero/70`…), fonts (`font-display`, `font-body`, `font-mono`), radii (`rounded-sm/md/lg`) and shadows (`shadow-card`, `shadow-lg`);
  - **custom utilities**: `special-fill`, `special-text`, `special-border` (inner colour via `--sp-inner`), `special-tint`, `special-ring`, `warm`, `dot-grid`, `frosted`;
  - base element rules (body, headings, code, selection, scrollbars, reduced motion);
  - `@import`s of everything else, each file saying what uses it:
    - `styles/animations/*.css`: the `animate-*` tokens and their keyframes, one file per component (`toast.css`, `dialog.css`, `popover.css`, `button.css`, `file-input.css`, `quote-banner.css`) plus `shared.css` for those several components use (`flow`, `flow-border`, `twinkle`, `card-in`, `copy-pop`);
    - `styles/code-editor.css`: the **code-editor overlay** (`ui-ce-*`), plain CSS utilities can't express;
    - `styles/theme-ripple.css`: the **theme ripple**.
- **`dark:`** follows Orbit's theme (system setting, overridden by the user's choice), not just the system. It is rarely needed: the tokens switch by themselves.
- **Shared looks** used by several components (field box, pop-up panel, trigger, label / hint / error) are class strings in `components/utils/styles.ts`; button looks are exported from `Button.tsx`.
- Don't add component CSS to `site.css`. Use utilities; if a pattern repeats, add an `@utility`. A new animation goes in `styles/animations/<component>.css` (inside `@theme inline`), imported from `site.css`.
- **Formatting:** `bun run format` runs Prettier on every `.tsx` file (`.prettierrc.json`); `bun run format:check` must pass.

- **Theme:** light by default, dark when the system says so, unless the user picks one with `ThemeToggle` (Light / System / Dark; in the app it is in Settings → Appearance). The choice is saved as `localStorage["orbit.theme"]`, and copied to the `theme` setting so a backup carries it, and applied before the first paint (`lib/theme.ts`), so there is no flash. Reactive theme state is managed via Jotai in `@/lib/global` (`useTheme()`). Switching reveals the new theme as a circle growing from where you clicked.
- **Special:** many components take `special` (or `variant`/`tone="special"`): they use the accent colour, and larger ones show a sparkle badge. There is one strength. Toasts can also take the tone `warm`.

---

## 4. Text, markdown and maths

| | |
|---|---|
| **`Rich`** · `Rich.tsx` | Renders a string as markdown + LaTeX. `block` for full markdown (paragraphs, lists, headings, quotes, code blocks, `$$display$$`, tables); without it, one inline run (bold, italic, `$maths$`, links, pictures). Raw HTML in the text is shown as text, never run. |
| **`txt(node)`** · `txt.tsx` | What every component calls on its text: a string → `<Rich>`; JSX text with `{…}` pieces (`Score: {n}%`) is joined first; elements pass through. Safe to call from server components. |
| **`Text`** · `Text.tsx` | Running text. `variant`: `body` · `muted` · `small` · `hint` · `caption` (small uppercase group label) · `error`. `as`: `p` (default) / `span` / `div`. `block` = full markdown. |
| **`Code`** · `Text.tsx` | Inline code, shown exactly as typed (no markdown or maths inside). |
| **`Heading`** · `Heading.tsx` | `level` 1–3, optional `special`, optional `id`. |

**Syntax** (parser: `lib/markdown.ts`): `**bold**` · `*italic*` · `++underline++` · `~~strike~~` · `` `code` `` · `$x^2$` · `$$…$$` · `[text](https://…)` · `![alt](img:<hash>)` · `- list` · `1. list` · `## heading` · `> quote` · `---` · tables (`| a | b |` header, then `|---|:---:|---:|` (colons align), then rows; `\|` for a literal pipe in a cell) · `\$` for a literal dollar sign.

- Links allow only `https://`, `http://`, `mailto:` and `#anchors`; pictures only `img:<hash>` (stored pictures) and web addresses. Never base64.
- **Cost:** plain text skips parsing; parsed text and rendered maths are cached. About 2 µs per label and 50 µs per new formula.
- **Writing maths in JSX:** inside an attribute string (`label="$\frac{1}{2}$"`) backslashes and braces are literal. As JSX children use a JS string: `{"$\\frac{1}{2}$"}`. A bare `{1}` in JSX text is a JavaScript expression and its braces vanish.
- **Pictures:** `img:<hash>` is turned into a URL by the nearest `ImageProvider` (`images.tsx`). The app provides one backed by the database (`components/app/ImageStore.tsx`, in the app layout; `image.get`), and `useAddImage()` gives the editor's `onAddImage` (`image.add`); `/dev` uses an in-memory one.

---

## 5. Component catalogue

### Actions
| Component | File | Use it for | Main options |
|---|---|---|---|
| `Button` | `Button.tsx` | Any action | `variant`: `primary` (one per screen) · `secondary` · `soft` (a faint fill and a grey border, so it stands out on a card or dialog) · `subtle` (the page's grey fill, normal text, a faint border: a desktop-app settings button; Settings) · `ghost` · `danger` · `special`; `size` sm/md/lg; `shape` `pill` (default) · `box` (a rectangle with 8px corners, slim, with smaller semibold type: Settings); `icon`, `iconAfter`, `loading`, `block`; `href` makes it a link with the same look |
| `IconButton` | `Button.tsx` | An action shown as an icon only | `label` (required: read aloud and shown on hover); `size` sm/md; `variant` `outline` / `ghost` (toolbars, inside other components) |
| `Spinner` | `Button.tsx` | Something is loading | `label`, `special` (gradient ring) |
| `Loading` | `Loading.tsx` | A page, tab or panel whose data hasn't arrived yet. **Never `return null` while a query loads**: return `<Loading label="Loading your plan…" />`, so a click shows the new page at once and the data follows. Invisible for 250 ms, then fades in (`styles/animations/loading.css`), so quick loads don't flash it. Shows a tiny solar system (SVG: sun, three tilted orbits, planets riding them with `offset-path`, a moon on the outer one), theme tokens only. `app/(app)/loading.tsx` uses it too | `label`; `size` `page` (default: keeps a tall empty block and shows the loader in the middle of the screen, portalled to `<body>`) / `panel` (the same look, in place) / `inline` (a row inside a card); `className` |
| `ImportProblems` | `ImportProblems.tsx` | What every import screen (plan, question file, progress) shows when a file is refused: a numbered list of the exact problems and a "Copy how to fix this" button. The copied text (`lib/importFix.ts`) lists the errors, says how to fix them and restates the file format, so it works pasted into any AI chat | `kind` `plan` / `questions` / `backup`; `errors` (the parser's messages); `fileName` (when several files are checked together) |
| `CopyButton` | `CopyButton.tsx` | Copy text to the clipboard | `text` (string or a function, so long text is built only when clicked); `label` (omit for an icon button, then `hint` is its hover text); `tone` `match` (page colours, default) / `contrast` (inverted: dark on light, light on dark); icon turns into ✓ "Copied!" (✗ if the browser blocks it) |
| `Link` | `Link.tsx` | Navigation | `variant`: `inline` (underlined, in text) · `nav` (menu item, `active`) · `subtle`; `http(s)`/`mailto` open in a new tab |

### Form fields
All fields take `label`, `hint`, `error` and **`help`** (a "?" tip beside the label), and are wired up for screen readers.

| Component | File | Use it for | Main options |
|---|---|---|---|
| `TextField` | `Field.tsx` | One line of text or a number | all `<input>` props (`inputMode="decimal"` for numbers); `shape="box"` = the box button's look (33px, small corners, grey fill, small type), for Settings |
| `TextArea` | `Field.tsx` | A few lines of plain text | all `<textarea>` props; `shape="box"` = small corners, grey fill, small type (Settings) |
| `RichEditor` | `RichEditor.tsx` | Writing formatted notes / questions | toolbar (bold, italic, underline, strike, heading, lists, quote, divider, link, picture, maths, code); Write / Preview / Both; shortcuts Ctrl+B/I/U/K/M/E; `onAddImage(file) → "img:<hash>"` enables upload and paste; every action undoable with Ctrl+Z |
| `CodeEditor` | `CodeEditor.tsx` | Writing code | language picker (Python, C, C++, Java, JavaScript, SQL, plain text; `language`/`onLanguageChange` or `defaultLanguage`); highlighting, line numbers, indent guides; Enter keeps indent (+1 after `:` or `{ ( [`), Tab/Shift+Tab, Backspace removes a level, `}` outdents; rules in `lib/codeIndent.ts` |
| `Dropdown` | `Dropdown.tsx` | Choosing one item from a list | `options` (`label`, `description`, `icon`, `disabled`, `group` = a heading above each run of options sharing it); `searchable` adds a filter box; `shape="box"` = the box button's look (Settings); keyboard ↑/↓, Home/End, type a letter to jump. The list floats in the top layer (Popover API, fixed beside the trigger, flips above when there is more room), so a scrolling box around it never clips it or scrolls sideways |
| `DatePicker` | `DatePicker.tsx` | Choosing a day | values are `YYYY-MM-DD` (IST); `min`, `max`, `clearable`; keyboard arrows, PageUp/PageDown, Home/End |
| `DateFilter` | `DatePicker.tsx` | Filtering by a day, week, month or weekday | a text box you type into; a list under it offers what the text could mean (`suggestRanges` in `lib/dates.ts`: "23 Nov", "today", "this week", "November", "saturday" → every / this / next / last Saturday), arrows + Enter or a click take one, and text that reads as a date is taken by itself. Text that isn't a date puts the last date back on leaving the box (no error line, nothing moves). × clears; the calendar button is the fallback (a day, Today, This week, This month, Clear). Value is a `DateRange` (`from`, `to`, `unit`, `weekday` for "every Saturday") or null; `min` / `max` pick the year, bound "every Saturday" and limit the calendar. Shares the calendar with `DatePicker` |
| `FileInput` | `FileInput.tsx` | Picking files | `files` / `onChange(files)`; `multiple`; `accept`; `title`, `description`, `buttonLabel`; drop zone lights up with the special gradient while dragging; chosen files become cards (type tile or picture thumbnail, size, ✓ Ready, remove) |
| `Checkbox` | `Choice.tsx` | On/off inside a form | `label`, `description`, `disabled`; `variant="task"` = v1's agenda task (round tick turning green, struck-through text), `burst` = confetti pieces when ticked (`components/utils/burst.ts`) |
| `RadioGroup` | `Choice.tsx` | One of a few options, all visible | `legend`, `options` (`label`, `description`, `disabled`) |
| `Radio` | `Choice.tsx` | One round radio on its own, in a row you lay out yourself (the question editor's "this option is right") | `name` (radios sharing it form a group), `checked`, `onChange`, `label` (read aloud only), `disabled` |
| `Switch` | `Switch.tsx` | A setting that applies at once | `label` |
| `Segmented` | `Segmented.tsx` | 2–4 mutually exclusive options side by side; the picked one is filled leaf green, never the red of the main button | `segments` (`label`, `icon`); arrow keys do **not** switch options (they stay free for the page's own ←/→); `special`: `true` (all) or a list of values (just those) |
| `ThemeToggle` | `ThemeToggle.tsx` | Light / System / Dark | `compact` = rail pill: cosmic-event button on the left (dud for now) and theme button on the right (toggles strictly between light and dark mode on each click; switching plays ripple) |
| `SoundTile` | `SoundTile.tsx` | One sound of a library (Settings → Sounds) | a click plays it (`playing`: tinted, moving bars), another stops it; `loading` = a spinner |
| `PickTiles` | `PickTiles.tsx` | Which section of a library shows below (Settings → Sounds); picked = leaf green | `tiles` (`title`, `about`, `icon`, `live` = something in it plays: moving bars); for more or longer choices than `Segmented` |
| `RailDock` | `RailDock.tsx` | The round button group at the foot of the side rail | `onSettings` = the gear (opens the Settings dialog); `sound` = the ambient sounds on its left (`SoundButton`: `playing`, `onToggle`, `volume`, `onVolume`). With `rail`, Settings on its own is drawn as a menu item, as wide as the rail |
| `SoundButton` | `SoundButton.tsx` | Playing or stopping the ambient sounds | a click toggles; hovering or tabbing to it opens a panel with the shortcut and a volume slider (`side` = `top` / `bottom`), which stays open while you drag |

### Showing information
| Component | File | Use it for | Main options |
|---|---|---|---|
| `Card` | `Card.tsx` | A sheet holding one idea | `title` (h2, v1's card-title size), `subtitle`, `actions` (wrap under the title on narrow screens); `hero` (the one dark panel per screen); `special`, with `glow` low · medium (default) · high; `onClick` (+ `label`) makes the whole card one button (hover lift, accent border; Tab / Enter / Space; no other buttons inside) |
| `Pill` | `Pill.tsx` | Status, difficulty, counts, tags | `tone`: neutral · accent · green · red · amber · blue · ink · hi · red-solid · accent-solid · special (day kinds: study blue, light green, short day amber, mock accent-solid, exam red-solid, taper hi, buffer neutral) |
| `Kbd` | `Pill.tsx` | A keyboard key | text shown literally |
| `Tabs` | `Tabs.tsx` | Switching between views | `tabs` (`label`, `count`); arrow keys do **not** switch tabs; `special`: `true` or a list of values; `shape`: `folder` (paper tabs on a coloured header, for the top of a page or big pop-up; each tab takes `icon` and `colour`, and the open tab colours the header) · `pills` (default) · `bar` (one rounded bar, the open tab filled: v1's Practice sections; no `special`) · `underline` (plain words on a line, the open one underlined in the accent colour: v1's Manage pack sections; no `special`) · `side` (a column for a sidebar, the open one on the same grey fill as a `subtle` button (hover: a lighter one), up / down arrows; a row on narrow screens; put an icon in the label: Settings; no `special`) |
| `ScrollRow` | `ScrollRow.tsx` | A titled shelf that scrolls sideways (the Hub) | `title`, `action` (right of the title, e.g. See all), items of a fixed width as children; round arrows show on a side with more |
| `SearchField` | `SearchField.tsx` | A toolbar search box ("Find a topic") | `label` (read aloud), `value`, `onChange(text)`, `placeholder` (plain text); search icon, clear button once typed; grows up to 340px |
| `FilterMenu` | `FilterMenu.tsx` | v1's Filter button and pop-up | `groups` (`key`, `label`, `choices`: `value` unique across groups, `label`, `count`), `picked` / `onChange(values)`; search box, chosen chips + Clear all, 20 chips per group then "… N more"; renders nothing without choices; closes on Esc / outside click; `align="end"` near the right edge |
| `ProgressRow` | `ProgressRow.tsx` | v1's practice row, its own progress bar | `lead`, `title`, `end`, `good` / `bad` / `skipped` (0-100: share tinted green, then red, then grey; the rest plain), `hint`; `href` = link, else `onClick` = button |
| `StatusDot` | `ProgressRow.tsx` | A topic's rating dot | `tone` green · amber · red, `label` (read aloud, hover) |
| `Callout` | `Callout.tsx` | A highlighted message: a solid sheet with a 2px edge in its tone and a line icon (info · check · warning triangle · stop sign), never an emoji | `tone`: info · success · warn · **caution** (title always starts "CAUTION:", for anything destructive) · special; `compact`: one slim line in small type, title and text run on together (Settings → Data) |
| `ProgressBar` | `Progress.tsx` | Progress towards a total | `value`, `max`, `label`; `tone`: accent · green · red · amber · warm · gold · special; `segments` (stretches side by side, each as wide as its `max`, e.g. own questions warm + bonus gold); `showLabel={false}` |
| `Stat` | `Progress.tsx` | One big number | `value`, `label`, `hint`, `trend` up/down |
| `Table` | `Table.tsx` | Rows of data | `columns` (`header`, `cell`, `align`, `sortValue` makes it sortable, `special` highlights the column); `rowKey`; `empty`; `specialRow(row)`; `rowHref(row)` opens a row in a new tab on click or Enter (its buttons and links still work); `onRowClick(row)` runs instead for a row without `rowHref`, e.g. moves to another page in the same tab (Stats → Questions: the question's history page); `groupBy(row)` draws a heavier line where the group changes (Manage plan: one day's tasks); `rowTone(row)` tints a row `green` or `red` (Manage plan: done / missed); scrolls sideways on phones; keep to one page of rows |
| `Divider` | `Divider.tsx` | A line between sections | `label` (and `align="start"`) |
| `EmptyState` | `EmptyState.tsx` | A list or page with nothing yet | `icon` (a line icon from `components/icons.tsx`, drawn in a soft round tile; default the planet; never an emoji), `title`, text, `action`; say why it is empty and offer the next step |
| `Disclosure` | `Disclosure.tsx` | Show / hide extra content in place; the body grows and fades in when opened, shrinks and fades out when shut, in every browser (`disclosure-motion`, styles/animations/disclosure.css) | `title`, `defaultOpen`; `open` + `onOpenChange` = controlled by the page (e.g. forced open while searching); `bodyClassName` replaces the body's padding and layout (default: indented under the title) |
| `ProgressRing` | `ProgressRing.tsx` | A round meter (tasks done today) | `value`, `max`, `label`; `tone` hi · accent · green; size via `className` (default 52px); track takes the text colour, so it works on the hero |
| `VideoClip` | `VideoClip.tsx` | A YouTube video in Orbit's own player, with every part to watch marked (a routine step's video) | `videoId` (`youtubeId(url)`, `lib/video.ts`), `url` (Open on YouTube), `title` (shown on top instead of YouTube's), `parts` (`VideoPart`: `from`, `to` or null = the end, `optional`, `note`; or the old `from` / `to`), `goTo` (`{part, key}`: jump to a part from outside), `autoPlay` (default true: plays and takes the keys), `defaults`. Only the picture shows: YouTube's controls are off (IFrame API), its title, logo and suggestions are covered (a thumbnail before the first play, Orbit's own end card, and the frame cropped while not playing). Orbit's controls: a progress bar with each part marked (main yellow, optional pink, ticked ends), buffered stretch, hover time, drag to seek; play / pause, Previous / Next part, ±10 s, volume, time, a part chip, captions, settings (caption size 50% to 200%, a speed slider, Loop the part, Quality), Open on YouTube at this time, fullscreen. At a part's end it **keeps playing** and buttons come up at the bottom right, just above the progress bar: Previous, Replay, Optional and Next, each only when there is one (`afterPart`: no Next when the video plays straight on into a main part). A bar runs out over 15 s of playing, then they go. It starts at the first part, so an optional part before the main one plays first. Keys with focus: Space/K, J/L, ←/→, ↑/↓, M, F, C, + / −, < >, 0–9, P (start of this part), Shift+N / Shift+P (next / previous part). `defaults` (`rate`, `captionSize`, `captions`, `fullscreen`: Settings → Videos, `videoDefaults`) set how each video starts (`fullscreen`: full screen on the first play); volume carries to the next video in the tab. Video quality can't be set from code (YouTube ignores the API's quality call), so **Quality** builds the player again with YouTube's own controls on, at the same time, and puts them in front (a pill: "Back to Orbit's player", or Esc) so the quality is picked in YouTube's gear menu; that video keeps YouTube's controls behind Orbit's from then on, so the choice stays |
| `ExamTimer` | `ExamTimer.tsx` | A mock's countdown ("Time left 01:59:07") | `endsAt` (Unix ms; wall clock, so a refresh never pauses it), `onTimeUp` (fires once at zero), `label`; amber in the last 10 minutes, red and pulsing in the last 2 (`styles/animations/exam-timer.css`; rules `clockText` / `clockTone` in `lib/exam.ts`) |

### App frame and dashboard pieces (from v1)
| Component | File | Use it for | Main options |
|---|---|---|---|
| `NavRail` | `NavRail.tsx` | The main menu | `items` (`href`, `label`, `icon`: one from `components/dockIcons.tsx`), `brand`, `footer`; a wooden menu at the bottom of every screen size, with the corner buttons (`RailDock`) beside it |
| `QuoteBanner` | `QuoteBanner.tsx` | The warm quote bar | `quote`, `onNext`; `size="sm"` in the dashboard, Planner and Practice headers (`components/app/PageQuote.tsx`, which keeps one shared quote: `components/utils/useQuote.ts`); quotes and their order: `lib/quotes.ts` |
| `Runway` | `Runway.tsx` | The dashboard hero | `title`, `sub`, `stats`, `ticks` (scored · past · today · ms · future; `part` 0 to 1 colours a scored day from red through yellow to green), `flags` (`pct`, `long`/`short`, `next`, `flip`, `level`); also `RunwayStat` (a chip), `Flame` (streak), `CountUp`; what goes in it: `lib/runway.ts` |
| `Calendar` | `Calendar.tsx` | v1's month calendar | `today`, `selected`, `onSelect`, `days` (per date: `tone` blue · green · amber · accent · red · hi · neutral, `done` ✓, `tag` red label + ring, `label` for screen readers), `legend`, `actions`; 6×7 Monday first, month follows `selected`, today pulses (`styles/animations/calendar.css`) |
| `BarChart` | `BarChart.tsx` | Small per-day bars ("Last 7 days") | `bars` (`key`, `label`, `value`, `title` (screen-reader text), `tip` (hover bubble via `Tooltip`, markdown + maths; none = no bubble), `highlight`), `label`, `height`, `max` (default the largest, at least 4); bars grow in (`styles/animations/bar-chart.css`) |
| `StatTile` | `StatTile.tsx` | A big number on a tinted block ("Where you stand") | `value`, `label`, `tone`: accent · green · amber · neutral |
| `ActionRow` | `ActionRow.tsx` | A list row ("Coming up") | `lead` (`big`, `small`), `title`, `sub`, `end`; `href` or `onClick` makes it clickable |
| `DateTile` | `DateTile.tsx` | v1's date block (planner cards and rows) | `big`, `small`; `size` sm/md; `highlight` (yellow, the focus day); `strike` (past) |
| `DayRow` | `DayRow.tsx` | v1's collapsible planner row | `lead` (date tile), `title`, `end` (hidden on phones), `count`; `today` (accent border), `past` (faded and crossed out while shut), `tone` won / missed (green / red edge); the body (`children`) renders only while open |
| `DayStrip` | `DayStrip.tsx` | v1's thin won / missed strip in a section header | `segments` (`key`, `weight` = width, `state` won · missed · partial · none, `part` 0–1), `label` (read aloud); rules for planner days: `lib/planner.ts` |
| `OrbitScene` | `components/background/OrbitScene.tsx` (import it from there; not in the `components/ui` index) | An animated universe (the `welcome` scene of `Backdrop`; the `/dev` demo uses it directly) | canvas; `sunX`, `sunY` (0–1); theme colours, follows light / dark; one still frame with reduced motion; decorative (`aria-hidden`) |
| `Backdrop` / `useScene` | `components/background/Backdrop.tsx` | The app's ever-present background layer, behind every app page | mounted once in `app/(app)/layout.tsx`, pinned to the viewport (doesn't scroll); a page calls `useScene("welcome")` to show a scene (default `"none"`, empty); scenes fade in, and fade out then unmount when the page leaves; scenes are the `SCENES` list in the file. Pages must not paint an opaque full-page background, or they hide it |
| `LaunchWarp` | `components/background/LaunchWarp.tsx` | The launch sequence after a plan is imported | full-screen overlay: canvas hyperspace warp, rocket lift-off, `title` fading up, then dissolves and calls `onDone`; `duration` (ms, default `LAUNCH_MS` = 1500) scales every part, `Infinity` keeps it on screen (dev); skipped with reduced motion; animations in `styles/animations/launch.css` |

### Overlays and feedback
| Component | File | Use it for | Main options |
|---|---|---|---|
| `Dialog` | `Dialog.tsx` | A focused task or confirmation | `open`, `onClose`, `title`, `footer`, `special`; `locked` = no way to close it (only for something that must be finished, e.g. `components/app/UpgradeDialog.tsx`); `shake` = shakes a little as it opens (a warning, e.g. leaving a mock's full screen; `dialog-shake` in `styles/animations/dialog.css`); `size` `md` (520px, default) · `wide` (760px, a long form such as the question editor) · `xl` (960px, a sidebar and a panel such as Settings); closes on Esc, ×, or a click outside (stacked dialogs: each Esc closes only the topmost); fades in and out over a frosted backdrop |
| `ConfirmDialog` | `ConfirmDialog.tsx` | An action that deletes a lot (Start fresh, Delete pack, Empty a bank, Delete all mock tests, Clear stats) | `open`, `onClose`, `title`, `phrase` (what must be typed, lower case: shown as a red chip), `warning` (markdown, in a CAUTION box), `heading` (the box's title, default "This cannot be undone."; say something else when a restore point can bring it back), `keepLabel` (default Cancel), `confirmLabel`, `pending`, `onConfirm` (returns true to close); the red button stays off until the phrase matches (`isPhrase`, `lib/manage.ts`: any case, spaces ignored); Enter confirms |
| `YesNoDialog` | `YesNoDialog.tsx` | Asking before something small is deleted for good | `title`, a line on what is lost, `yesLabel` (default "Yes, delete"), `onYes`. Deleting a lot at once uses `ConfirmDialog` (type a phrase) |
| `Tooltip` | `Tooltip.tsx` | A short label for a button or link | `content`, `placement` top/bottom/left/right, `className` (replaces the inline wrapper layout, e.g. a chart column). The bubble (also `HelpTip`'s) opens in the browser's top layer (`popover`), so no card, stacking context or open dialog covers it; it is kept 8px inside the window and follows scroll |
| `HotkeyTip` | `HotkeyTip.tsx` | A button's name and its keyboard shortcut | `label`, `keys` (text, e.g. from `keyText` in `lib/hotkeys.ts`), `side` top/bottom/left/right; its own slim hint, not `Tooltip`: a thin strip in the page's own colours (light in light theme, dark in dark), no arrow, shown at once on hover or keyboard focus, hidden on click; top layer like Tooltip. The Settings gear |
| `HelpTip` | `Tooltip.tsx` | A "?" explaining the text beside it | hover, keyboard focus or tap; Esc or a tap elsewhere closes it |
| `HelpDialog` | `Tooltip.tsx` | Help too long for a bubble (tables, examples) | same "?" (optionally with a `label`), opens a `Dialog`; e.g. the editor's Formatting help |
| `ToastProvider` + `useToast()` | `Toast.tsx` | Short feedback ("Saved", "Copied") | `toast(text, tone, action?, stayMs?)` (`action` = `{ label, onClick, whole? }`, e.g. Undo; `whole` = a click on the text does it too); tones neutral · success · error · special · warm; bottom-right, slides in and out, others glide into the gap, at most 3; every toast stays 5 s (longer while hovered, or with `stayMs`: a routine reminder stays 20 s), counted only while Orbit is in front of you: in the background or behind another window it waits, and one with a longer `stayMs` waits for your first move; `error` toasts have **Copy** (copies the message); above everything incl. open dialogs and independent of them: a toast outlives the screen or dialog that showed it (the stack is a `popover` in the top layer, in one holder that is moved into the top open modal dialog so it stays clickable, and back to `<body>` the moment that dialog closes or is removed) |
| `SparkleBadge` | `Special.tsx` | The special style's badge | `small` = the size used inside callouts |

### Rooftop pieces (drawn things)

All are shown at `/dev/components`, by day and night. Their maths is in `lib/` and tested; their animations are in `styles/animations/`.

| Folder | What is in it |
| --- | --- |
| `components/rooftop/` | The scene: sky, moon, city, wall, cat, telescope, radio, chai, plants and pots, lanterns, string lights, cassettes, `WallThings` (the four objects that open the Practice pages) |
| `components/books/` | The shelf, the opening book, topic lines and rating dots |
| `components/today/` | Today's Day view, all up in the sky: `Rangoli` (drawn on the moon or sun, one petal per task, dots for answered items), `QuiltPiece` (a task as a patch of cloth), `BasketCloud` (left over, mistakes), `JarCloud` (countdowns), `MoonWeek`. At most 8 pieces show; above that, the next 7 unfinished tasks and an "N more to do" piece that opens the full list (`skyPick` in `lib/todayScene.ts`, `useSkyPieces`). `TaskLamps`, `DateLanterns`, `DayClockFace`, `DiyaRow` and `MoonCount` are the older set, not used by the Day view now |
| `components/calculator/` | The calculator, in the exam look and the rooftop look |
| `components/mocks/` | Mock test sheets and attempt stubs |
| `components/hub/` | Hub covers and the question pack crate |
| `components/focus/FocusFloat.tsx` | Floating Focus/Pomodoro mini-timer above the bottom-right corner controls: gold (`bg-glow`) with dark brown text (`text-book-ink`), bottom progress bar (`wood-dark` / `leaf-dark`), persists while paused with Play/Resume until closed with X (also hides on `/focus`, practice sittings and mock exams, auto-pausing in practice/exams) |
| `components/app/Moment.tsx` | The frame of every whole-screen moment; `role="dialog"` makes it a real locked pop-up, `contained` keeps it inside a box |
| `components/ui/AiSteps.tsx` | Numbered steps for a prompt taken to an AI chat |

### Helpers (not visual)
In `components/utils/` (import from `@/components/utils`): `cx()` joins class names · `txt()` renders text as markdown + LaTeX · `useDismiss()` closes a pop-up on Esc or an outside click · `ImageProvider` / `useImageResolver` look up pictures · `styles.ts` shared class strings · `highlight.ts`, `textareaEdit.ts` (code editor and text editor internals). Still in `components/ui/`: `FieldLabel` is the label + "?" row used by every field · `copyText()` · `CODE_LANGS`. Icons are in `components/icons.tsx` (import from `@/components/icons`; 24×24 line icons, always paired with a label).

---

## 6. Question components (`components/question/`)

Each takes `question` (a `questions` row), `detail` (the matching type row from `types/tables/`), optional `number` (shows "Q3"), `special`, and `onAnswer(verdict)`.

| Component | Answer area | Checking (`lib/grade.ts`) |
|---|---|---|
| `McqQuestion` | lettered options, pick one | right if the picked index = `correct` |
| `MsqQuestion` | lettered options, pick several | all-or-nothing: the picked set must equal `correct` |
| `NatQuestion` | number field | right if within `± tolerance` of `value` |
| `StrQuestion` | text field | `exact` / `list` (in order) / `set` (any order); case rule from the question; any accepted answer counts |
| `CodeQuestion` | `CodeEditor` with the starter code (`rows`, `onCodeChange`; `split` = statement beside the editor on wide screens) | no automatic check: the learner marks it right or wrong |

Also here: **`SkippedQuestion`** (a question left unanswered in a submitted day's practice: try it, nothing stored, **Show answer** opens the answer and explanation), **`AnyQuestion`** (shows a question with the component of its `type`, for lists of mixed questions), **`ExamQuestion`** (one question of a mock, any type: exam mode = controlled `response` + `onChange`, no Check, no verdict; `review` = locked, with the correct answer, explanation and marks earned; shapes and grading in `lib/exam.ts`) and **`QuestionPalette`** (the grid of numbered buttons beside a sitting: `states` one per question: practice `new` · `seen` · `right` · `wrong` (`lib/session.ts`) or a mock's `not_visited` · `not_answered` · `answered` · `marked` · `answered_marked` (`lib/exam.ts`); `current` (-1 = none), `onJump`, `start` (the first number, for a section), `counts` (numbers in the legend); the legend lists only the states present). The topic practice screen (`components/practice/PracticeSession.tsx`, `/practice/session?topic=`) is built from these; its clock is `components/utils/useSittingClock.ts` (`lib/activeClock.ts`).

**Answer options (`OptionList`)**: one right answer = one joined list, the picked row filled with the accent; several right answers = separate cards with a tick box each (two columns from 700px). After checking, rows say "Your answer", "Right answer" or "You missed this one", so colour is never the only sign.

They all share **`QuestionFrame`**: type, difficulty and marks (+marks, −negative marks or "No negative marking"), the stem, the answer area, **Check answer** → the explanation, directly under the answer area → the verdict bar with marks gained or lost and **Try again** at its right end (left out when `onReset` is not given: a locked review; the type components pass it only when given `onRetry`, which the practice screens leave out). `split` puts the stem beside the answer area; `exam` drops checking (a mock in progress). Outside a mock it also shows the bookmark ribbon at the top right and, while bookmarked, the note bar above the stem (`components/question/Bookmark.tsx`, docs/STATS.md §7). `OptionList` is the A/B/C/D list shared by MCQ and MSQ.

---

## 7. Adding a new component

1. Make sure no existing component already does the job (see §5).
2. Add `components/ui/<Name>.tsx`; export it from `components/ui/index.ts`.
3. Render every piece of text through `txt()` (or `Text` / `Heading`); support `special` if it is a component people would celebrate with.
4. Style it with Tailwind utilities and theme tokens only (shared looks: `components/utils/styles.ts`); check light and dark.
5. Pure logic (parsing, maths, rules) goes in `lib/` with a test in `scripts/checks/`.
6. Add a demo to `/dev/components` that includes some LaTeX, and a row to this file.

## 8. Ambient sounds, songs & local playlists

Calm background audio on every page, toggled by the corner **SoundButton** (hover/focus for the volume slider), **Ctrl+.** or Settings → Sounds. Never starts by itself.

- **Library**: `lib/sounds.ts` (`SOUNDS`: name, group, credit), 39 audio files in `public/sounds/<id>.mp3`. A new sound = a line in `RECORDED` or `MADE` of `scripts/sounds/build.py`, its file, and an entry in `SOUNDS`. Only recordings free to use (public domain, CC0, NASA and National Park Service), with `source`. Every file is levelled by how loud a laptop plays it (`heard` in `build.py`), so a deep sound needs notes above about 200 Hz or small speakers play silence.
- **Lofi songs**: whole songs by HoliznaCC0 (Free Music Archive, CC0, marked there as not AI generated), `SONGS` in `scripts/sounds/build.py`. `song` in `lib/sounds.ts` is the length in seconds: the next one starts when it ends, and nothing is blended at the ends as in the other loops.
- **One after another**: always on, with no switch. The queue comes first, then the next song (any song with shuffle, the same one with loop). Orbit's songs go on without end; uploaded ones stop at the end of the list unless loop is on. Sounds that aren't songs keep going until something else is asked for, or for 3 minutes when something is queued. `stepSound` / `nextSound` / `withSound` in `lib/sounds.ts` pick. The old setting `sound_autoplay` is kept only so that old backups import.
- **Players**: `lib/ambient.ts` (Orbit's sounds: Web Audio; loops by fading the end into the start; one tab at a time; suspends itself when silent) and `lib/localLibrary.ts` (uploaded music, one `<audio>`). Starting one stops the other. A seek bar follows `useAmbientProgress` / `useLocalProgress`, which change four times a second: keep it in a small component of its own, and let everything else use `useAmbient` / `useLocalLibrary`. What was heard last, and where, is in `lib/lastAudio.ts`.
- **Quiet**: `useHush(on)` (`lib/hush.ts`) silences **both** players while something else needs the ears, and they carry on by themselves afterwards. Videos (`VideoClip`) and mock tests (`AppFrame`) use it.
- **Deleting** a song, a playlist or the whole library always asks first (`YesNoDialog`): there is no undo, and backups don't hold the audio.
- **Offline local playlists**: `lib/localMusicDb.ts` (IndexedDB `orbit-local-music`: `tracks` + `playlists`), `lib/localLibrary.ts` (unified playback state, queue, shuffle, loop off/all/one, volume, JSON export/import of playlist metadata), and `components/settings/LocalMusicPanel.tsx`. Audio blobs stay strictly on the user's device and are never uploaded.
- **Settings & UI**: `sounds` (played last), `sound_volume`, `sound_mix` (up to 3 together). `SoundSettings` shows an always-visible compact player bar above three tabs: **Songs** (3-column `Cassette` grid), **Audio** (category pills + 2-column grid), and **Playlists** (local offline library). Tests: `scripts/checks/sounds.ts`, `quiet.ts`, `musicBackup.ts`, and the players whole in `scripts/checks/players/` (a made-up browser with its own clock: `browser.ts`).
