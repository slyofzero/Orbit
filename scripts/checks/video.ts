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
    stepCaption(0, 1) === 1 && stepCaption(3, 1) === 3 && stepCaption(-1, -1) === -1,
    "caption size steps, stops at the ends",
  );
  ok(captionLabel(2) === "Captions: Larger" && captionLabel(9) === "Captions: Normal", "caption size labels");
  ok(CAPTION_SIZES.length === 5 && CAPTION_SIZES[1].size === 0, "five caption sizes, normal second");
}
{
  const d = videoDefaults({ video_speed: "1.5", video_caption_size: "2", video_captions: "on" });
  ok(d.rate === 1.5 && d.captionSize === 2 && d.captions, "video defaults from the settings");
  const odd = videoDefaults({ video_speed: "9", video_caption_size: "7", video_captions: "yes" });
  ok(odd.rate === 1 && odd.captionSize === 0 && !odd.captions && videoDefaults().rate === 1, "odd or missing: normal");
  ok(
    checkSetting("video_speed", "1.75").value === "1.75" &&
      checkSetting("video_speed", "3").value === null &&
      checkSetting("video_caption_size", "-1").value === "-1" &&
      checkSetting("video_caption_size", "4").value === null &&
      checkSetting("video_captions", "on").value === "on",
    "video settings take only the player's choices",
  );
}
