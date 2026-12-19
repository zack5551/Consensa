import { describe, expect, it } from "vitest";
import { square, squares } from "@/lib/today-share";

describe("Today's five share line", () => {
  it("compares sides, not numbers", () => {
    expect(square(75, 62)).toBe("with");
    expect(square(20, 38)).toBe("with");
    expect(square(75, 38)).toBe("against");
  });
  it("leaves toss-ups and questions without a crowd open", () => {
    expect(square(50, 62)).toBe("open");
    expect(square(75, 50)).toBe("open");
    expect(square(75, null)).toBe("open");
  });
  it("builds the grid and counts calls on Canada's side", () => {
    expect(squares([{ you: 75, crowd: 62 }, { you: 30, crowd: 70 }, { you: 60, crowd: null }])).toEqual({ grid: "🟩🟪⬜", withCanada: 1 });
  });
});
