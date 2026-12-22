// check.ts section: video (YouTube links played inside Orbit, the clip bar). Run: bun run check
import {
  captionLabel,
  CAPTION_SIZES,
  stepCaption,
  clipBar,
  crossedEnd,
  rateIsOff,
  inPart,
  playerTime,
  RATES,
  rateLabel,
  stepRate,
  videoDefaults,
  youtubeId,
  afterPart,
  crossedPart,
  firstFrom,
  nextPart,
  partAt,
  partLabel,
  partNumber,
  prevPart,
  type VideoPart,
} from "@/lib/video";
import { checkSetting } from "@/lib/settings";
import { ok } from "@/scripts/checks/helpers";

console.log("video");
{
  const id = "dQw4w9WgXcQ";
  ok(
    youtubeId(`https://www.youtube.com/watch?v=${id}&t=130s`) === id &&
      youtubeId(`https://m.youtube.com/watch?v=${id}`) === id &&
      youtubeId(`https://youtu.be/${id}?t=60`) === id &&
      youtubeId(`https://www.youtube.com/embed/${id}?start=5`) === id &&
      youtubeId(`https://www.youtube.com/shorts/${id}`) === id &&
      youtubeId(`https://www.youtube.com/live/${id}`) === id &&
      youtubeId(`https://www.youtube-nocookie.com/embed/${id}`) === id,
    "every kind of YouTube video address gives its id",
  );
  ok(
    youtubeId("https://www.youtube.com/results?search_query=pca") === null &&
      youtubeId("https://www.youtube.com/@3blue1brown") === null &&
      youtubeId("https://www.youtube.com/watch?v=short") === null &&
      youtubeId("https://example.com/watch?v=dQw4w9WgXcQ") === null &&
      youtubeId("not a url") === null,
    "searches, channels, bad ids and other sites are not videos",
  );

  const b = clipBar(300, 100, 400, 1000)!;
  ok(
    b.start === 0.1 && b.end === 0.4 && b.played === 0.3 && b.at === 0.3,
    "the part to watch as fractions of the video",
  );
  ok(clipBar(50, 100, 400, 1000)!.played === 0.1, "before the part, nothing of it is played");
  ok(clipBar(900, 100, 400, 1000)!.played === 0.4, "past the part, all of it is played");
  const open = clipBar(0, null, null, 200)!;
  ok(open.start === 0 && open.end === 1, "no from / to: the whole video");
  ok(clipBar(0, 100, 5000, 1000)!.end === 1, "a 'to' past the end stops at the end");
  ok(clipBar(10, 100, 400, 0) === null, "no bar until the length is known");

  ok(crossedEnd(399.8, 400.1, 400), "playing over the end of the part stops it");
  ok(!crossedEnd(401, 402, 400), "watching on after the part doesn't stop again");
  ok(!crossedEnd(120, 600, 400), "a jump over the end isn't playing over it");
  ok(!crossedEnd(10, 11, null), "no 'to', no stop");
  ok(rateIsOff(2, 2000, 1.75), "1x real while the player says 1.75x is off");
  ok(!rateIsOff(3.5, 2000, 1.75), "1.75x real at 1.75x is fine");
  ok(!rateIsOff(3.3, 2000, 1.75), "a little jitter is fine");
  ok(!rateIsOff(1, 1000, 1.75), "too short to judge");
  ok(rateIsOff(4, 2000, 1), "2x real while the player says 1x is off");
}
{
  ok(
    stepRate(RATES, 1, 1) === 1.25 && stepRate(RATES, 1, -1) === 0.75 && stepRate(RATES, 2, 1) === 2,
    "speed steps up and down and stops at the ends",
  );
  ok(stepRate([], 0.25, -1) === 0.25 && stepRate([1, 2, 0.5], 1, 1) === 2, "no list: the default speeds; any order");
  ok(rateLabel(1) === "Normal" && rateLabel(1.5) === "1.5×", "speed labels");
  ok(playerTime(75.9) === "1:15" && playerTime(3725) === "1:02:05" && playerTime(-3) === "0:00", "player times");
  ok(
    inPart(150, 100, 400) && !inPart(50, 100, 400) && !inPart(401, 100, 400) && inPart(9999, 100, null),
    "in the part",
  );
}
{
  ok(
    stepCaption(0, 1) === 1 && stepCaption(2, 1) === 2 && stepCaption(-2, -1) === -2,
    "caption size steps, stops at the ends",
  );
  ok(captionLabel(1) === "Captions: 150%" && captionLabel(9) === "Captions: 100%", "caption sizes read as percentages");
  ok(
    CAPTION_SIZES.map((c) => c.label).join() === "50%,75%,100%,150%,200%" && CAPTION_SIZES[2].size === 0,
    "50% to 200%, like YouTube's menu; 100% is YouTube's normal size",
  );
}
{
  const d = videoDefaults({ video_speed: "1.5", video_caption_size: "2", video_captions: "on" });
  ok(d.rate === 1.5 && d.captionSize === 2 && d.captions, "video defaults from the settings");
  const odd = videoDefaults({ video_speed: "9", video_caption_size: "7", video_captions: "yes" });
  ok(
    odd.rate === 1 && odd.captionSize === 0 && !odd.captions && !odd.fullscreen && videoDefaults().rate === 1,
    "odd or missing: normal",
  );
  ok(videoDefaults({ video_caption_size: "3" }).captionSize === 2, "the old largest size reads as 200%");
  ok(videoDefaults({ video_fullscreen: "on" }).fullscreen, "fullscreen on play");
  ok(
    checkSetting("video_speed", "1.75").value === "1.75" &&
      checkSetting("video_speed", "3").value === null &&
      checkSetting("video_caption_size", "-1").value === "-1" &&
      checkSetting("video_caption_size", "-2").value === "-2" &&
      checkSetting("video_caption_size", "4").value === null &&
      checkSetting("video_fullscreen", "on").value === "on" &&
      checkSetting("video_captions", "on").value === "on",
    "video settings take only the player's choices",
  );
}
{
  // one video, several parts: main 100–200, optional 250–300, main 400–500
  const P = (from: number, to: number | null, optional = false): VideoPart => ({ from, to, optional, note: null });
  const parts = [P(100, 200), P(250, 300, true), P(400, 500)];
  ok(
    partAt(parts, 150) === 0 && partAt(parts, 260) === 1 && partAt(parts, 220) === -1,
    "which part the playhead is in",
  );
  ok(crossedPart(parts, 199.8, 200.1) === 0 && crossedPart(parts, 120, 600) === -1, "playing over a part's end");
  ok(nextPart(parts, 150) === 1 && nextPart(parts, 150, "main") === 2 && nextPart(parts, 450) === -1, "the next part");
  ok(prevPart(parts, 450) === 1 && prevPart(parts, 150) === -1 && prevPart(parts, 350) === 1, "the part before");
  const a = afterPart(parts, 0);
  ok(
    a.main === 2 && a.optional === 1 && a.now === -1 && a.prev === -1,
    "after a part: the next main part, and the optional one before it",
  );
  const intoOpt = afterPart([P(0, 133), P(133, 324, true), P(324, 380)], 0);
  ok(
    intoOpt.now === 1 && intoOpt.main === 2 && intoOpt.optional === -1,
    "playing straight into an optional part: only the main part after it is offered",
  );
  const intoMain = afterPart([P(0, 100), P(100, 200), P(300, 400)], 0);
  ok(
    intoMain.now === 1 && intoMain.main === -1 && intoMain.optional === -1,
    "playing straight into a main part: no skipping it",
  );
  ok(afterPart(parts, 2).prev === 1 && afterPart(parts, 1).prev === 0, "the part before the one that ended");
  ok(afterPart(parts, 1).optional === -1 && afterPart(parts, 2).main === -1, "nothing left after the last part");
  const optFirst = [P(30, 60, true), P(100, 200)];
  ok(firstFrom(optFirst) === 30 && afterPart(optFirst, 0).main === 1, "an optional part first: start there, then main");
  ok(firstFrom([]) === 0, "no parts: from the start");
  ok(
    partLabel(parts[1], 1, 1) === "Optional part · 4:10 to 5:00" &&
      partLabel(P(100, null), 2, 3) === "Part 2 · 1:40 to the end",
    "part labels",
  );
  ok(
    partNumber(parts, 2).n === 2 && partNumber(parts, 2).of === 2 && partNumber(parts, 1).of === 1,
    "part numbers by kind",
  );
}
