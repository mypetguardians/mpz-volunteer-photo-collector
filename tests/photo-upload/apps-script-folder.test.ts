import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("Apps Script Drive folder structure", () => {
  it("creates date, shelter, animal, then photographer folders", () => {
    const source = readFileSync(
      join(process.cwd(), "apps-script", "Code.gs"),
      "utf8",
    );

    const dateFolder = source.indexOf(
      "var dateFolder = getOrCreateFolder_(root, date);",
    );
    const shelterFolder = source.indexOf("var shelter = getOrCreateFolder_(");
    const animalFolder = source.indexOf(
      "var animal = getOrCreateFolder_(shelter",
    );
    const submissionFolder = source.indexOf(
      "var submissionFolder = getOrCreateFolder_(\n      animal,\n      safeSegment_(payload.photographerName)",
    );

    expect(dateFolder).toBeGreaterThan(-1);
    expect(shelterFolder).toBeGreaterThan(dateFolder);
    expect(
      source.slice(shelterFolder, animalFolder),
    ).toContain("dateFolder");
    expect(animalFolder).toBeGreaterThan(shelterFolder);
    expect(submissionFolder).toBeGreaterThan(animalFolder);
  });

  it("does not serialize individual image writes with the script lock", () => {
    const source = readFileSync(
      join(process.cwd(), "apps-script", "Code.gs"),
      "utf8",
    );
    const uploadStart = source.indexOf("function uploadImage_(payload)");
    const uploadEnd = source.indexOf(
      "function completeSubmission_(payload)",
    );
    const uploadSource = source.slice(uploadStart, uploadEnd);

    expect(uploadStart).toBeGreaterThan(-1);
    expect(uploadEnd).toBeGreaterThan(uploadStart);
    expect(uploadSource).not.toContain("withScriptLock_");
    expect(uploadSource).toContain("folder.createFile(blob)");
  });

  it("keeps a future watermark folder but signs only the original folder", () => {
    const source = readFileSync(
      join(process.cwd(), "apps-script", "Code.gs"),
      "utf8",
    );
    const sessionStart = source.indexOf("var session = {");
    const sessionEnd = source.indexOf(
      "return {\n      ok: true,\n      uploadSession:",
      sessionStart,
    );
    const sessionSource = source.slice(sessionStart, sessionEnd);

    expect(source).toContain(
      'getOrCreateFolder_(submissionFolder, "watermarked")',
    );
    expect(sessionSource).toContain("originalFolderId: original.getId()");
    expect(sessionSource).not.toContain("watermarkedFolderId");
  });

  it("accepts and verifies original images only", () => {
    const source = readFileSync(
      join(process.cwd(), "apps-script", "Code.gs"),
      "utf8",
    );
    const assertionStart = source.indexOf(
      "function assertAllFilesPresent_(session)",
    );
    const assertionEnd = source.indexOf("function ensureHeaders_(sheet)");
    const assertionSource = source.slice(assertionStart, assertionEnd);

    expect(source).toContain("function indexFilesByDescription_(folder)");
    expect(assertionStart).toBeGreaterThan(-1);
    expect(assertionEnd).toBeGreaterThan(assertionStart);
    const uploadStart = source.indexOf("function uploadImage_(payload)");
    const uploadEnd = source.indexOf(
      "function completeSubmission_(payload)",
    );
    const uploadSource = source.slice(uploadStart, uploadEnd);

    expect(uploadSource).toContain('payload.variant !== "original"');
    expect(uploadSource).not.toContain('"watermarked"');
    expect(assertionSource.match(/indexFilesByDescription_/g)).toHaveLength(1);
    expect(assertionSource).not.toContain("findFileByDescription_");
    expect(assertionSource).not.toContain("watermarkedFolderId");
    expect(assertionSource).toContain(
      'operationMarker_(session.submissionId, index, "original")',
    );
  });
});
