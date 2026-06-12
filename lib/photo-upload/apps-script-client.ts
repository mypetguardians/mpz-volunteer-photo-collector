type AppsScriptEnvelope<T> = T & {
  ok: boolean;
  error?: string;
};

export class AppsScriptError extends Error {
  constructor(message = "Google upload service request failed.") {
    super(message);
    this.name = "AppsScriptError";
  }
}

export async function callAppsScript<T>(
  action: string,
  payload: unknown,
): Promise<T> {
  const url = process.env.GOOGLE_APPS_SCRIPT_URL;
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
  if (!url || !secret) {
    throw new AppsScriptError("Google upload service is not configured.");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        version: 1,
        action,
        secret,
        payload,
      }),
      redirect: "follow",
      cache: "no-store",
    });
  } catch {
    throw new AppsScriptError();
  }

  if (!response.ok) {
    throw new AppsScriptError();
  }

  let result: AppsScriptEnvelope<T>;
  try {
    result = (await response.json()) as AppsScriptEnvelope<T>;
  } catch {
    throw new AppsScriptError();
  }

  if (!result.ok) {
    throw new AppsScriptError(result.error || undefined);
  }

  return result;
}
