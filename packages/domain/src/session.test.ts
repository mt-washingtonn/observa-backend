import { describe, expect, it } from "vitest";
import { findOverlapping, intervalSeconds, intervalsOverlap, totalSeconds } from "./session.js";

function interval(start: string, end: string | null) {
  return { startedAt: new Date(start), endedAt: end === null ? null : new Date(end) };
}

describe("intervalsOverlap", () => {
  it("находит частичное наложение", () => {
    const a = interval("2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");
    const b = interval("2026-08-01T10:30:00Z", "2026-08-01T11:30:00Z");

    expect(intervalsOverlap(a, b)).toBe(true);
  });

  it("находит полное вложение", () => {
    const outer = interval("2026-08-01T10:00:00Z", "2026-08-01T12:00:00Z");
    const inner = interval("2026-08-01T10:30:00Z", "2026-08-01T11:00:00Z");

    expect(intervalsOverlap(outer, inner)).toBe(true);
    expect(intervalsOverlap(inner, outer)).toBe(true);
  });

  it("не считает пересечением касание границами", () => {
    const before = interval("2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");
    const after = interval("2026-08-01T11:00:00Z", "2026-08-01T12:00:00Z");

    expect(intervalsOverlap(before, after)).toBe(false);
  });

  it("не находит пересечения у разнесённых отрезков", () => {
    const morning = interval("2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");
    const evening = interval("2026-08-01T18:00:00Z", "2026-08-01T19:00:00Z");

    expect(intervalsOverlap(morning, evening)).toBe(false);
  });

  it("считает открытую сессию длящейся бесконечно", () => {
    const open = interval("2026-08-01T10:00:00Z", null);
    const later = interval("2026-08-05T10:00:00Z", "2026-08-05T11:00:00Z");

    expect(intervalsOverlap(open, later)).toBe(true);
  });

  it("не пересекает открытую сессию с завершившейся до её начала", () => {
    const open = interval("2026-08-01T10:00:00Z", null);
    const earlier = interval("2026-07-31T10:00:00Z", "2026-07-31T11:00:00Z");

    expect(intervalsOverlap(open, earlier)).toBe(false);
  });

  it("симметрична", () => {
    const a = interval("2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z");
    const b = interval("2026-08-01T10:30:00Z", "2026-08-01T11:30:00Z");

    expect(intervalsOverlap(a, b)).toBe(intervalsOverlap(b, a));
  });
});

describe("findOverlapping", () => {
  const existing = [
    interval("2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"),
    interval("2026-08-01T13:00:00Z", "2026-08-01T14:00:00Z"),
  ];

  it("возвращает конфликтующий отрезок", () => {
    const candidate = interval("2026-08-01T13:30:00Z", "2026-08-01T15:00:00Z");

    expect(findOverlapping(candidate, existing)).toBe(existing[1]);
  });

  it("возвращает undefined, когда конфликта нет", () => {
    const candidate = interval("2026-08-01T11:30:00Z", "2026-08-01T12:30:00Z");

    expect(findOverlapping(candidate, existing)).toBeUndefined();
  });

  it("возвращает undefined для пустого списка", () => {
    expect(findOverlapping(existing[0]!, [])).toBeUndefined();
  });
});

describe("intervalSeconds", () => {
  it("считает длительность закрытого отрезка", () => {
    expect(intervalSeconds(interval("2026-08-01T10:00:00Z", "2026-08-01T11:20:00Z"))).toBe(4800);
  });

  it("даёт ноль для открытой сессии", () => {
    expect(intervalSeconds(interval("2026-08-01T10:00:00Z", null))).toBe(0);
  });

  it("не даёт отрицательной длительности", () => {
    expect(intervalSeconds(interval("2026-08-01T11:00:00Z", "2026-08-01T10:00:00Z"))).toBe(0);
  });
});

describe("totalSeconds", () => {
  it("суммирует закрытые отрезки", () => {
    const sessions = [
      interval("2026-08-01T10:00:00Z", "2026-08-01T11:20:00Z"),
      interval("2026-08-01T13:15:00Z", "2026-08-01T14:00:00Z"),
      interval("2026-08-01T16:30:00Z", "2026-08-01T17:10:00Z"),
    ];

    // 80 + 45 + 40 = 165 минут
    expect(totalSeconds(sessions)).toBe(165 * 60);
  });

  it("игнорирует открытую сессию", () => {
    const sessions = [
      interval("2026-08-01T10:00:00Z", "2026-08-01T11:00:00Z"),
      interval("2026-08-01T13:00:00Z", null),
    ];

    expect(totalSeconds(sessions)).toBe(3600);
  });

  it("даёт ноль для пустого списка", () => {
    expect(totalSeconds([])).toBe(0);
  });
});
