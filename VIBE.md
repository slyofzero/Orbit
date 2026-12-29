# Orbit's vibe

Read this before you design or redraw anything people look at: icons, backgrounds, cosmic events, study buddies and their scenes, logos, empty states, loading states, or the words on them. It says what Orbit should feel like and how to get there. How to build it is in `docs/COMPONENTS.md`.

## In one line

**A cosy rooftop at night, looking up at space, with goofy neighbours.**

The rooftop is where the work happens: a town behind, a low wall, plants, chai, a cat and a telescope. Above it is the sky, where the cosmic events are. The neighbours are everything around it: a T-rex in neon Paris, a ghost afraid of cake. Planning is often dull, so the place you do it in shouldn't be.

## The rooftop

- **One continuous scene.** The whole app is one rooftop and the pages are places on it: Practice to the right by the painted wall, Progress to the left with the cat and telescope, Plan up in the sky. Moving between pages moves the view. The moon (the sun by day) glides and brightens gradually. Nothing jumps, blinks or switches on at once.
- **The art style is an NCERT textbook (classes 6 to 8):** flat shapes, warm colours, simple friendly drawings of real places and things.
- **India beyond the postcard.** Kolam, a tiger in tall grass, a painted story box (kaavad), Dasara elephants, kites, an autorickshaw horn. Not only temples, cows and chai. One idea per page, and no more ropes: there are enough.
- **Things, not boxes.** A page is a shelf of books, a row of lamps, a wall calendar, a kite line. Text sits straight on the sky or on paper; avoid framed boxes and glass.
- **Things tell the truth.** A lamp is lit because a task is done, a kite flies as high as the score. Never decorate with made-up numbers.

## The five ideas behind it

1. **Everything lives in one sky.** Space is the shared setting, and orbits, planets, stars and light are the shared shapes. If something needs a picture, first ask what it would look like out there.
2. **Everyday things, slightly wrong.** The jokes come from an ordinary thing in an odd place: a teacup scared of table edges, a colander worn as a helmet. A plain planet is decoration. A planet hopping up a bar chart is Orbit.
3. **Everyone has a story.** Each buddy has one worry or wish, and every line it says comes from that. Decide the story first, then draw.
4. **Sleek frame, goofy residents.** Layout, type, cards and logos stay clean. Silliness belongs to the buddies, the sky, the icons and small moments.
5. **Fun never gets in the way.** It sits beside or behind the work, never on top of it, and it can be switched off.

## How silly can it be?

| Place | Silliness | What that means |
| --- | --- | --- |
| Mock test, question text, errors, deleting things | None | Plain words, no jokes, no surprise movement. No menu and no rooftop in a mock |
| Pages, cards, tables, forms, logos | Low | Sleek and quiet. Personality comes from type, colour and smooth motion |
| Empty states, loading, quotes | Medium | One small idea each. Readable first, funny second |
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

- **Colour:** theme tokens only, and check light and dark. Brick red by day and lamp gold by night (`accent`) is the one main button. **Marigold (`hi`) is lamplight**: the one warm spot that draws the eye, such as today's date. Picked choices are leaf green. Use them sparingly. The teal–blue–violet gradient is for special things, the rose–orange one for warmth, like quotes. Buddies, scenes and logos may have their own fixed colours.
- **Shapes:** round corners, round line ends, chunky and simple. A chunky Rexy beat a finer redraw because it was cuter.
- **Cute, not babyish.** Big heads and expressive eyes are good. Chibi was turned down for Miso.
- **Faces are rare outside the buddies.** Two dots for eyes are enough.
- **Real things look real.** The Eiffel Tower has true proportions and cosmic events follow real astronomy. The joke sits on top of something done properly.
- **Never system emojis.** Draw it or say it.

## Moving

- **Idle things breathe.** Slow drift, twinkle, blink. Nothing in the background should pull the eye away from reading.
- **Touching something wakes it up.** A short, bouncy reply, under a second, played once.
- **Big moments build up.** Cosmic events have a turning point, and the buddy reacts to it. One plays every 10 to 15 minutes, so it stays a treat.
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

## Menu icons

The bottom menu and the two corner buttons are plain line drawings of things on or around the rooftop (`components/dockIcons.tsx`): 24 × 24, round lines in the text colour, no face and no joke, because they must be clear at a glance.

| Page or button | Icon |
| --- | --- |
| Today | An open notebook |
| Routine | Steps with ticks |
| Plan | A wall calendar |
| Practice | Books on a shelf |
| Progress | A growing plant |
| Hub | A market stall |
| Focus | A glass of chai |
| Sounds | A music note |
| Settings | A gear |

A new one starts from the thing that says what the page does, and must be clear without its label.

## Before you call it done

- [ ] Could this be in any other app? If so, it needs an idea.
- [ ] Can you say its story in one sentence?
- [ ] Is it clear at its real size, in light and dark?
- [ ] Does it still work with the motion off?
- [ ] Can someone study next to it for three hours?
