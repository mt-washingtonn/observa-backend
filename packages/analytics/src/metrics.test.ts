import { describe, expect, it } from "vitest";
import {
  calculateByCategory,
  calculateOverview,
  calculateWeeklyTrend,
  startOfWeekUtc,
} from "./metrics.js";
import type { ActivityObservation } from "./metrics.js";

function observation(overrides: Partial<ActivityObservation> = {}): ActivityObservation {
  return {
    activityId: "activity-1",
    categoryId: null,
    categoryName: null,
    status: "COMPLETED",
    activeSeconds: 3600,
    completedAt: new Date("2026-08-01T12:00:00Z"),
    ...overrides,
  };
}

describe("calculateOverview", () => {
  it("суммирует активное время всех активностей", () => {
    const result = calculateOverview([
      observation({ activeSeconds: 3600 }),
      observation({ activeSeconds: 1800, status: "IN_PROGRESS" }),
    ]);

    expect(result.totalActiveSeconds).toBe(5400);
  });

  it("считает длительности только по завершённым активностям", () => {
    const result = calculateOverview([
      observation({ activeSeconds: 3600 }),
      observation({ activeSeconds: 100000, status: "IN_PROGRESS" }),
    ]);

    expect(result.completedCount).toBe(1);
    expect(result.completedDuration.median).toBe(3600);
  });

  it("сообщает об отсутствии данных вместо нулей", () => {
    const result = calculateOverview([]);

    expect(result.completedCount).toBe(0);
    expect(result.completedDuration.median).toBeNull();
    expect(result.completedDuration.mean).toBeNull();
  });

  it("не учитывает отменённые активности как завершённые", () => {
    const result = calculateOverview([observation({ status: "CANCELLED" })]);

    expect(result.completedCount).toBe(0);
  });
});

describe("calculateByCategory", () => {
  it("группирует по категории", () => {
    const result = calculateByCategory([
      observation({ categoryId: "c1", categoryName: "Вёрстка", activeSeconds: 3600 }),
      observation({ categoryId: "c1", categoryName: "Вёрстка", activeSeconds: 1800 }),
      observation({ categoryId: "c2", categoryName: "Отладка", activeSeconds: 600 }),
    ]);

    expect(result).toHaveLength(2);
    expect(result[0]?.categoryName).toBe("Вёрстка");
    expect(result[0]?.totalActiveSeconds).toBe(5400);
  });

  it("сортирует по убыванию активного времени", () => {
    const result = calculateByCategory([
      observation({ categoryId: "c1", categoryName: "Мало", activeSeconds: 60 }),
      observation({ categoryId: "c2", categoryName: "Много", activeSeconds: 6000 }),
    ]);

    expect(result.map((item) => item.categoryName)).toEqual(["Много", "Мало"]);
  });

  it("выделяет активности без категории в отдельную группу", () => {
    const result = calculateByCategory([
      observation({ categoryId: null, categoryName: null, activeSeconds: 900 }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]?.categoryId).toBeNull();
    expect(result[0]?.totalActiveSeconds).toBe(900);
  });

  it("считает медиану внутри категории", () => {
    const result = calculateByCategory([
      observation({ categoryId: "c1", categoryName: "Задачи", activeSeconds: 600 }),
      observation({ categoryId: "c1", categoryName: "Задачи", activeSeconds: 1200 }),
      observation({ categoryId: "c1", categoryName: "Задачи", activeSeconds: 1800 }),
    ]);

    expect(result[0]?.duration.median).toBe(1200);
  });

  it("возвращает пустой список для пустого ввода", () => {
    expect(calculateByCategory([])).toEqual([]);
  });
});

describe("startOfWeekUtc", () => {
  it("возвращает понедельник для середины недели", () => {
    // 2026-08-05 — среда
    expect(startOfWeekUtc(new Date("2026-08-05T15:30:00Z")).toISOString()).toBe(
      "2026-08-03T00:00:00.000Z",
    );
  });

  it("оставляет понедельник на месте", () => {
    expect(startOfWeekUtc(new Date("2026-08-03T23:59:59Z")).toISOString()).toBe(
      "2026-08-03T00:00:00.000Z",
    );
  });

  it("относит воскресенье к начавшейся неделе, а не к следующей", () => {
    // 2026-08-09 — воскресенье
    expect(startOfWeekUtc(new Date("2026-08-09T10:00:00Z")).toISOString()).toBe(
      "2026-08-03T00:00:00.000Z",
    );
  });
});

describe("calculateWeeklyTrend", () => {
  it("складывает время сессий внутри недели", () => {
    const result = calculateWeeklyTrend(
      [
        {
          activityId: "a1",
          startedAt: new Date("2026-08-03T10:00:00Z"),
          endedAt: new Date("2026-08-03T11:00:00Z"),
        },
        {
          activityId: "a1",
          startedAt: new Date("2026-08-05T10:00:00Z"),
          endedAt: new Date("2026-08-05T10:30:00Z"),
        },
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.weekStart).toBe("2026-08-03");
    expect(result[0]?.activeSeconds).toBe(5400);
  });

  it("разделяет разные недели и сортирует по возрастанию", () => {
    const result = calculateWeeklyTrend(
      [
        {
          activityId: "a1",
          startedAt: new Date("2026-08-10T10:00:00Z"),
          endedAt: new Date("2026-08-10T11:00:00Z"),
        },
        {
          activityId: "a1",
          startedAt: new Date("2026-08-03T10:00:00Z"),
          endedAt: new Date("2026-08-03T11:00:00Z"),
        },
      ],
      [],
    );

    expect(result.map((point) => point.weekStart)).toEqual(["2026-08-03", "2026-08-10"]);
  });

  it("не создаёт точку недели для одной лишь открытой сессии", () => {
    // Неделя с нулём выглядела бы как «работали и намерили ноль». Пустой
    // результат честнее: измеренного времени в этой неделе пока нет (§7.4).
    const result = calculateWeeklyTrend(
      [{ activityId: "a1", startedAt: new Date("2026-08-03T10:00:00Z"), endedAt: null }],
      [],
    );

    expect(result).toEqual([]);
  });

  it("не добавляет время открытой сессии к неделе с закрытыми", () => {
    const result = calculateWeeklyTrend(
      [
        {
          activityId: "a1",
          startedAt: new Date("2026-08-03T10:00:00Z"),
          endedAt: new Date("2026-08-03T11:00:00Z"),
        },
        { activityId: "a1", startedAt: new Date("2026-08-04T10:00:00Z"), endedAt: null },
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.activeSeconds).toBe(3600);
  });

  it("считает завершения по неделям", () => {
    const result = calculateWeeklyTrend(
      [],
      [new Date("2026-08-04T10:00:00Z"), new Date("2026-08-06T10:00:00Z")],
    );

    expect(result[0]?.completedCount).toBe(2);
  });

  it("возвращает пустой список без данных", () => {
    expect(calculateWeeklyTrend([], [])).toEqual([]);
  });
});
