import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildProposalContent, testFilePath } from "../src/developer/patchBuilders.js";
import { applyProposalFiles, isTodoOnlyLine, writeFallbackNote } from "../src/developer/patches.js";

const directories = [];

afterEach(async () => {
  while (directories.length > 0) {
    await fs.rm(directories.pop(), { recursive: true, force: true });
  }
});

async function workspace() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orquestador-patch-"));
  directories.push(directory);
  return directory;
}

describe("patch builders", () => {
  it("builds a test file proposal and ignores an unsafe path", () => {
    const built = buildProposalContent({
      path: "src/Widget.js",
      kind: "MISSING_TEST",
      detail: "No hay una prueba automatizada correspondiente.",
    });
    expect(testFilePath("src/Widget.js")).toBe("src/Widget.test.js");
    expect(built.title).toBe("Añadir prueba para src/Widget.js");
    expect(built.patch).toContain("src/Widget.test.js");
    expect(buildProposalContent({ path: "../secret.js", kind: "MISSING_TEST", detail: "x" })).toBeNull();
    expect(buildProposalContent({ path: "src/Widget.js", kind: "OTHER", detail: "x" })).toBeNull();
  });

  it("names the unfinished-work cleanup without reading the repository", () => {
    const built = buildProposalContent({
      path: "src/Widget.js",
      kind: "TODOS",
      detail: "Contiene 1 líneas con marcadores.",
    });
    expect(built.title).toContain("src/Widget.js");
    expect(built.description).toContain("líneas que solo contienen");
    expect(built.patch.startsWith("# src/Widget.js")).toBe(true);
  });
});

describe("patch application", () => {
  it("writes a missing test once and refuses a path outside the clone", async () => {
    const directory = await workspace();
    const proposal = {
      id: "11111111-1111-4111-8111-111111111111",
      path: "src/Widget.js",
      kind: "MISSING_TEST",
      title: "Añadir prueba",
      description: "Falta la prueba.",
    };
    expect(await applyProposalFiles(directory, proposal)).toEqual(["src/Widget.test.js"]);
    const source = await fs.readFile(path.join(directory, "src", "Widget.test.js"), "utf8");
    expect(source).toContain("pending");
    expect(await applyProposalFiles(directory, proposal)).toEqual([]);
    await expect(applyProposalFiles(directory, { ...proposal, path: "../outside.js" })).rejects.toMatchObject({
      code: "invalid_path",
    });
  });

  it("removes marker-only lines and keeps code that shares the line", async () => {
    const directory = await workspace();
    await fs.mkdir(path.join(directory, "src"));
    const marker = `${"TO"}${"DO"}`;
    await fs.writeFile(
      path.join(directory, "src", "Widget.js"),
      `const value = 1;\n// ${marker}: remove me\nconst keep = value;\nconst labeled = 1; // ${marker}: keep this line\n`,
    );
    const changed = await applyProposalFiles(directory, {
      id: "22222222-2222-4222-8222-222222222222",
      path: "src/Widget.js",
      kind: "TODOS",
      title: "Limpiar marcadores",
      description: "Quitar líneas sueltas.",
    });
    expect(changed).toEqual(["src/Widget.js"]);
    const source = await fs.readFile(path.join(directory, "src", "Widget.js"), "utf8");
    expect(source).toContain("const value = 1;");
    expect(source).toContain("keep this line");
    expect(source).not.toContain("remove me");
    expect(isTodoOnlyLine(`// ${marker}: remove me`)).toBe(true);
    expect(isTodoOnlyLine(`const labeled = 1; // ${marker}: keep`)).toBe(false);
  });

  it("appends an ignore rule and writes a fallback note", async () => {
    const directory = await workspace();
    await fs.writeFile(path.join(directory, ".gitignore"), "node_modules\n");
    const ignored = await applyProposalFiles(directory, {
      id: "33333333-3333-4333-8333-333333333333",
      path: "secrets.yml",
      kind: "EXPOSED_CONFIG",
      title: "Ignorar secrets.yml",
      description: "El nombre parece configuración expuesta.",
    });
    expect(ignored).toEqual([".gitignore"]);
    const gitignore = await fs.readFile(path.join(directory, ".gitignore"), "utf8");
    expect(gitignore).toContain("secrets.yml");
    expect(await applyProposalFiles(directory, {
      id: "33333333-3333-4333-8333-333333333333",
      path: "secrets.yml",
      kind: "EXPOSED_CONFIG",
      title: "Ignorar secrets.yml",
      description: "El nombre parece configuración expuesta.",
    })).toEqual([]);

    const note = await writeFallbackNote(directory, {
      id: "44444444-4444-4444-8444-444444444444",
      title: "Nota local",
      description: "Sin token.",
    });
    expect(note[0].startsWith("reviews/proposal-")).toBe(true);
    const body = await fs.readFile(path.join(directory, note[0]), "utf8");
    expect(body).toContain("Sin token.");
  });
});
