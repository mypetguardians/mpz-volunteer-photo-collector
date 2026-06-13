# 업로드 정보 자동 기억 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 보호센터명, 촬영자 이름, 봉사단체명을 기기 브라우저에 저장하고 다음 업로드에서 자동 복원한다.

**Architecture:** 저장소 접근은 `lib/photo-upload/preferences.ts`에 격리하고 모든 오류를 내부에서 무시한다. `UploadForm`은 마운트 후 저장값을 읽고 세 입력 필드의 `value`, `onChange`, `onBlur`를 관리하며 기존 `FormData` 제출 계약을 유지한다.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, Testing Library, browser `localStorage`

---

### Task 1: 안전한 입력값 저장소

**Files:**
- Create: `lib/photo-upload/preferences.ts`
- Create: `tests/photo-upload/preferences.test.ts`

- [ ] **Step 1: 저장·복원·삭제·오류 무시 동작의 실패 테스트 작성**

```ts
import {
  loadUploadPreferences,
  saveUploadPreference,
} from "@/lib/photo-upload/preferences";

it("loads only string preferences", () => {
  localStorage.setItem(
    "mpz:photo-upload:preferences",
    JSON.stringify({
      shelterName: "행복보호소",
      photographerName: "김보미",
      organizationName: "함께봉사단",
    }),
  );
  expect(loadUploadPreferences()).toEqual({
    shelterName: "행복보호소",
    photographerName: "김보미",
    organizationName: "함께봉사단",
  });
});

it("updates a preference and removes an empty optional value", () => {
  saveUploadPreference("organizationName", "함께봉사단");
  saveUploadPreference("organizationName", "");
  expect(loadUploadPreferences().organizationName).toBe("");
});

it("returns empty values when storage access throws", () => {
  const storage = {
    getItem() {
      throw new Error("blocked");
    },
  } as Storage;
  expect(loadUploadPreferences(storage)).toEqual({
    shelterName: "",
    photographerName: "",
    organizationName: "",
  });
});
```

- [ ] **Step 2: 테스트를 실행해 모듈 부재로 실패하는지 확인**

Run: `npm test -- tests/photo-upload/preferences.test.ts`

Expected: FAIL because `@/lib/photo-upload/preferences` does not exist.

- [ ] **Step 3: 최소 저장소 유틸리티 구현**

```ts
export type UploadPreferences = {
  shelterName: string;
  photographerName: string;
  organizationName: string;
};

export function loadUploadPreferences(storage = window.localStorage) {
  // JSON을 안전하게 읽고 세 문자열만 반환한다.
}

export function saveUploadPreference(
  key: keyof UploadPreferences,
  value: string,
  storage = window.localStorage,
) {
  // 기존 값을 읽어 한 필드만 갱신하고 빈 값은 빈 문자열로 저장한다.
}
```

- [ ] **Step 4: 유틸리티 테스트 통과 확인**

Run: `npm test -- tests/photo-upload/preferences.test.ts`

Expected: PASS.

### Task 2: 업로드 폼 자동 복원 및 저장

**Files:**
- Modify: `app/photo-upload/upload-form.tsx`
- Modify: `tests/photo-upload/upload-form.test.tsx`
- Modify: `tests/setup.ts`

- [ ] **Step 1: 세 입력값 복원과 blur 저장의 실패 테스트 작성**

```tsx
it("restores the remembered upload information", async () => {
  localStorage.setItem(
    "mpz:photo-upload:preferences",
    JSON.stringify({
      shelterName: "행복보호소",
      photographerName: "김보미",
      organizationName: "함께봉사단",
    }),
  );
  render(<UploadForm />);
  expect(await screen.findByLabelText("보호센터명")).toHaveValue("행복보호소");
  expect(screen.getByLabelText("촬영자 이름")).toHaveValue("김보미");
  expect(screen.getByLabelText("봉사단체명")).toHaveValue("함께봉사단");
});

it("remembers edited upload information after leaving each field", () => {
  render(<UploadForm />);
  const shelter = screen.getByLabelText("보호센터명");
  fireEvent.change(shelter, { target: { value: "새보호소" } });
  fireEvent.blur(shelter);
  expect(JSON.parse(localStorage.getItem("mpz:photo-upload:preferences")!))
    .toMatchObject({ shelterName: "새보호소" });
});
```

`tests/setup.ts`의 `afterEach`에서 `localStorage.clear()`를 호출해 테스트 간 저장값을 격리한다.

- [ ] **Step 2: 테스트를 실행해 자동 복원 부재로 실패하는지 확인**

Run: `npm test -- tests/photo-upload/upload-form.test.tsx`

Expected: FAIL because the three inputs remain empty and blur does not persist values.

- [ ] **Step 3: 폼에 제어 상태와 저장 이벤트 연결**

```tsx
const [preferences, setPreferences] = useState<UploadPreferences>({
  shelterName: "",
  photographerName: "",
  organizationName: "",
});

useEffect(() => {
  setPreferences(loadUploadPreferences());
}, []);

function updatePreference(key: keyof UploadPreferences, value: string) {
  setPreferences((current) => ({ ...current, [key]: value }));
}
```

각 입력에 기존 `name`을 유지하며 `value`, `onChange`, `onBlur`를 추가한다. `onBlur`에서는 해당 필드의 현재 값을 `saveUploadPreference`로 저장한다.

- [ ] **Step 4: 폼 테스트 통과 확인**

Run: `npm test -- tests/photo-upload/upload-form.test.tsx`

Expected: PASS.

### Task 3: 전체 검증

**Files:**
- Verify only

- [ ] **Step 1: 전체 테스트 실행**

Run: `npm test`

Expected: all tests PASS.

- [ ] **Step 2: 정적 검사 실행**

Run: `npm run lint`

Expected: exit code 0.

Run: `npm run typecheck`

Expected: exit code 0.

- [ ] **Step 3: 프로덕션 빌드 실행**

Run: `npm run build`

Expected: Next.js production build completes successfully.

- [ ] **Step 4: 로컬 브라우저에서 복원 흐름 확인**

Run: `npm run dev`

Verify: 세 항목 입력 후 포커스를 이동하고 새로고침했을 때 세 값만 복원되며 동물 이름과 동물 소개는 비어 있다.
