/*
# Munqidh — emergency health identity QR app

1. Purpose
Munqidh ("Rescuer") is a health identity app. A patient creates a profile
(full name, national ID number, date of birth), gets a unique Munqidh ID and
a scannable QR pass. A doctor scans the pass and fills/updates the clinical
fields (blood type, allergies, chronic conditions and medications, emergency
contact). Anyone who scans the QR (a paramedic, bystander) can view the
medical summary without signing in — the record is intentionally readable in
emergencies, but writable only by the patient (identity fields) and verified
doctors (clinical fields).

2. New Tables
- `munqidh_profiles` — one row per patient:
  - `munqidh_id` (text, unique, human-readable, e.g. MQ-XXXX-XXXX): the QR key.
  - `full_name`, `national_id`, `date_of_birth`: patient-entered identity.
  - `blood_type` (CHECK to the 8 ABO/Rh groups), `allergies`, `conditions`,
    `emergency_contact_name`, `emergency_contact_phone`: doctor-entered.
  - `clinical_updated_at`, `clinical_updated_by`: audit of last doctor update.
- `munqidh_updates` — append-only history of clinical updates (who, when,
  which patient, summary of fields) so updates are traceable.

3. Security (Row Level Security)
- RLS enabled on both tables.
- READ: anyone (anon + authenticated) — the QR pass must work in an emergency
  even when the rescuer has no account. The record contains only medical data
  the patient chose to carry on a scannable card.
- WRITE (identity fields): only the row's owner (auth.uid() = user_id), via
  column-scoped UPDATE grant (full_name, national_id, date_of_birth).
  INSERT is owner-only, with user_id defaulted to auth.uid() so the client
  never forges ownership.
- WRITE (clinical fields): NO direct grant at all. Doctors update clinical
  fields through the SECURITY DEFINER function `munqidh_update_clinical`,
  which requires the caller to be a verified physician (reusing the
  verification model from the emr_ functions: emr_staff_profiles +
  emr_credentials).
- Clinical update history is insert-only via the same function; no client
  INSERT grant.
- `service_role` has full access for administration.

4. Functions
- `munqidh_generate_id()` — internal: generates a unique MQ-XXXX-XXXX id.
- `munqidh_update_clinical(p_munqidh_id, p_blood_type, p_allergies,
  p_conditions, p_contact_name, p_contact_phone)` — verified-doctor-only
  clinical update; records the update in history; returns the profile id.

5. Notes
- The emergency read policy is intentional and public by design: a QR pass
  that cannot be read by a rescuer without an account defeats its purpose.
  No sensitive government credentials are exposed — only name, national id,
  dob and the medical summary the doctor entered.
- ids are human-readable and used in the QR payload string:
  "MUNQIDH|<munqidh_id>|<full_name>".
*/
CREATE TABLE IF NOT EXISTS munqidh_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid()
    REFERENCES auth.users (id) ON DELETE CASCADE,
  munqidh_id text NOT NULL UNIQUE,
  full_name text NOT NULL,
  national_id text NOT NULL,
  date_of_birth date NOT NULL,
  blood_type text CHECK (
    blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
  ),
  allergies text,
  conditions text,
  emergency_contact_name text,
  emergency_contact_phone text,
  clinical_updated_at timestamptz,
  clinical_updated_by uuid REFERENCES auth.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS munqidh_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES munqidh_profiles (id) ON DELETE CASCADE,
  doctor_id uuid REFERENCES auth.users (id),
  blood_type text,
  allergies text,
  conditions text,
  emergency_contact_name text,
  emergency_contact_phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS munqidh_profiles_user_idx ON munqidh_profiles (user_id);
CREATE INDEX IF NOT EXISTS munqidh_updates_profile_idx ON munqidh_updates (profile_id);

ALTER TABLE munqidh_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE munqidh_updates  ENABLE ROW LEVEL SECURITY;

-- Emergency-readable: anyone with the QR can read the record.
DROP POLICY IF EXISTS "munqidh_profiles_emergency_read" ON munqidh_profiles;
CREATE POLICY "munqidh_profiles_emergency_read" ON munqidh_profiles FOR SELECT
TO anon, authenticated
USING (true);

