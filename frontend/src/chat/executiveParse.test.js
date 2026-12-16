import { describe, expect, it } from "vitest";
import { criteriaRows, criteriaScore, qaDisplayScore } from "./executiveParse.js";

const table = [
  "## Informe ejecutivo",
  "Veredicto: pass",
  "### Requisitos",
  "| ID | Descripción | Estado |",
  "| --- | --- | --- |",
  "| C1 | README | cumple |",
  "| C2 | Node | cumple |",
  "| C3 | Mongo | cumple |",
  "| C4 | Proxy | cumple |",
  "| C5 | OAuth | cumple |",
  "| Nota | extra | cumple |",
  "### Pruebas",
  "Existen: a.test.js",
  "Faltan: ninguno",
].join("\n");

describe("executiveParse", () => {
  it("counts only C1 through C5 in compliance", () => {
    const messages = [{ agent: "COORDINATOR", content: table }];
    expect(criteriaRows(messages)).toHaveLength(5);
    expect(criteriaScore(messages)).toEqual({ passed: 5, total: 5, percent: 100 });
  });

  it("shows QA 100 when no tests are missing on pass", () => {
    const messages = [{ agent: "COORDINATOR", content: table }];
    expect(qaDisplayScore(messages, { score: 0 })).toBe(100);
  });
});