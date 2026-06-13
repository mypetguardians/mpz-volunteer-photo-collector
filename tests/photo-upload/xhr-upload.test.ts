import { afterEach, describe, expect, it, vi } from "vitest";

import { postJsonWithUploadProgress } from "@/lib/photo-upload/xhr-upload";

type Handler = ((event: ProgressEvent) => void) | null;

class FakeXmlHttpRequest {
  static nextStatus = 200;
  static nextResponse = JSON.stringify({ ok: true, value: "saved" });
  static networkError = false;
  static lastInstance: FakeXmlHttpRequest | undefined;

  method = "";
  url = "";
  body = "";
  status = 0;
  responseText = "";
  headers: Record<string, string> = {};
  onerror: Handler = null;
  onload: Handler = null;
  upload = { onprogress: null as Handler };

  constructor() {
    FakeXmlHttpRequest.lastInstance = this;
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send(body: string) {
    this.body = body;
    this.upload.onprogress?.({
      lengthComputable: true,
      loaded: 50,
      total: 100,
    } as ProgressEvent);
    this.upload.onprogress?.({
      lengthComputable: true,
      loaded: 100,
      total: 100,
    } as ProgressEvent);

    if (FakeXmlHttpRequest.networkError) {
      this.onerror?.(new ProgressEvent("error"));
      return;
    }

    this.status = FakeXmlHttpRequest.nextStatus;
    this.responseText = FakeXmlHttpRequest.nextResponse;
    this.onload?.(new ProgressEvent("load"));
  }
}

describe("postJsonWithUploadProgress", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeXmlHttpRequest.nextStatus = 200;
    FakeXmlHttpRequest.nextResponse = JSON.stringify({
      ok: true,
      value: "saved",
    });
    FakeXmlHttpRequest.networkError = false;
    FakeXmlHttpRequest.lastInstance = undefined;
  });

  it("posts JSON and reports upload bytes", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXmlHttpRequest);
    const progress: Array<[number, number]> = [];

    const result = await postJsonWithUploadProgress<{ value: string }>(
      "/api/photo-upload/upload",
      { base64: "abc" },
      ({ loaded, total }) => progress.push([loaded, total]),
    );

    expect(result).toEqual({ ok: true, value: "saved" });
    expect(progress).toEqual([
      [50, 100],
      [100, 100],
    ]);
    expect(FakeXmlHttpRequest.lastInstance).toMatchObject({
      method: "POST",
      url: "/api/photo-upload/upload",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ base64: "abc" }),
    });
  });

  it("uses the API error message when the response is unsuccessful", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXmlHttpRequest);
    FakeXmlHttpRequest.nextStatus = 500;
    FakeXmlHttpRequest.nextResponse = JSON.stringify({
      ok: false,
      error: "저장 실패",
    });

    await expect(
      postJsonWithUploadProgress("/api/photo-upload/upload", {}),
    ).rejects.toThrow("저장 실패");
  });

  it("reports a useful error when the network request fails", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXmlHttpRequest);
    FakeXmlHttpRequest.networkError = true;

    await expect(
      postJsonWithUploadProgress("/api/photo-upload/upload", {}),
    ).rejects.toThrow("네트워크 연결을 확인해 주세요.");
  });
});
