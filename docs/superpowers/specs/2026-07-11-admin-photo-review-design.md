# Admin Photo Review Design

## Goal

Build a private operator screen where MPZ can review completed volunteer photo uploads and mark individual original photos as selected for promotion.

## Approach

Use a separate `/admin/photos` page and server-only admin API routes. The public upload flow remains unchanged. Admin APIs require an `MPZ_ADMIN_TOKEN` request header and a server-only Supabase admin key so private photo objects can be listed, signed for temporary preview, and updated.

## Scope

- Show recent completed submissions with shelter, animal, photographer, organization, uploaded time, description, and photo count.
- Show original photo previews through short-lived signed URLs.
- Let the operator toggle `photo_files.selected_for_promotion`.
- When a photo is selected, mark `watermark_status` as `requested`; when unselected, return it to `pending` unless it was already completed.
- Do not add volunteer login, feeds, or automatic watermark generation in this step.

## Security

The admin token is never exposed as a `NEXT_PUBLIC` value. The browser stores the typed token in `sessionStorage` for convenience. Server routes reject missing or incorrect tokens before calling Supabase.

## Testing

Add focused API tests for token rejection, signed URL shaping, and selection update payloads. Run the existing lint, typecheck, test, and build commands.
