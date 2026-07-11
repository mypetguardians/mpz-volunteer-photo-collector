import { beforeEach, describe, expect, it } from "vitest";

import {
  loadUploadPreferences,
  saveUploadPreference,
} from "@/lib/photo-upload/preferences";

describe("upload preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("loads remembered upload information", () => {
    window.localStorage.setItem(
      "mpz:photo-upload:preferences",
      JSON.stringify({
        shelterName: "행복보호소",
        photographerName: "김보미",
        organizationName: "함께봉사단",
        volunteerPhoneLast4: "1234",
      }),
    );

    expect(loadUploadPreferences()).toEqual({
      shelterName: "행복보호소",
      photographerName: "김보미",
      organizationName: "함께봉사단",
      volunteerPhoneLast4: "1234",
    });
  });

  it("updates one remembered field without changing the others", () => {
    window.localStorage.setItem(
      "mpz:photo-upload:preferences",
      JSON.stringify({
        shelterName: "행복보호소",
        photographerName: "김보미",
        organizationName: "함께봉사단",
        volunteerPhoneLast4: "1234",
      }),
    );

    saveUploadPreference("shelterName", "새보호소");

    expect(loadUploadPreferences()).toEqual({
      shelterName: "새보호소",
      photographerName: "김보미",
      organizationName: "함께봉사단",
      volunteerPhoneLast4: "1234",
    });
  });

  it("clears a remembered optional organization name", () => {
    saveUploadPreference("organizationName", "함께봉사단");
    saveUploadPreference("organizationName", "");

    expect(loadUploadPreferences().organizationName).toBe("");
  });

  it("remembers and clears the optional phone suffix", () => {
    saveUploadPreference("volunteerPhoneLast4", "1234");
    expect(loadUploadPreferences().volunteerPhoneLast4).toBe("1234");

    saveUploadPreference("volunteerPhoneLast4", "");
    expect(loadUploadPreferences().volunteerPhoneLast4).toBe("");
  });

  it("falls back to empty values when storage access is blocked", () => {
    const blockedStorage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    } as unknown as Storage;

    expect(loadUploadPreferences(blockedStorage)).toEqual({
      shelterName: "",
      photographerName: "",
      organizationName: "",
      volunteerPhoneLast4: "",
    });
    expect(() =>
      saveUploadPreference("shelterName", "행복보호소", blockedStorage),
    ).not.toThrow();
  });

  it("ignores malformed or non-string stored values", () => {
    window.localStorage.setItem(
      "mpz:photo-upload:preferences",
      JSON.stringify({
        shelterName: 42,
        photographerName: null,
        organizationName: "함께봉사단",
        volunteerPhoneLast4: 1234,
      }),
    );

    expect(loadUploadPreferences()).toEqual({
      shelterName: "",
      photographerName: "",
      organizationName: "함께봉사단",
      volunteerPhoneLast4: "",
    });
  });
});
