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
    reviewStatus: "pending",
    photoCount: 2,
    photos: [
      {
        id: "photo-1",
        photoIndex: 0,
        signedUrl: "https://example.com/marong-1.jpg",
        thumbnailUrl: "https://example.com/marong-1-thumb.jpg",
        originalFileName: "marong-1.jpg",
        byteSize: 1024,
        selectedForPromotion: false,
        watermarkStatus: "pending",
      },
      {
        id: "photo-2",
        photoIndex: 1,
        signedUrl: "https://example.com/marong-2.jpg",
        thumbnailUrl: "https://example.com/marong-2-thumb.jpg",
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
    reviewStatus: "pending",
    photoCount: 3,
    photos: [
      {
        id: "photo-3",
        photoIndex: 0,
        signedUrl: "https://example.com/choco-1.jpg",
        thumbnailUrl: "https://example.com/choco-1-thumb.jpg",
        originalFileName: "choco-1.jpg",
        byteSize: 3 * 1024 * 1024,
        selectedForPromotion: false,
        watermarkStatus: "pending",
      },
      {
        id: "photo-5",
        photoIndex: 1,
        signedUrl: "https://example.com/choco-2.jpg",
        thumbnailUrl: "https://example.com/choco-2-thumb.jpg",
        originalFileName: "choco-2.jpg",
        byteSize: 2 * 1024 * 1024,
        selectedForPromotion: false,
        watermarkStatus: "pending",
      },
      {
        id: "photo-6",
        photoIndex: 2,
        signedUrl: "https://example.com/choco-3.jpg",
        thumbnailUrl: "https://example.com/choco-3-thumb.jpg",
        originalFileName: "choco-3.jpg",
        byteSize: 1024 * 1024,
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
    reviewStatus: "completed",
    photoCount: 1,
    photos: [
      {
        id: "photo-4",
        photoIndex: 0,
        signedUrl: "https://example.com/kongi-1.jpg",
        thumbnailUrl: "https://example.com/kongi-1-thumb.jpg",
        originalFileName: "kongi-1.jpg",
        byteSize: 4096,
        selectedForPromotion: true,
        watermarkStatus: "completed",
        watermarkedUrl: "https://example.com/kongi-1-watermarked.jpg",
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
  await screen.findByRole("heading", { name: "초코" });
  fireEvent.click(screen.getByRole("button", { name: "전체보기" }));
  await screen.findByRole("heading", { name: "마롱" });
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

  it("shows pending submissions first and can switch processing status", async () => {
    sessionStorage.setItem("mpz-admin-token", token);
    setupFetch();
    render(<PhotoAdminClient />);

    await screen.findByRole("heading", { name: "초코" });
    expect(screen.getByRole("heading", { name: "마롱" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "콩이" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "처리완료" }));

    expect(screen.getByRole("heading", { name: "콩이" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "마롱" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "초코" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "전체보기" }));

    expect(
      screen.getByRole("heading", { name: "초코" }),
    ).toBeInTheDocument();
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

  it("filters submissions with cascading shelter, animal, and photographer selects", async () => {
    await renderLoadedAdmin();

    expect(screen.queryByLabelText("관리자 사진 검색")).not.toBeInTheDocument();

    const shelterFilter = screen.getByLabelText("보호센터 필터");
    const animalFilter = screen.getByLabelText("동물 필터");
    const photographerFilter = screen.getByLabelText("촬영자 필터");

    expect(within(shelterFilter).getByRole("option", {
      name: "서울시립 동물복지 지원센터",
    })).toBeInTheDocument();
    expect(within(shelterFilter).getByRole("option", {
      name: "행복보호소",
    })).toBeInTheDocument();

    fireEvent.change(shelterFilter, {
      target: { value: "서울시립 동물복지 지원센터" },
    });

    expect(within(animalFilter).getByRole("option", {
      name: "마롱",
    })).toBeInTheDocument();
    expect(within(animalFilter).getByRole("option", {
      name: "초코",
    })).toBeInTheDocument();
    expect(within(animalFilter).queryByRole("option", {
      name: "콩이",
    })).not.toBeInTheDocument();
    expect(within(photographerFilter).getByRole("option", {
      name: "유가희",
    })).toBeInTheDocument();
    expect(within(photographerFilter).getByRole("option", {
      name: "김보미",
    })).toBeInTheDocument();

    fireEvent.change(animalFilter, { target: { value: "초코" } });
    expect(
      screen.getByRole("heading", { name: "초코" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "마롱" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "콩이" }),
    ).not.toBeInTheDocument();
    expect(within(photographerFilter).getByRole("option", {
      name: "김보미",
    })).toBeInTheDocument();
    expect(within(photographerFilter).queryByRole("option", {
      name: "유가희",
    })).not.toBeInTheDocument();

    fireEvent.change(shelterFilter, {
      target: { value: "행복보호소" },
    });

    expect(
      screen.getByRole("heading", { name: "콩이" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "마롱" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "초코" }),
    ).not.toBeInTheDocument();
    expect(animalFilter).toHaveValue("");
  });

  it("does not show a selected-only filter because selection immediately requests watermarking", async () => {
    await renderLoadedAdmin();

    expect(
      screen.queryByRole("button", { name: "채택된 사진만 보기" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "초코" }),
    ).toBeInTheDocument();
  });

  it("opens a large photo viewer with navigation, download, and selection", async () => {
    const fetchMock = setupFetch();
    sessionStorage.setItem("mpz-admin-token", token);
    render(<PhotoAdminClient />);
    await screen.findByRole("heading", { name: "초코" });
    fireEvent.click(screen.getByRole("button", { name: "전체보기" }));
    await screen.findByRole("heading", { name: "마롱" });

    expect(
      screen.getByAltText("마롱 1번째 사진"),
    ).toHaveAttribute("src", "https://example.com/marong-1-thumb.jpg");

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

    const previousButton = within(dialog).getByRole("button", {
      name: "이전 사진",
    });
    const nextButton = within(dialog).getByRole("button", {
      name: "다음 사진",
    });
    const selectButton = within(dialog).getByRole("button", {
      name: "채택하기",
    });
    expect(previousButton.compareDocumentPosition(selectButton)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(nextButton.compareDocumentPosition(selectButton)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    fireEvent.click(nextButton);
    expect(
      within(dialog).getByAltText("마롱 2번째 사진 크게 보기"),
    ).toHaveAttribute("src", "https://example.com/marong-2.jpg");
    expect(within(dialog).getByText(/2\s*\/\s*2/)).toBeInTheDocument();
    expect(nextButton).toBeDisabled();
    expect(
      within(dialog).queryByAltText("초코 1번째 사진 크게 보기"),
    ).not.toBeInTheDocument();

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

  it("keeps a partially selected submission pending after selecting one photo", async () => {
    setupFetch();
    sessionStorage.setItem("mpz-admin-token", token);
    render(<PhotoAdminClient />);
    await screen.findByRole("heading", { name: "초코" });

    fireEvent.click(screen.getByRole("button", { name: "choco-1.jpg 크게 보기" }));

    const dialog = screen.getByRole("dialog", {
      name: "사진 크게 보기",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "채택하기" }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "초코" }),
      ).toBeInTheDocument();
    });
    const updatedDialog = screen.getByRole("dialog", {
      name: "사진 크게 보기",
    });
    expect(
      within(updatedDialog).getByAltText("초코 1번째 사진 크게 보기"),
    ).toHaveAttribute("src", "https://example.com/choco-1.jpg");
  });

  it("moves a submission to completed only after the review completion button is clicked", async () => {
    const fetchMock = setupFetch();
    sessionStorage.setItem("mpz-admin-token", token);
    render(<PhotoAdminClient />);
    await screen.findByRole("heading", { name: "초코" });

    fireEvent.click(screen.getByRole("button", { name: "초코 업로드 처리완료" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "초코" }),
      ).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/photo-submissions/review-status",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          submissionId: "submission-2",
          reviewStatus: "completed",
        }),
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "처리완료" }));

    expect(
      await screen.findByRole("heading", { name: "초코" }),
    ).toBeInTheDocument();
  });

  it("shows watermarked photo links for completed watermarks", async () => {
    await renderLoadedAdmin();

    const watermarkedLink = screen.getByRole("link", {
      name: "워터마크본 보기",
    });

    expect(watermarkedLink).toHaveAttribute(
      "href",
      "https://example.com/kongi-1-watermarked.jpg",
    );
    expect(watermarkedLink).toHaveAttribute("target", "_blank");
  });

  it("allows completed submissions to regenerate watermarks", async () => {
    await renderLoadedAdmin();

    const regenerateButton = screen.getByRole("button", {
      name: "콩이 워터마크 다시 생성",
    });

    expect(regenerateButton).toBeEnabled();
  });

  it("shows generated watermarked links after review completion", async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("/api/admin/photo-submissions/review-status")) {
        return Response.json({
          ok: true,
          watermarkedPhotos: [
            {
              id: "photo-2",
              watermarkedUrl: "https://example.com/marong-2-watermarked.jpg",
            },
          ],
        });
      }

      if (String(url).includes("/api/admin/photo-submissions")) {
        return Response.json({ ok: true, submissions });
      }

      return Response.json({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    sessionStorage.setItem("mpz-admin-token", token);
    render(<PhotoAdminClient />);
    await screen.findByRole("heading", { name: "마롱" });

    fireEvent.click(screen.getByRole("button", { name: "마롱 업로드 처리완료" }));
    fireEvent.click(screen.getByRole("button", { name: "처리완료" }));

    await waitFor(() => {
      const links = screen.getAllByRole("link", {
        name: "워터마크본 보기",
      });

      expect(
        links.some(
          (link) =>
            link.getAttribute("href") ===
            "https://example.com/marong-2-watermarked.jpg",
        ),
      ).toBe(true);
    });
  });
});
