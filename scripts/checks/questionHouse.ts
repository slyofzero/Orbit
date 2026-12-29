import assert from "node:assert/strict";
import {
  HOUSE_PAGE_SIZE,
  defaultGroupSign,
  getHousePage,
  locateQuestionInHouse,
  nextPageForGroupSwitch,
  normalizeGroups,
  pageCountFor,
  pageRangeLabel,
  summarizeGroup,
  topperIndexFor,
  wallColorFor,
  windowAriaLabel,
  type HouseGroup,
  type HouseQuestionState,
} from "@/lib/questionHouse";

function makeStates(count: number): HouseQuestionState[] {
  const cycle = ["new", "opened", "right", "wrong", "skipped", "review"] as const;
  return Array.from({ length: count }, (_, index) => ({ state: cycle[index % cycle.length] }));
}

function assertPartition(total: number, groups: HouseGroup[]) {
  const normalized = normalizeGroups(groups, total);
  const seen: number[] = [];
  for (let groupIndex = 0; groupIndex < normalized.length; groupIndex++) {
    const group = normalized[groupIndex];
    const pageCount = pageCountFor(group.count);
    assert.equal(pageCount, Math.ceil(group.count / HOUSE_PAGE_SIZE), `page count for group ${groupIndex}`);
    for (let page = 0; page < pageCount; page++) {
      const slice = getHousePage(normalized, groupIndex, page);
      assert.ok(slice.indices.length >= 1 && slice.indices.length <= HOUSE_PAGE_SIZE);
      assert.equal(slice.end - slice.start, slice.indices.length);
      seen.push(...slice.indices);
    }
  }
  assert.equal(seen.length, total, `total questions partitioned for ${total}`);
  const unique = new Set(seen);
  assert.equal(unique.size, total, `no duplicates for ${total}`);
  for (let index = 0; index < total; index++) {
    assert.ok(unique.has(index), `question ${index} present for ${total}`);
    const loc = locateQuestionInHouse(normalized, index);
    const page = getHousePage(normalized, loc.groupIndex, loc.page);
    assert.ok(page.indices.includes(index), `locate finds question ${index} for ${total}`);
  }
}

// 0 questions
assert.deepEqual(normalizeGroups([], 0), []);
assert.equal(pageCountFor(0), 0);
assert.deepEqual(getHousePage([], 0, 0).indices, []);
assert.equal(locateQuestionInHouse([], 0).groupIndex, -1);
assert.equal(pageRangeLabel(getHousePage([], 0, 0), true), "0 questions");

// 1 question
assertPartition(1, [{ name: "Solo", start: 0, count: 1 }]);
assert.equal(pageRangeLabel(getHousePage(normalizeGroups([], 1), 0, 0), true), "1 to 1 of 1");

// Every size from 0 to 300 in one group
for (let total = 0; total <= 300; total++) {
  assertPartition(total, [{ name: "All", start: 0, count: total }]);
}

// 65 questions in one group: 4 pages (20, 20, 20, 5)
const oneGroup65 = normalizeGroups([{ name: "Practice", start: 0, count: 65 }], 65);
assert.equal(pageCountFor(65), 4);
assert.equal(getHousePage(oneGroup65, 0, 0).indices.length, 20);
assert.equal(getHousePage(oneGroup65, 0, 1).indices.length, 20);
assert.equal(getHousePage(oneGroup65, 0, 2).indices.length, 20);
assert.equal(getHousePage(oneGroup65, 0, 3).indices.length, 5);
assert.equal(pageRangeLabel(getHousePage(oneGroup65, 0, 1), true), "21 to 40 of 65");
assert.equal(pageRangeLabel(getHousePage(oneGroup65, 0, 1), false), "21 to 40");
assert.deepEqual(locateQuestionInHouse(oneGroup65, 0), { groupIndex: 0, page: 0 });
assert.deepEqual(locateQuestionInHouse(oneGroup65, 19), { groupIndex: 0, page: 0 });
assert.deepEqual(locateQuestionInHouse(oneGroup65, 20), { groupIndex: 0, page: 1 });
assert.deepEqual(locateQuestionInHouse(oneGroup65, 64), { groupIndex: 0, page: 3 });

// 300 questions in 40 groups (20 groups of 8 + 20 groups of 7)
const groups40: HouseGroup[] = [];
let cursor = 0;
for (let index = 0; index < 40; index++) {
  const count = index < 20 ? 8 : 7;
  groups40.push({ name: `Group ${index + 1}`, start: cursor, count, section: `Section ${Math.floor(index / 8) + 1}` });
  cursor += count;
}
assert.equal(cursor, 300);
assertPartition(300, groups40);

// Empty groups are dropped and bounds are clamped
const mixedGroups = normalizeGroups(
  [
    { name: "Empty", start: 0, count: 0 },
    { name: "First", start: 0, count: 10 },
    { name: "Clamped", start: 10, count: 50 },
  ],
  25,
);
assert.equal(mixedGroups.length, 2);
assert.equal(mixedGroups[1].count, 15);

// Switching groups jumps to current question's page if inside, otherwise page 0
assert.equal(nextPageForGroupSwitch(oneGroup65[0], 42), 2);
assert.equal(nextPageForGroupSwitch(oneGroup65[0], 99), 0);

// Summaries and labels
const states = makeStates(12);
const summary = summarizeGroup(states, { name: "Set A", start: 0, count: 12 }, 4);
assert.equal(summary.right, 2);
assert.equal(summary.wrong, 2);
assert.equal(summary.answered, 4);
assert.equal(summary.opened, 2);
assert.equal(summary.skipped, 2);
assert.equal(summary.review, 2);
assert.equal(summary.total, 12);
assert.equal(summary.isCurrent, true);
assert.equal(defaultGroupSign(summary), "4 of 12 answered");
assert.equal(windowAriaLabel(4, "right"), "Question 5, right");
assert.equal(windowAriaLabel(4, "wrong", true), "Question 5, wrong, dimmed");

// Wall and topper cycling
assert.equal(wallColorFor(0), wallColorFor(5));
assert.equal(topperIndexFor(0), topperIndexFor(4));

console.log("questionHouse OK");
