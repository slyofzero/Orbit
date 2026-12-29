import assert from "node:assert/strict";
import { resolveCalendarDay } from "@/lib/calendarLook";

// Outside month cell stays faded with no bar or badges
{
  const look = resolveCalendarDay({
    date: "2026-11-30",
    formattedDate: "30 Nov 2026",
    inMonth: false,
    isToday: false,
    day: { done: true, tag: "Done", label: "Old note" },
  });
  assert.equal(look.kind, "outside");
  assert.equal(look.lineTone, "none");
  assert.equal(look.showCheck, false);
  assert.equal(look.showLeftText, false);
  assert.equal(look.showTag, false);
  assert.equal(look.boxStyle, "plain");
  assert.equal(look.ariaLabel, "30 Nov 2026, Old note, done, Done");
}

// Finished day gets green line and check mark
{
  const look = resolveCalendarDay({
    date: "2026-12-23",
    formattedDate: "23 Dec 2026",
    inMonth: true,
    isToday: false,
    day: { tone: "blue", done: true, label: "Databases" },
  });
  assert.equal(look.kind, "done");
  assert.equal(look.lineTone, "green");
  assert.equal(look.showCheck, true);
  assert.equal(look.showLeftText, false);
  assert.equal(look.boxStyle, "plain");
  assert.equal(look.ariaLabel, "23 Dec 2026, Databases, done");
}

// Work-left day (tone red, no tag) gets red line and "left" text
{
  const look = resolveCalendarDay({
    date: "2026-12-24",
    formattedDate: "24 Dec 2026",
    inMonth: true,
    isToday: false,
    day: { tone: "red", label: "Probability" },
  });
  assert.equal(look.kind, "left");
  assert.equal(look.lineTone, "red");
  assert.equal(look.showCheck, false);
  assert.equal(look.showLeftText, true);
  assert.equal(look.showTag, false);
  assert.equal(look.ariaLabel, "24 Dec 2026, Probability, work left");
}

// Work-left day with custom tag ("1 left") keeps tag in look and aria label
{
  const look = resolveCalendarDay({
    date: "2026-12-24",
    formattedDate: "24 Dec 2026",
    inMonth: true,
    isToday: false,
    day: { tone: "amber", tag: "1 left", label: "Bayes" },
  });
  assert.equal(look.kind, "left");
  assert.equal(look.lineTone, "amber");
  assert.equal(look.showTag, true);
  assert.equal(look.showLeftText, false);
  assert.equal(look.boxStyle, "plain");
  assert.equal(look.ariaLabel, "24 Dec 2026, Bayes, 1 left");
}

// Today gets filled accent box
{
  const look = resolveCalendarDay({
    date: "2026-12-27",
    formattedDate: "27 Dec 2026",
    inMonth: true,
    isToday: true,
    day: { label: "Eigenvalues" },
  });
  assert.equal(look.kind, "today");
  assert.equal(look.lineTone, "accent");
  assert.equal(look.boxStyle, "accent");
  assert.equal(look.ariaLabel, "27 Dec 2026, today, Eigenvalues");
}

// Today + done keeps accent box and green check line
{
  const look = resolveCalendarDay({
    date: "2026-12-27",
    formattedDate: "27 Dec 2026",
    inMonth: true,
    isToday: true,
    day: { done: true, tone: "green", label: "Eigenvalues" },
  });
  assert.equal(look.kind, "done");
  assert.equal(look.lineTone, "green");
  assert.equal(look.boxStyle, "accent");
  assert.equal(look.showCheck, true);
}

// Milestone / exam day (red tone + tag) gets exam box
{
  const look = resolveCalendarDay({
    date: "2027-01-14",
    formattedDate: "14 Jan 2027",
    inMonth: true,
    isToday: false,
    day: { tone: "red", tag: "Final", label: "Mock day" },
  });
  assert.equal(look.kind, "milestone");
  assert.equal(look.lineTone, "red");
  assert.equal(look.boxStyle, "exam");
  assert.equal(look.showTag, true);
  assert.equal(look.ariaLabel, "14 Jan 2027, Mock day, Final");
}

// Plain upcoming day
{
  const look = resolveCalendarDay({
    date: "2026-12-28",
    formattedDate: "28 Dec 2026",
    inMonth: true,
    isToday: false,
  });
  assert.equal(look.kind, "plain");
  assert.equal(look.lineTone, "neutral");
  assert.equal(look.showCheck, false);
  assert.equal(look.showLeftText, false);
  assert.equal(look.showTag, false);
  assert.equal(look.boxStyle, "plain");
  assert.equal(look.ariaLabel, "28 Dec 2026");
}

console.log("calendarLook OK");
