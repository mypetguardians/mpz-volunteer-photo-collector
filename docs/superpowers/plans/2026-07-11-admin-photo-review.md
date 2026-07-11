# Admin Photo Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a private MPZ operator screen for reviewing uploaded volunteer photos and marking promotion selections.

**Architecture:** Add server-only admin helpers for Supabase reads, signed preview URLs, and selection updates. Add authenticated admin API routes and a client admin page that stores the operator token in session storage.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Supabase REST and Storage APIs, Vitest.

## Global Constraints

- Public `/photo-upload` behavior must not change.
- Admin APIs must reject requests without the exact `MPZ_ADMIN_TOKEN`.
- Supabase admin key must stay server-only.
- Storage bucket remains private.

---

### Task 1: Admin Supabase Service

**Files:**
- Create: `lib/photo-admin/admin-auth.ts`
- Create: `lib/photo-admin/supabase-admin-service.ts`

**Interfaces:**
- Produces: `assertAdminRequest(request: Request): NextResponse | null`
- Produces: `listAdminSubmissions(): Promise<AdminSubmission[]>`
- Produces: `setPhotoSelection(input: SetPhotoSelectionInput): Promise<void>`

- [ ] Add token validation that compares `x-admin-token` with `MPZ_ADMIN_TOKEN`.
- [ ] Add server-only Supabase config using `SUPABASE_ADMIN_KEY` or `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] Fetch recent completed submissions and their original files.
- [ ] Create one-hour signed URLs for each private Storage object.
- [ ] Patch selection state on `photo_files`.

### Task 2: Admin API Routes

**Files:**
- Create: `app/api/admin/photo-submissions/route.ts`
- Create: `app/api/admin/photo-files/selection/route.ts`

**Interfaces:**
- Consumes: `assertAdminRequest`
- Consumes: `listAdminSubmissions`
- Consumes: `setPhotoSelection`

- [ ] Add `GET /api/admin/photo-submissions`.
- [ ] Add `POST /api/admin/photo-files/selection`.
- [ ] Return Korean operator-facing errors without leaking secrets.

### Task 3: Admin UI

**Files:**
- Create: `app/admin/photos/page.tsx`
- Create: `app/admin/photos/photo-admin-client.tsx`

**Interfaces:**
- Consumes: `GET /api/admin/photo-submissions`
- Consumes: `POST /api/admin/photo-files/selection`

- [ ] Add token entry screen.
- [ ] Render submission cards and photo grids.
- [ ] Add selected/unselected toggle buttons.
- [ ] Refresh selected state optimistically after successful API calls.

### Task 4: Verification

**Files:**
- Create: `tests/photo-admin/admin-api.test.ts`
- Modify: `.env.example`

- [ ] Test unauthorized admin requests.
- [ ] Test list route grouping and signed URL output.
- [ ] Test selection route update payload.
- [ ] Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.
