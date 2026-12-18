import { describe, expect, it } from "vitest";
import { executiveMetrics } from "../src/reports/executiveFailures.js";
import { sanitizePdfText } from "../src/reports/pdfText.js";

describe("executiveMetrics", () => {
  it("reports 12 evaluated, 11 passed, 1 failed with zero static findings", () => {
    const criteriaTable = Array.from({ length: 12 }, (_, index) => ({
      id: `C${index + 1}`,
      criterion: `Requisito ${index + 1}`,
      status: index === 10 ? "no cumple" : "cumple",
    }));
    expect(executiveMetrics({ findings: [], criteriaTable })).toEqual({
      evaluated: 12,
      passed: 11,
      failed: 1,
    });
  });
});

describe("sanitizePdfText", () => {
  it("maps Unicode punctuation to ASCII", () => {
    expect(sanitizePdfText("README.md — C11")).toBe("README.md - C11");
    expect(sanitizePdfText("A → B")).toBe("A -> B");
    expect(sanitizePdfText("README.md — C11")).not.toContain("?");
    expect(sanitizePdfText("A → B")).not.toContain("?");
  });
});