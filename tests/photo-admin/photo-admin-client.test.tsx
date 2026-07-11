import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PhotoAdminClient } from "@/app/admin/photos/photo-admin-client";

const token = "admin-token";

const submissions = [
  {
    id: "submission-1",
    createdAt: "2026-07-12T01:00:00.000Z",
    completedAt: "2026-07-12T01:10:00.000Z",
    shelterName: "서울시립 동물복지 지원센터",
    animalName: "마롱",
    animalDescription: "사람을 좋아해요.",
    photographerName: "유가희",
    organizationName: "MPZ 봉사단",
    volunteerPhoneLast4: "1234",
    photoCount: 2,
    photos: [
      {
        id: "photo-1",
        photoIndex: 0,
        signedUrl: "https://example.com/marong-1.jpg",
        originalFileName: "marong-1.jpg",
        byteSize: 1024,
        selectedForPromotion: false,
        watermarkStatus: "pending",
      },
      {
        id: "photo-2",
        photoIndex: 1,
        signedUrl: "https://example.com/marong-2.jpg",
        originalFileName: "marong-2.jpg",
        byteSize: 2048,
        selectedForPromotion: true,
        watermarkStatus: "requested",
      },
    ],
  },
  {
    id: "submission-2",
    createdAt: "2026-07-12T02:00:00.000Z",
    completedAt: "2026-07-12T02:05:00.000Z",
    shelterName: "서울시립 동물복지 지원센터",
    animalName: "초코",
    animalDescription: "",
    photographerName: "김보미",
    organizationName: "",
    volunteerPhoneLast4: "5678",
    photoCount: 1,
    photos: [
      {
        id: "photo-3",
        photoIndex: 0,
        signedUrl: "https://example.com/choco-1.jpg",
        originalFileName: "choco-1.jpg",
        byteSize: 3 * 1024 * 1024,
        selectedForPromotion: false,
        watermarkStatus: "pending",
      },
    ],
  },
  {
    id: "submission-3",
    createdAt: "2026-07-11T02:00:00.000Z",
    completedAt: "2026-07-11T02:05:00.000Z",
    shelterName: "행복보호소",
    animalName: "콩이",
    animalDescription: "",
    photographerName: "이가희",
    organizationName: "",
    volunteerPhoneLast4: "9999",
    photoCount: 1,
    photos: [
      {
        id: "photo-4",
        photoIndex: 0,
        signedUrl: "https://example.com/kongi-1.jpg",
        originalFileName: "kongi-1.jpg",
        byteSize: 4096,
        selectedForPromotion: true,
        watermarkStatus: "completed",
      },
    ],
  },
];

function setupFetch() {
  const fetchMock = vi.fn(async (url: string | URL | Request) => {
    if (String(url).includes("/api/admin/photo-submissions")) {
      return Response.json({ ok: true, submissions });
    }

    return Response.json({ ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderLoadedAdmin() {
  sessionStorage.setItem("mpz-admin-token", token);
  setupFetch();
  render(<PhotoAdminClient />);
  await screen.findByText("마롱");
}

describe("PhotoAdminClient", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it("groups submissions by upload date and shelter", async () => {
    await renderLoadedAdmin();

    expect(
      screen.getByRole("heading", { name: "2026년 7월 12일" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "2026년 7월 11일" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", {
        name: "서울시립 동물복지 지원센터",
      }),
    ).toHaveLength(1);
    expect(
      screen.getByRole("heading", { name: "행복보호소" }),
    ).toBeInTheDocument();
  });

  it("filters submissions by shelter, animal, and photographer text", async () => {
    await renderLoadedAdmin();

    fireEvent.change(screen.getByLabelText("관리자 사진 검색"), {
      target: { value: "김보미" },
    });

    expect(screen.getByText("초코")).toBeInTheDocument();
    expect(screen.queryByText("마롱")).not.toBeInTheDocument();
    expect(screen.queryByText("콩이")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("관리자 사진 검색"), {
      target: { value: "행복보호소" },
    });

    expect(screen.getByText("콩이")).toBeInTheDocument();
    expect(screen.queryByText("초코")).not.toBeInTheDocument();
  });

  it("can show only submissions with selected photos", async () => {
    await renderLoadedAdmin();

    fireEvent.click(
      screen.getByRole("button", { name: "채택된 사진만 보기" }),
    );

    expect(screen.getByText("마롱")).toBeInTheDocument();
    expect(screen.getByText("콩이")).toBeInTheDocument();
    expect(screen.queryByText("초코")).not.toBeInTheDocument();
  });

  it("opens a large photo viewer with navigation, download, and selection", async () => {
    const fetchMock = setupFetch();
    sessionStorage.setItem("mpz-admin-token", token);
    render(<PhotoAdminClient />);
    await screen.findByText("마롱");

    fireEvent.click(screen.getByRole("button", { name: "marong-1.jpg 크게 보기" }));

    const dialog = screen.getByRole("dialog", {
      name: "사진 크게 보기",
    });
    expect(
      within(dialog).getByAltText("마롱 1번째 사진 크게 보기"),
    ).toHaveAttribute("src", "https://example.com/marong-1.jpg");
    expect(
      within(dialog).getByRole("link", { name: "원본 다운로드" }),
    ).toHaveAttribute("href", "https://example.com/marong-1.jpg");

    fireEvent.click(within(dialog).getByRole("button", { name: "다음 사진" }));
    expect(
      within(dialog).getByAltText("마롱 2번째 사진 크게 보기"),
    ).toHaveAttribute("src", "https://example.com/marong-2.jpg");

    fireEvent.click(within(dialog).getByRole("button", { name: "채택 해제" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/photo-files/selection",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ photoFileId: "photo-2", selected: false }),
        }),
      );
    });
  });
});
