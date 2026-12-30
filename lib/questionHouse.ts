// Pure layout, paging, and summary helpers for QuestionHouse and QuestionGroups.

export const HOUSE_PAGE_SIZE = 20;

export type HouseWindowState = "new" | "opened" | "right" | "wrong" | "skipped" | "review";

export type HouseQuestionState = {
  state: HouseWindowState;
  dimmed?: boolean;
  reviewed?: boolean;
};

export type HouseGroup = {
  name: string;
  start: number;
  count: number;
  section?: string;
};

export type HousePage = {
  groupIndex: number;
  page: number;
  pageCount: number;
  groupStart: number;
  groupCount: number;
  /** Inclusive 0-based index of the first question on this page. */
  start: number;
  /** Exclusive 0-based index after the last question on this page. */
  end: number;
  /** 0-based question indices shown on this page. */
  indices: number[];
};

export type GroupProgress = {
  answered: number;
  right: number;
  wrong: number;
  skipped: number;
  review: number;
  opened: number;
  total: number;
  isCurrent: boolean;
};

export const HOUSE_WALLS = ["#a35a41", "#3f7078", "#7d4f70", "#5a6e47", "#8f632c"] as const;

export const HOUSE_STATE_LABEL: Record<HouseWindowState, string> = {
  new: "not opened",
  opened: "opened",
  right: "right",
  wrong: "wrong",
  skipped: "skipped",
  review: "marked for review",
};

export const HOUSE_LEGEND_LABEL: Record<HouseWindowState, string> = {
  new: "Not opened",
  opened: "Opened",
  right: "Right",
  wrong: "Wrong",
  skipped: "Skipped",
  review: "Review",
};

export const HOUSE_STATE_ORDER: readonly HouseWindowState[] = ["new", "opened", "right", "wrong", "skipped", "review"];

export function wallColorFor(groupIndex: number): string {
  const len = HOUSE_WALLS.length;
  return HOUSE_WALLS[((groupIndex % len) + len) % len];
}

export function topperIndexFor(groupIndex: number): number {
  return ((groupIndex % 4) + 4) % 4;
}

export function pageCountFor(count: number, pageSize: number = HOUSE_PAGE_SIZE): number {
  if (count <= 0 || pageSize <= 0) return 0;
  return Math.ceil(count / pageSize);
}

/** Drop empty groups and clamp bounds into [0, total]. When no groups are given and total > 0, return one unnamed group. */
export function normalizeGroups(groups: readonly HouseGroup[], total: number): HouseGroup[] {
  const safeTotal = Math.max(0, Math.floor(total));
  if (safeTotal === 0) return [];
  if (groups.length === 0) return [{ name: "", start: 0, count: safeTotal }];
  const out: HouseGroup[] = [];
  for (const group of groups) {
    if (group.count <= 0) continue;
    const start = Math.max(0, Math.min(safeTotal, Math.floor(group.start)));
    const end = Math.max(start, Math.min(safeTotal, Math.floor(group.start + group.count)));
    const count = end - start;
    if (count > 0) {
      out.push({ name: group.name, start, count, section: group.section });
    }
  }
  return out;
}

export function findGroupForIndex(groups: readonly HouseGroup[], index: number): number {
  if (groups.length === 0) return -1;
  const found = groups.findIndex((group) => index >= group.start && index < group.start + group.count);
  return found >= 0 ? found : 0;
}

export function locateQuestionInHouse(
  groups: readonly HouseGroup[],
  index: number,
  pageSize: number = HOUSE_PAGE_SIZE,
): { groupIndex: number; page: number } {
  if (groups.length === 0) return { groupIndex: -1, page: 0 };
  const groupIndex = findGroupForIndex(groups, index);
  const group = groups[groupIndex];
  const offset = Math.max(0, Math.min(Math.max(0, group.count - 1), index - group.start));
  const page = pageSize > 0 ? Math.floor(offset / pageSize) : 0;
  return { groupIndex, page };
}

export function nextPageForGroupSwitch(group: HouseGroup, current: number, pageSize: number = HOUSE_PAGE_SIZE): number {
  if (pageSize <= 0 || current < group.start || current >= group.start + group.count) return 0;
  return Math.floor((current - group.start) / pageSize);
}

export function getHousePage(
  groups: readonly HouseGroup[],
  groupIndex: number,
  page: number,
  pageSize: number = HOUSE_PAGE_SIZE,
): HousePage {
  if (groups.length === 0) {
    return {
      groupIndex: -1,
      page: 0,
      pageCount: 0,
      groupStart: 0,
      groupCount: 0,
      start: 0,
      end: 0,
      indices: [],
    };
  }
  const safeGroup = Math.max(0, Math.min(groups.length - 1, Math.floor(groupIndex)));
  const group = groups[safeGroup];
  const pageCount = pageCountFor(group.count, pageSize);
  const safePage = pageCount === 0 ? 0 : Math.max(0, Math.min(pageCount - 1, Math.floor(page)));
  const localFrom = safePage * pageSize;
  const localTo = Math.min(group.count, localFrom + pageSize);
  const indices: number[] = [];
  for (let offset = localFrom; offset < localTo; offset++) {
    indices.push(group.start + offset);
  }
  return {
    groupIndex: safeGroup,
    page: safePage,
    pageCount,
    groupStart: group.start,
    groupCount: group.count,
    start: group.start + localFrom,
    end: group.start + localTo,
    indices,
  };
}

export function pageRangeLabel(page: HousePage, showTotal: boolean): string {
  if (page.indices.length === 0) return "0 questions";
  return `${page.start + 1} to ${page.end}${showTotal ? ` of ${page.groupCount}` : ""}`;
}

export function summarizeGroup(
  states: readonly HouseQuestionState[],
  group: HouseGroup,
  current: number,
): GroupProgress {
  let right = 0;
  let wrong = 0;
  let skipped = 0;
  let review = 0;
  let opened = 0;
  for (let offset = 0; offset < group.count; offset++) {
    const entry = states[group.start + offset];
    if (!entry) continue;
    if (entry.state === "right") right++;
    else if (entry.state === "wrong") wrong++;
    else if (entry.state === "skipped") skipped++;
    else if (entry.state === "review") review++;
    else if (entry.state === "opened") opened++;
  }
  return {
    answered: right + wrong,
    right,
    wrong,
    skipped,
    review,
    opened,
    total: group.count,
    isCurrent: current >= group.start && current < group.start + group.count,
  };
}

export function defaultGroupSign(summary: GroupProgress): string {
  return `${summary.answered} of ${summary.total} answered`;
}

export function windowAriaLabel(index: number, state: HouseWindowState, dimmed?: boolean, reviewed?: boolean): string {
  const base = `Question ${index + 1}, ${HOUSE_STATE_LABEL[state]}`;
  const withReview = reviewed ? `${base}, reviewed` : base;
  return dimmed ? `${withReview}, dimmed` : withReview;
}

/** Round trigonometric coordinates to 2 decimals so server and client output match. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
