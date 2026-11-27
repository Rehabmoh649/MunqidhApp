/*
# Allow anonymous profile creation for Munqidh

The Munqidh app has no sign-in: patients create profiles directly, so every
request runs as the `anon` role. The previous migration only granted INSERT to
`authenticated`, so profile creation failed with 42501 permission denied.

1. Changes
- `munqidh_profiles.user_id` becomes nullable: anonymous visitors have no
  auth.uid(), so their rows are created with no owning account. Signed-in
  creation still defaults user_id to auth.uid().
- New RLS policies for `anon` on munqidh_profiles:
  - INSERT: only when the caller is anonymous AND the row has no owner.
  - UPDATE: identity fields of ownerless (anon-created) rows, matched by
    munqidh_id in the client. Rows owned by a signed-in user are untouched.
  - SELECT: already public by design (emergency QR read).
- Grants: INSERT (identity columns only) and UPDATE (identity columns only)
  to `anon`. Clinical fields stay writable exclusively through the
  verified-physician function, unchanged.

2. Security notes
- Anon-created profiles have no owner; anyone knowing the pass ID can edit
  their identity fields. This matches the app's current no-sign-in flow and
  the column grant keeps clinical fields function-only.
- Signed-in users keep full owner-scoped control of their own rows.
*/
ALTER TABLE munqidh_profiles ALTER COLUMN user_id DROP NOT NULL;

DROP POLICY IF EXISTS "munqidh_profiles_insert_anon" ON munqidh_profiles;
CREATE POLICY "munqidh_profiles_insert_anon" ON munqidh_profiles FOR INSERT
TO anon
WITH CHECK (auth.uid() IS NULL AND user_id IS NULL);

DROP POLICY IF EXISTS "munqidh_profiles_update_anon" ON munqidh_profiles;
CREATE POLICY "munqidh_profiles_update_anon" ON munqidh_profiles FOR UPDATE
TO anon
USING (auth.uid() IS NULL AND user_id IS NULL)
WITH CHECK (auth.uid() IS NULL AND user_id IS NULL);

GRANT INSERT (full_name, national_id, date_of_birth) ON munqidh_profiles TO anon;
GRANT UPDATE (full_name, national_id, date_of_birth) ON munqidh_profiles TO anon;
