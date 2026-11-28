import { describe, expect, it } from "vitest";
import { buildMatrix, type MatrixIssue, type Overrides } from "./matrix";
import { DEFAULT_RULES } from "./quadrant";
import { rebalance, rebalanceAhead, type Suggestion } from "./rebalance";

// Weeks run Oct 18–24, Oct 25–31, Nov 1–7, Nov 8–14. Under the default rules an issue turns
// urgent 13 days before it's due.
const TODAY = "2026-10-18";
const SOON = "2026-10-25";

let next = 0;
const issue = (
  dueDate: string | null,
  priority: MatrixIssue["priority"] = 2,
  estimate: number | null = 1,
) => ({ id: `i${next++}`, priority, dueDate, estimate });
const person = (
  name: string,
  issues: ReturnType<typeof issue>[],
  overrides: Overrides = new Map(),
) => ({ name, matrix: buildMatrix(issues, DEFAULT_RULES, TODAY, overrides) });
const times = (n: number, make: () => ReturnType<typeof issue>) => Array.from({ length: n }, make);

const moves = (suggestions: Suggestion<{ name: string }, { id: string }>[]) =>
  suggestions.map(({ issue, from, to, week }) => [issue.id, from.name, to.name, week]);

describe("rebalance now", () => {
  // @scenario weather/rebalance: Busiest hands to least busy until even
  // @scenario weather/rebalance: Full-time reason and loads
  it("moves urgent work from the busiest to the least busy until nobody is overloaded", () => {
    const ana = times(6, () => issue(SOON));
    const suggestions = rebalance(
      [person("Ana", ana), person("Ben", [issue(SOON)]), person("Cy", [issue(SOON), issue(SOON)])],
      "now",
      "issues",
      TODAY,
    );
    // 6, 1, 2 (average 3): Ana hands Ben two, then Cy one, leaving 3, 3, 3.
    expect(suggestions.map(({ from, to }) => [from.name, to.name])).toEqual([
      ["Ana", "Ben"],
      ["Ana", "Ben"],
      ["Ana", "Cy"],
    ]);
    expect(suggestions.at(-1)?.fromWeather).toBe("cloudy");
    expect(suggestions.at(-1)?.toWeather).toBe("cloudy");
    expect(suggestions[0]?.reason).toBe(
      "Ana goes from 2.0× to 1.67× the team average, Ben from 0.33× to 0.67×",
    );
    // The same numbers, for the board to lay out as before → after.
    expect(suggestions[0]).toMatchObject({
      fromLoad: { before: 2, after: 1.67 },
      toLoad: { before: 0.33, after: 0.67 },
    });
    expect(suggestions.every(({ week }) => week === null)).toBe(true);
  });

  // @scenario weather/rebalance: Nobody overloaded, nothing to move
  it("suggests nothing when nobody is overloaded", () => {
    const team = [person("Ana", [issue(SOON), issue(SOON)]), person("Ben", [issue(SOON)])];
    expect(rebalance(team, "now", "issues", TODAY)).toEqual([]);
  });

  // @scenario weather/rebalance: Halving the gap in points
  it("picks the issue that leaves the two closest, in points", () => {
    const big = issue(SOON, 2, 5);
    const team = [
      person("Ana", [issue(SOON, 2, 1), big, issue(SOON, 2, 8)]),
      person("Ben", [issue(SOON, 2, 2)]),
      person("Cy", [issue(SOON, 2, 4)]),
    ];
    // Ana 14, Ben 2: a gap of 12, which 5 points halves best (9 and 7).
    const [first] = rebalance(team, "now", "points", TODAY);
    expect(first?.issue.id).toBe(big.id);
    expect(first?.to.name).toBe("Ben");
  });

  // @scenario weather/rebalance: Unimportant, low-priority work goes first
  it("would rather hand over unimportant, low-priority work", () => {
    const low = issue(SOON, 4);
    const team = [
      person("Ana", [issue(SOON, 1), issue(SOON, 2), low, issue(SOON, 3)]),
      person("Ben", []),
      person("Cy", [issue(SOON)]),
    ];
    expect(rebalance(team, "now", "issues", TODAY)[0]?.issue.id).toBe(low.id);
  });

  // @scenario weather/rebalance: Overdue stays and the late are skipped
  it("leaves overdue work where it is, and gives nothing to anyone running late", () => {
    const late = issue("2026-10-10");
    const team = [
      person("Ana", [late, ...times(4, () => issue(SOON))]),
      person("Ben", [issue("2026-10-12")]),
      person("Cy", [issue(SOON)]),
    ];
    const suggestions = rebalance(team, "now", "issues", TODAY);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every(({ issue }) => issue.id !== late.id)).toBe(true);
    expect(suggestions.every(({ to }) => to.name === "Cy")).toBe(true);
    // Ana still has her overdue issue, so she stays in a storm.
    expect(suggestions.every(({ fromWeather }) => fromWeather === "storm")).toBe(true);
  });

  // @scenario weather/rebalance: Nothing to someone off the team
  it("gives nothing to someone who can't take work, like a person off the team", () => {
    const team = [
      person(
        "Ana",
        times(6, () => issue(SOON)),
      ),
      { ...person("Ben", []), takesWork: false },
      person("Cy", [issue(SOON)]),
    ];
    const suggestions = rebalance(team, "now", "issues", TODAY);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.map(({ to }) => to.name)).not.toContain("Ben");
  });

  // @scenario weather/rebalance: Next busiest gives when the busiest can't
  it("lets the next busiest give when the busiest has nothing to hand over", () => {
    // Ana's five are all overdue, so they stay; Ben is still in a storm (4 against 2.25).
    const team = [
      person(
        "Ana",
        times(5, () => issue("2026-10-10")),
      ),
      person(
        "Ben",
        times(4, () => issue(SOON)),
      ),
      person("Cy", []),
      person("Dee", []),
    ];
    expect(moves(rebalance(team, "now", "issues", TODAY)).map(([, ...move]) => move)).toEqual([
      ["Ben", "Cy", null],
      ["Ben", "Dee", null],
    ]);
  });

  // @scenario weather/rebalance: A move that only swaps who is overloaded is not made
  it("stops when no single move narrows the gap", () => {
    // Ana's 8 points are one issue: handing it to Ben (1) only swaps who is overloaded.
    const team = [
      person("Ana", [issue(SOON, 2, 8)]),
      person("Ben", [issue(SOON, 2, 1)]),
      person("Cy", [issue(SOON, 2, 1)]),
    ];
    expect(rebalance(team, "now", "points", TODAY)).toEqual([]);
  });

  it("counts load as the weather would when no metric is given", () => {
    const team = [
      person("Ana", [issue(SOON, 2, 8), issue(SOON, 2, 1)]),
      person("Ben", [issue(SOON, 2, 1), issue(SOON, 2, 1)]),
      person("Cy", [issue(SOON, 2, 1), issue(SOON, 2, 1)]),
    ];
    // In issues everyone holds two, so nobody is overloaded; in points, Ana is.
    expect(rebalance(team, "now", "issues", TODAY)).toEqual([]);
    expect(rebalance(team, "now", null, TODAY)).toHaveLength(1);
  });
});

