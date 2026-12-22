# Orbit's vibe

Read this before you design or redraw anything people look at: icons, backgrounds, cosmic events, study buddies and their scenes, logos, empty states, loading states, or the words on them. It says what Orbit should feel like and how to get there. How to build it is in `docs/COMPONENTS.md`.

## In one line

**A calm, sleek desk in space, with goofy neighbours.**

The desk is where the work happens: clear, quiet, quick. The neighbours are everything around it: a T-rex in neon Paris, a ghost afraid of cake, a galaxy collision behind your calendar. Planning is often dull, so the place you do it in shouldn't be.

## The five ideas behind it

1. **Everything lives in one sky.** Space is the shared setting, and orbits, planets, stars and light are the shared shapes. If something needs a picture, first ask what it would look like out there.
2. **Everyday things, slightly wrong.** The jokes come from an ordinary thing in an odd place: a teacup scared of table edges, a colander worn as a helmet. A plain planet is decoration. A planet hopping up a bar chart is Orbit.
3. **Everyone has a story.** Each buddy has one worry or wish, and every line it says comes from that. Decide the story first, then draw.
4. **Sleek frame, goofy residents.** Layout, type, cards and logos stay clean. Silliness belongs to the buddies, the sky, the icons and small moments.
5. **Fun never gets in the way.** It sits beside or behind the work, never on top of it, and it can be switched off.

## How silly can it be?

| Place | Silliness | What that means |
| --- | --- | --- |
| Mock test, question text, errors, deleting things | None | Plain words, no jokes, no surprise movement. No side rail in a mock |
| Pages, cards, tables, forms, logos | Low | Sleek and quiet. Personality comes from type, colour and smooth motion |
| Sidebar icons, empty states, loading, quotes | Medium | One small idea each. Readable first, funny second |
| Finishing a day, importing, launching a plan | High, but brief | Confetti or a hyperspace jump, then straight back to work |
| Buddies, their scenes, cosmic events | High | Go all in: detail, story, drama |

## Who lives here

| Buddy | Home | What drives them |
| --- | --- | --- |
| Hoot the owl | Enchanted forest | Writing the Almanac of the Sky, volume 37. Loves footnotes |
| Bit the robot | Underground city | Sure the world is a simulation; files glitch reports nobody answers |
| Miso the cat | Rainy neon Tokyo | Hunting the Red Dot since kittenhood. Never admits a miss |
| Nova the astronaut | Near a black hole | Radios Mission Control daily. Nobody replies. Misses toast |
| Blob the jellyfish | Reef with a shipwreck | Believes the stars are family who floated up |
| Lord Earl Grey | London | Last cup of a set of twelve. Fears table edges |
| Rexy the T-rex | Neon Paris, 2099 | Last of the dinosaurs. Checks the sky for rocks every hour |
| Boo the ghost | Victorian mansion that bakes all day | Terrified of cake |

Each home is a real place with depth, weather, lights and things passing by, not a pattern behind a character.

## Drawing

- **Colour:** theme tokens only, and check light and dark. Teal (`accent`) is Orbit's own colour. **Gold (`hi`) is starlight**: the one warm spot that draws the eye, such as today's date. Use it sparingly. The teal–blue–violet gradient is for special things, the rose–orange one for warmth, like quotes. Buddies, scenes and logos may have their own fixed colours.
- **Shapes:** round corners, round line ends, chunky and simple. A chunky Rexy beat a finer redraw because it was cuter.
- **Cute, not babyish.** Big heads and expressive eyes are good. Chibi was turned down for Miso.
- **Faces are rare outside the buddies.** Two dots for eyes are enough.
- **Real things look real.** The Eiffel Tower has true proportions and cosmic events follow real astronomy. The joke sits on top of something done properly.
- **Never system emojis.** Draw it or say it.

## Moving

- **Idle things breathe.** Slow drift, twinkle, blink. Nothing in the background should pull the eye away from reading.
- **Touching something wakes it up.** A short, bouncy reply, under a second, played once.
- **Big moments build up.** Cosmic events have a turning point, and the buddy reacts to it. One plays every 10 to 15 minutes, so it stays a treat. (Locked off for now: `COSMIC_LOCKED` in `lib/settings.ts`.)
- **Movement tells the story.** The flame flickers because the rocket is leaving, not because it can.
- **Keep it cheap.** Animate `transform` and `opacity`. Respect reduced motion: the still picture must work alone.

### Keeping it light

Many people have 8 GB of memory, and browsers hold on to graphics memory.

- A full-screen canvas lives only while something plays on it. When it ends, set its width and height to 0 (for 3D, also `dispose()` and `forceContextLoss()`) and remove it: an idle one keeps its memory.
- No `backdrop-filter` on cards or buttons. Only dialogs blur what's behind them. Anything that floats over the page (menus, sticky bars, the phone's menu bar) is solid, so text never shows through it.
- Slow things (twinkling stars) draw 30 times a second, not as fast as the screen allows.

## Talking

- **The app** is short, plain and kind: "Undone. Everything is back to how it was."
- **Buddies** are funny in their own voice. One or two short sentences, always from their own story: "I believe in your eigenvalues." (Hoot) · "The colander has holes, I know. It's still a helmet." (Boo)
- **Never mock the user.** Wrong answers get warmth. The joke is on the buddy.
- **Never only for one exam.** Orbit is for any exam, and later any plan.

## Sidebar icons

They follow all of the above in 28 pixels (20 for the two buttons at the foot). Code: `components/navIcons.tsx`, motion: `styles/animations/nav-icons.css`.

| Page or button | Icon | On hover |
| --- | --- | --- |
| Today | A sleepy sun peeking over a planet | It rises and blinks |
| Planner | A calendar with a flight path to a star | The star spins and pops |
| Practice | A pencil that is also a rocket | It lifts off, flame flickering |
| Stats | Bars with a small ringed planet on the tallest | The planet hops up them like stairs |
| Hub | A UFO beaming up a crate, because one click brings it into your Orbit | The crate floats up |
| Courses | A planet that has just graduated | Its tassel swings |
| Courses: Readings | An open book with a moon rising out of it | The moon rises |
| Courses: Assignments | A sheet of paper that earned its star | The star pops |
| Courses: Discussion | A speech bubble with an antenna: somebody out there has a question | The antenna wiggles |
| Courses: Content | A pile of books, the top one weightless | The top one floats |
| Courses: Work | A tray that catches falling pages | A page drops in |
| Courses: Share | A dish that has found somebody to talk to | It calls out |
| Cosmic event | A startled little comet | It streaks in and blinks |
| Settings | A gear with its own moon | The gear turns and the moon goes round |

The recipe, for a new one:

1. Start from the thing that says what the page does (calendar, pencil, bars). It must be clear without the label.
2. Put it in space with **one** odd idea.
3. Draw it in a 32 × 32 box with 2-unit round lines in the text colour, and a faint fill of the same colour.
4. Add **one** gold part. It is the part that moves.
5. Give it one short hover movement that finishes the joke.

## Before you call it done

- [ ] Could this be in any other app? If so, it needs an idea.
- [ ] Can you say its story in one sentence?
- [ ] Is it clear at its real size, in light and dark?
- [ ] Does it still work with the motion off?
- [ ] Can someone study next to it for three hours?
