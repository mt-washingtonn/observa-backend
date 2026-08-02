import { describe, expect, it } from "vitest";
import { ACTIVITY_STATUSES, canTransition, type ActivityStatus } from "./activity.js";

const ALLOWED_PAIRS: ReadonlyArray<readonly [ActivityStatus, ActivityStatus]> = [
  ["PLANNED", "IN_PROGRESS"],
  ["PLANNED", "CANCELLED"],
  ["IN_PROGRESS", "PAUSED"],
  ["IN_PROGRESS", "COMPLETED"],
  ["IN_PROGRESS", "CANCELLED"],
  ["PAUSED", "IN_PROGRESS"],
  ["PAUSED", "COMPLETED"],
  ["PAUSED", "CANCELLED"],
];

describe("canTransition", () => {
  it.each(ALLOWED_PAIRS)("allows %s -> %s", (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it("rejects every transition that is not explicitly allowed", () => {
    const allowed = new Set(ALLOWED_PAIRS.map(([from, to]) => `${from}->${to}`));

    for (const from of ACTIVITY_STATUSES) {
      for (const to of ACTIVITY_STATUSES) {
        if (allowed.has(`${from}->${to}`)) continue;
        expect(canTransition(from, to), `${from}->${to} must be rejected`).toBe(false);
      }
    }
  });

  it("treats terminal statuses as terminal", () => {
    for (const to of ACTIVITY_STATUSES) {
      expect(canTransition("COMPLETED", to)).toBe(false);
      expect(canTransition("CANCELLED", to)).toBe(false);
    }
  });
});