describe("rebalance with capacity", () => {
  // @scenario weather/rebalance: A part-timer can be the busiest
  it("picks the busiest for their capacity, not by load alone", () => {
    // 12 over 2.5 people: 4.8 per full-time person. Ana's share is 2.4, so her 4 is 1.67×; Ben's
    // 5 is 1.04×. Everyone full time, Ben would be the busiest and nobody overloaded.
    const team = [
      {
        ...person(
          "Ana",
          times(4, () => issue(SOON)),
        ),
        capacity: 0.5,
      },
      person(
        "Ben",
        times(5, () => issue(SOON)),
      ),
      person(
        "Cy",
        times(3, () => issue(SOON)),
      ),
    ];
    const suggestions = rebalance(team, "now", "issues", TODAY);
    expect(moves(suggestions).map(([, ...move]) => move)).toEqual([["Ana", "Cy", null]]);
    expect(suggestions[0]?.reason).toMatch(/^Ana goes from 1\.67× to 1\.25× their share, Cy from /);
    expect(suggestions[0]?.fromWeather).toBe("cloudy");
    expect(
      rebalance(
        team.map(({ name, matrix }) => ({ name, matrix })),
        "now",
        "issues",
        TODAY,
      ),
    ).toEqual([]);
  });

  // @scenario weather/rebalance: A part-timer takes only their share
  it("hands a part-timer only their share", () => {
    // 9 over 2.5 people: 3.6 per full-time person, so Ben's share is 1.8. Full time, he'd take 3.
    const team = [
      person(
        "Ana",
        times(6, () => issue(SOON)),
      ),
      { ...person("Ben", []), capacity: 0.5 },
      person(
        "Cy",
        times(3, () => issue(SOON)),
      ),
    ];
    expect(moves(rebalance(team, "now", "issues", TODAY)).map(([, ...move]) => move)).toEqual([
      ["Ana", "Ben", null],
      ["Ana", "Ben", null],
    ]);
    const fullTime = team.map(({ name, matrix }) => ({ name, matrix }));
    expect(rebalance(fullTime, "now", "issues", TODAY)).toHaveLength(3);
  });
});

