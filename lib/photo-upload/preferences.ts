export const UPLOAD_PREFERENCES_KEY =
  "mpz:photo-upload:preferences";

export type UploadPreferences = {
  shelterName: string;
  photographerName: string;
  organizationName: string;
  volunteerPhoneLast4: string;
};

const EMPTY_PREFERENCES: UploadPreferences = {
  shelterName: "",
  photographerName: "",
  organizationName: "",
  volunteerPhoneLast4: "",
};

function resolveStorage(storage?: Storage): Storage {
  return storage ?? window.localStorage;
}

export function loadUploadPreferences(
  storage?: Storage,
): UploadPreferences {
  try {
    const saved = resolveStorage(storage).getItem(UPLOAD_PREFERENCES_KEY);
    if (!saved) return { ...EMPTY_PREFERENCES };

    const parsed = JSON.parse(saved) as Record<string, unknown>;
    return {
      shelterName:
        typeof parsed.shelterName === "string" ? parsed.shelterName : "",
      photographerName:
        typeof parsed.photographerName === "string"
          ? parsed.photographerName
          : "",
      organizationName:
        typeof parsed.organizationName === "string"
          ? parsed.organizationName
          : "",
      volunteerPhoneLast4:
        typeof parsed.volunteerPhoneLast4 === "string"
          ? parsed.volunteerPhoneLast4
          : "",
    };
  } catch {
    return { ...EMPTY_PREFERENCES };
  }
}

export function saveUploadPreference(
  key: keyof UploadPreferences,
  value: string,
  storage?: Storage,
): void {
  try {
    const target = resolveStorage(storage);
    const preferences = loadUploadPreferences(target);
    preferences[key] = value;
    target.setItem(UPLOAD_PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // Remembering values is optional and must never block an upload.
  }
}
