import { describe, expect, it } from "vitest";
import { max, mean, median, min, sum, summarize } from "./statistics.js";

describe("median", () => {
  it("берёт средний элемент нечётной выборки", () => {
    expect(median([3, 1, 2])).toBe(2);
  });

  it("усредняет два средних элемента чётной выборки", () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("не зависит от порядка входных данных", () => {
    expect(median([5, 1, 9, 3, 7])).toBe(median([9, 7, 5, 3, 1]));
  });

  it("не изменяет исходный массив", () => {
    const values = [3, 1, 2];

    median(values);

    expect(values).toEqual([3, 1, 2]);
  });

  it("устойчива к выбросу, в отличие от среднего", () => {
    const values = [60, 62, 58, 61, 3600];

    expect(median(values)).toBe(61);
    expect(mean(values)).toBeGreaterThan(700);
  });

  it("возвращает null для пустой выборки", () => {
    expect(median([])).toBeNull();
  });

  it("работает с одним значением", () => {
    expect(median([42])).toBe(42);
  });
});

describe("mean", () => {
  it("считает среднее", () => {
    expect(mean([2, 4, 6])).toBe(4);
  });

  it("возвращает null для пустой выборки, а не ноль", () => {
    expect(mean([])).toBeNull();
  });
});

describe("sum", () => {
  it("складывает значения", () => {
    expect(sum([1, 2, 3])).toBe(6);
  });

  it("даёт ноль для пустой выборки: сумма ничего равна нулю", () => {
    expect(sum([])).toBe(0);
  });
});

describe("min и max", () => {
  it("находят границы выборки", () => {
    expect(min([3, 1, 2])).toBe(1);
    expect(max([3, 1, 2])).toBe(3);
  });

  it("возвращают null для пустой выборки", () => {
    expect(min([])).toBeNull();
    expect(max([])).toBeNull();
  });
});

describe("summarize", () => {
  it("собирает полный набор статистик", () => {
    expect(summarize([10, 20, 30])).toEqual({
      count: 3,
      total: 60,
      mean: 20,
      median: 20,
      min: 10,
      max: 30,
    });
  });

  it("честно сообщает об отсутствии данных", () => {
    expect(summarize([])).toEqual({
      count: 0,
      total: 0,
      mean: null,
      median: null,
      min: null,
      max: null,
    });
  });
});