describe("rebalance forecast", () => {
  // @scenario weather/rebalance: Moved in the week the storm arrives
  it("moves work before it turns urgent, in the week the storm would arrive", () => {
    // Due Nov 18: urgent from Nov 5, in the third week.
    const coming = times(4, () => issue("2026-11-18"));
    const team = [
      person("Ana", coming),
      person("Ben", [issue("2026-11-30")]),
      person("Cy", [issue("2026-11-18")]),
    ];
    expect(rebalance(team, "now", "issues", TODAY)).toEqual([]);
    const suggestions = rebalance(team, "forecast", "issues", TODAY);
    // Week 3: Ana 4, Ben 0, Cy 1.
    expect(moves(suggestions)).toEqual([
      [expect.any(String), "Ana", "Ben", 3],
      [expect.any(String), "Ana", "Ben", 3],
    ]);
    expect(suggestions.every(({ issue }) => coming.some(({ id }) => id === issue.id))).toBe(true);
    expect(suggestions.at(-1)?.toWeather).not.toBe("rain");
  });

  it("weighs every week an issue counts in, so easing one week doesn't swamp another", () => {
    // Everyone has three issues due Oct 31, urgent already, so today is even. Ana's and Dee's
    // other work turns urgent Oct 31 and is due Nov 13, so it weighs on weeks 2 and 3.
    const busy = () => times(3, () => issue("2026-10-31"));
    const team = [
      person("Ana", [...busy(), ...times(4, () => issue("2026-11-13"))]),
      person("Ben", busy()),
      person("Cy", busy()),
      person("Dee", [...busy(), ...times(2, () => issue("2026-11-13"))]),
    ];
    expect(rebalance(team, "now", "issues", TODAY)).toEqual([]);
    const suggestions = rebalance(team, "forecast", "issues", TODAY);
    const ids = suggestions.map(({ issue }) => issue.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Week 2: Ana 7, Ben 3, Cy 3, Dee 5; week 3: 4, 0, 0, 2. One each to Ben and Cy leaves
    // 5, 4, 4, 5 and 2, 1, 1, 2: a third would put Ben or Cy above Ana in week 2.
    expect(moves(suggestions).map(([, ...move]) => move)).toEqual([
      ["Ana", "Ben", 2],
      ["Ana", "Cy", 2],
    ]);
  });

  // @scenario weather/rebalance: Next least busy takes when the least busy would be buried later
  it("hands to the next least busy when the least busy can't take it", () => {
    // Ana's work (due Nov 7) weighs on weeks 2 and 3; Wanda's (due Nov 14) on weeks 3 and 4.
    // Wanda is free in week 2 but would be buried in week 3, so Ben takes Ana's.
    const team = [
      person(
        "Ana",
        times(4, () => issue("2026-11-07")),
      ),
      person("Ben", [issue("2026-11-07")]),
      person(
        "Wanda",
        times(4, () => issue("2026-11-14")),
      ),
    ];
    expect(moves(rebalance(team, "forecast", "issues", TODAY)).map(([, ...move]) => move)).toEqual([
      ["Ana", "Ben", 2],
      ["Wanda", "Ben", 3],
    ]);
  });

  // @scenario weather/rebalance: A settled week stays settled
  it("never leaves a week it already settled less even", () => {
    // Week 2 is even: everyone holds two due Nov 13. In week 3 Ana also has three due Nov 14.
    // Handing over one due Nov 13 would ease week 3 but put Ben above Ana in week 2.
    const even = () => times(2, () => issue("2026-11-13"));
    const later = times(3, () => issue("2026-11-14"));
    const team = [
      person("Ana", [...even(), ...later]),
      person("Ben", even()),
      person("Cy", even()),
      person("Dee", even()),
    ];
    const suggestions = rebalance(team, "forecast", "issues", TODAY);
    expect(moves(suggestions).map(([, ...move]) => move)).toEqual([
      ["Ana", "Ben", 3],
      ["Ana", "Cy", 3],
    ]);
    expect(suggestions.every(({ issue }) => later.some(({ id }) => id === issue.id))).toBe(true);
  });

  // @scenario weather/rebalance: Starts after today's moves
  it("starts from the board as today's moves leave it", () => {
    // Today Ana holds all the urgent work, due Oct 31. Ben's turns urgent on Oct 23, in week 1.
    const team = [
      person(
        "Ana",
        times(4, () => issue("2026-10-31")),
      ),
      person(
        "Ben",
        times(3, () => issue("2026-11-05")),
      ),
      person("Cy", []),
      person("Dee", []),
    ];
    // Today: one each to Ben, Cy and Dee.
    expect(moves(rebalance(team, "now", "issues", TODAY)).map(([, ...move]) => move)).toEqual([
      ["Ana", "Ben", null],
      ["Ana", "Cy", null],
      ["Ana", "Dee", null],
    ]);
    // Week 1 after those: Ana 1, Ben 4, Cy 1, Dee 1, so Ben hands on two, ties going to whoever
    // comes first. Without them Ana would look busiest, with nothing that isn't urgent already,
    // and nothing would move.
    expect(moves(rebalance(team, "forecast", "issues", TODAY)).map(([, ...move]) => move)).toEqual([
      ["Ben", "Ana", 1],
      ["Ben", "Cy", 1],
    ]);
  });

  it("doesn't touch work already urgent, which is for now", () => {
    const team = [
      person(
        "Ana",
        times(4, () => issue(SOON)),
      ),
      person("Ben", []),
      person("Cy", [issue(SOON)]),
    ];
    expect(rebalance(team, "forecast", "issues", TODAY)).toEqual([]);
  });

  // @scenario weather/rebalance: No further than the horizon
  it("looks no further than the horizon", () => {
    // Due Dec 10: urgent from Nov 27, in the sixth week.
    const team = [
      person(
        "Ana",
        times(4, () => issue("2026-12-10")),
      ),
      person("Ben", []),
      person("Cy", [issue("2026-12-10")]),
    ];
    expect(rebalance(team, "forecast", "issues", TODAY, { weeks: 4 })).toEqual([]);
    expect(rebalance(team, "forecast", "issues", TODAY, { weeks: 6 })[0]?.week).toBe(6);
  });

  it("leaves issues placed by hand where they were put", () => {
    const pinned = times(4, () => issue("2026-11-18"));
    const team = [
      person("Ana", pinned, new Map(pinned.map(({ id }) => [id, "schedule"]))),
      person("Ben", []),
      person("Cy", [issue("2026-11-18")]),
    ];
    expect(rebalance(team, "forecast", "issues", TODAY)).toEqual([]);
  });
});

describe("rebalance with time off", () => {
  const offToday = [{ id: "t1", startsOn: "2026-10-16", endsOn: "2026-10-20" }];
  // Nov 2–6: all of the third week's working days.
  const offWeek3 = [{ id: "t2", startsOn: "2026-11-02", endsOn: "2026-11-06" }];

  // @scenario weather/rebalance: Away person's overdue issue goes first
  it("first moves everything urgent someone away holds, overdue too, most pressing first", () => {
    const overdue = issue("2026-10-15", 1);
    const high = issue(SOON, 2);
    const suggestions = rebalance(
      [
        { ...person("Ana", [high, overdue]), timeOff: offToday },
        person("Ben", [issue(SOON)]),
        person("Cy", []),
      ],
      "now",
      "issues",
      TODAY,
    );
    // Cy takes the overdue issue, so is running late and takes no more.
    expect(moves(suggestions)).toEqual([
      [overdue.id, "Ana", "Cy", null],
      [high.id, "Ana", "Ben", null],
    ]);
    expect(suggestions[0]).toMatchObject({
      fromWeather: "away",
      toWeather: "storm",
      reason: "Ana is away until Oct 20; Cy goes from 0.0× to 1.0× the team average",
      // Away, Ana has no load to compare; Cy had no urgent work before.
      fromLoad: null,
      toLoad: { before: 0, after: 1 },
    });
  });

  // @scenario weather/rebalance: Away for a week ahead
  it("moves work before it turns urgent in a week its holder is away", () => {
    const team = [
      { ...person("Ana", [issue("2026-11-18"), issue("2026-11-18")]), timeOff: offWeek3 },
      person("Ben", []),
      person("Cy", []),
    ];
    const suggestions = rebalance(team, "forecast", "issues", TODAY);
    expect(moves(suggestions).map(([, ...move]) => move)).toEqual([
      ["Ana", "Ben", 3],
      ["Ana", "Cy", 3],
    ]);
    expect(suggestions[0]?.reason).toBe(
      "Ana is away until Nov 6; Ben goes to 2.0× the team average",
    );
  });

  // @scenario weather/rebalance: Not handed work they'd hold through an absence
  it("gives nobody work they'd hold, still urgent, through a week they're away", () => {
    const held = issue(null);
    const team = [
      {
        ...person("Ana", [held], new Map([[held.id, "do"]])),
        timeOff: offWeek3,
      },
      // Away the first week, while Ana's issue is already urgent.
      {
        ...person("Ben", []),
        timeOff: [{ id: "t3", startsOn: "2026-10-19", endsOn: "2026-10-23" }],
      },
      person("Cy", []),
    ];
    expect(moves(rebalanceAhead(team, "issues", TODAY))).toEqual([[held.id, "Ana", "Cy", 3]]);
  });

  // @scenario weather/rebalance: Skipped for the week they're away
  it("gives nobody work for a week they're away", () => {
    const team = [
      person(
        "Ana",
        times(4, () => issue("2026-11-18")),
      ),
      { ...person("Ben", []), timeOff: offWeek3 },
      person("Cy", [issue("2026-11-18")]),
    ];
    expect(moves(rebalance(team, "forecast", "issues", TODAY)).map(([, ...move]) => move)).toEqual([
      ["Ana", "Cy", 3],
    ]);
  });
});