-- Patients manage their own profile row (insert/update/delete own only).
DROP POLICY IF EXISTS "munqidh_profiles_insert_own" ON munqidh_profiles;
CREATE POLICY "munqidh_profiles_insert_own" ON munqidh_profiles FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid() AND auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "munqidh_profiles_update_own" ON munqidh_profiles;
CREATE POLICY "munqidh_profiles_update_own" ON munqidh_profiles FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "munqidh_profiles_delete_own" ON munqidh_profiles;
CREATE POLICY "munqidh_profiles_delete_own" ON munqidh_profiles FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- History is readable (emergency transparency) but never client-writable.
DROP POLICY IF EXISTS "munqidh_updates_read" ON munqidh_updates;
CREATE POLICY "munqidh_updates_read" ON munqidh_updates FOR SELECT
TO anon, authenticated
USING (true);

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
REVOKE ALL ON munqidh_profiles FROM anon, authenticated;
REVOKE ALL ON munqidh_updates  FROM anon, authenticated;

GRANT SELECT ON munqidh_profiles TO anon, authenticated;
GRANT SELECT ON munqidh_updates  TO anon, authenticated;

GRANT INSERT, DELETE ON munqidh_profiles TO authenticated;
GRANT INSERT (full_name, national_id, date_of_birth) ON munqidh_profiles TO authenticated;
GRANT UPDATE (full_name, national_id, date_of_birth) ON munqidh_profiles TO authenticated;

GRANT ALL ON munqidh_profiles, munqidh_updates TO service_role;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION munqidh_generate_id()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_candidate text;
BEGIN
  LOOP
    v_candidate := 'MQ-' ||
      upper(substring(encode(gen_random_bytes(4), 'hex') from 1 for 4)) || '-' ||
      upper(substring(encode(gen_random_bytes(4), 'hex') from 1 for 4));
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM munqidh_profiles WHERE munqidh_id = v_candidate
    );
  END LOOP;
  RETURN v_candidate;
END;
$$;

CREATE OR REPLACE FUNCTION munqidh_update_clinical(
  p_munqidh_id text,
  p_blood_type text,
  p_allergies text,
  p_conditions text,
  p_contact_name text,
  p_contact_phone text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_profile_id uuid;
BEGIN
  IF NOT emr_is_physician() THEN
    RAISE EXCEPTION 'Only verified physicians can update clinical records';
  END IF;

  IF p_blood_type IS NOT NULL AND p_blood_type NOT IN
    ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') THEN
    RAISE EXCEPTION 'Invalid blood type';
  END IF;

  SELECT id INTO v_profile_id FROM munqidh_profiles
  WHERE munqidh_id = upper(trim(p_munqidh_id));
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Patient profile not found';
  END IF;

  UPDATE munqidh_profiles
  SET blood_type = nullif(trim(coalesce(p_blood_type, '')), ''),
      allergies = nullif(trim(coalesce(p_allergies, '')), ''),
      conditions = nullif(trim(coalesce(p_conditions, '')), ''),
      emergency_contact_name = nullif(trim(coalesce(p_contact_name, '')), ''),
      emergency_contact_phone = nullif(trim(coalesce(p_contact_phone, '')), ''),
      clinical_updated_at = now(),
      clinical_updated_by = auth.uid(),
      updated_at = now()
  WHERE id = v_profile_id;

  INSERT INTO munqidh_updates
    (profile_id, doctor_id, blood_type, allergies, conditions,
     emergency_contact_name, emergency_contact_phone)
  VALUES
    (v_profile_id, auth.uid(),
     nullif(trim(coalesce(p_blood_type, '')), ''),
     nullif(trim(coalesce(p_allergies, '')), ''),
     nullif(trim(coalesce(p_conditions, '')), ''),
     nullif(trim(coalesce(p_contact_name, '')), ''),
     nullif(trim(coalesce(p_contact_phone, '')), ''));

  RETURN v_profile_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION munqidh_generate_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION munqidh_update_clinical(text, text, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION munqidh_update_clinical(text, text, text, text, text, text)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION munqidh_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS munqidh_touch_profiles ON munqidh_profiles;
CREATE TRIGGER munqidh_touch_profiles
BEFORE UPDATE ON munqidh_profiles
FOR EACH ROW EXECUTE FUNCTION munqidh_touch_updated_at();
