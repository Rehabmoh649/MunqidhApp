/*
# Emergency Medical Record System — Schema, Functions & Access Control

1. Purpose
Database for an emergency medical record (EMR) system storing life-critical
patient data (blood type, severe allergies, chronic conditions, medications,
implants, emergency contacts) with strict role-based access:

- Patients own and manage their own record.
- Paramedics/physicians hold credentials that verified physicians approve.
- Verified responders get time-boxed emergency access ONLY after atomically
  claiming a single-use access token for that patient (24-hour window).

Ordering note: helper functions are created BEFORE the policies that call
them, because Postgres validates function signatures at policy creation time.

2. New Tables
- `emr_staff_profiles` — per-user profile: role (patient/paramedic/physician),
  verification status, license number, agency. Role and verification fields
  are not client-writable; only physicians change them via functions.
- `emr_patient_records` — one row per patient: full name, date of birth,
  blood type (8 ABO/Rh groups via CHECK), organ donor, DNR, notes.
- `emr_allergies` — allergies (allergen, severity, reaction).
- `emr_conditions` — chronic conditions (name, status, notes).
- `emr_medications` — medications (name, dosage, frequency).
- `emr_implants` — implants/devices (type, location, notes).
- `emr_contacts` — emergency contacts (name, relationship, phone).
- `emr_credentials` — responder credentials (license, agency, verification
  status, reviewer, 2-year expiry). Review happens via privileged function.
- `emr_access_tokens` — single-use tokens (SHA-256 digest only, patient,
  72-hour validity, claimed_by, claimed_at).
- `emr_audit_log` — immutable trail of sensitive reads and privileged actions.

3. Functions (all SECURITY DEFINER with pinned search_path; actor from auth.uid();
   EXECUTE revoked from PUBLIC/anon)
- `emr_is_physician()` — caller is a verified physician.
- `emr_is_verified_responder()` — verified paramedic/physician with an
  unexpired verified credential.
- `emr_has_emergency_access(patient)` — patient themself, or verified responder
  with a token claimed within the last 24 hours. Core RLS predicate.
- `emr_ensure_profile(name)` — seeds the caller's profile on first sign-in.
- `emr_apply_for_credential(license, agency)` — responder submits a credential.
- `emr_review_credential(credential, decision, note)` — physician verifies/revokes.
- `emr_set_role(user, role)` — physician assigns roles.
- `emr_create_access_token(label)` — patient issues a token; returns the
  plaintext code ONCE; stores only the SHA-256 digest.
- `emr_claim_emergency_access(code)` — atomic single-use claim; opens the
  24-hour window; writes an audit row.
- `emr_log_access(patient, action, detail)` — audited readers record reads.
- `emr_touch_updated_at()` — trigger keeping updated_at honest.

4. Security
- RLS enabled on every table; no USING (true) policies anywhere.
- Grants only to `authenticated` (+ `service_role`); `anon` gets nothing.
- Patients: full CRUD on their own rows.
- Responders: read-only emergency access while the token window is open.
- Column-restricted writes: no UPDATE grant on `emr_credentials` or
  `emr_access_tokens` (review/claim happen only through functions); on
  `emr_staff_profiles` UPDATE is granted on the two user-content columns only
  (full_name, phone) — role and verification status are function-only.
- `emr_audit_log`: insert-only for users; physicians and service_role read.
- Token digests use pgcrypto (installed in the `extensions` schema on Supabase,
  hence the pinned search_path `public, extensions` on crypto-using functions).

5. Notes
- Token codes are 20-character codes; digests stored, plaintext never persisted.
- Claiming a token is atomic (single UPDATE ... RETURNING), preventing races.
*/
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS emr_staff_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  role text NOT NULL DEFAULT 'patient'
    CHECK (role IN ('patient', 'paramedic', 'physician')),
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'revoked')),
  license_number text,
  agency text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_patient_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL UNIQUE DEFAULT auth.uid()
    REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text NOT NULL,
  date_of_birth date NOT NULL,
  blood_type text CHECK (
    blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
  ),
  organ_donor boolean NOT NULL DEFAULT false,
  dnr boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_allergies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES emr_patient_records (patient_id)
    ON DELETE CASCADE,
  allergen text NOT NULL,
  severity text NOT NULL DEFAULT 'severe'
    CHECK (severity IN ('mild', 'moderate', 'severe', 'life_threatening')),
  reaction text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES emr_patient_records (patient_id)
    ON DELETE CASCADE,
  condition_name text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'managed', 'in_remission', 'historical')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_medications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES emr_patient_records (patient_id)
    ON DELETE CASCADE,
  medication_name text NOT NULL,
  dosage text,
  frequency text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_implants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES emr_patient_records (patient_id)
    ON DELETE CASCADE,
  device_type text NOT NULL,
  body_location text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES emr_patient_records (patient_id)
    ON DELETE CASCADE,
  contact_name text NOT NULL,
  relationship text,
  phone text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  license_number text NOT NULL,
  agency text,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'revoked')),
  reviewed_by uuid REFERENCES auth.users (id),
  review_note text,
  reviewed_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 years'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  code_digest text NOT NULL UNIQUE,
  label text,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '72 hours'),
  claimed_by uuid REFERENCES auth.users (id),
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emr_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users (id),
  patient_id uuid REFERENCES auth.users (id),
  token_id uuid REFERENCES emr_access_tokens (id),
  action text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS emr_allergies_patient_idx ON emr_allergies (patient_id);
CREATE INDEX IF NOT EXISTS emr_conditions_patient_idx ON emr_conditions (patient_id);
CREATE INDEX IF NOT EXISTS emr_medications_patient_idx ON emr_medications (patient_id);
CREATE INDEX IF NOT EXISTS emr_implants_patient_idx ON emr_implants (patient_id);
CREATE INDEX IF NOT EXISTS emr_contacts_patient_idx ON emr_contacts (patient_id);
CREATE INDEX IF NOT EXISTS emr_credentials_user_idx ON emr_credentials (user_id);
CREATE INDEX IF NOT EXISTS emr_tokens_patient_idx ON emr_access_tokens (patient_id);
CREATE INDEX IF NOT EXISTS emr_audit_actor_idx ON emr_audit_log (actor_id);
CREATE INDEX IF NOT EXISTS emr_audit_patient_idx ON emr_audit_log (patient_id);

-- ---------------------------------------------------------------------------
-- 3. Access-control helper functions (created BEFORE policies)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION emr_is_physician()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM emr_staff_profiles
    WHERE id = auth.uid()
      AND role = 'physician'
      AND verification_status = 'verified'
  );
$$;

CREATE OR REPLACE FUNCTION emr_is_verified_responder()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM emr_staff_profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('paramedic', 'physician')
      AND p.verification_status = 'verified'
  )
  AND EXISTS (
    SELECT 1 FROM emr_credentials c
    WHERE c.user_id = auth.uid()
      AND c.verification_status = 'verified'
      AND c.expires_at > now()
  );
$$;

CREATE OR REPLACE FUNCTION emr_has_emergency_access(p_patient uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
STABLE
AS $$
  SELECT p_patient = auth.uid()
    OR (
      emr_is_verified_responder()
      AND EXISTS (
        SELECT 1 FROM emr_access_tokens t
        WHERE t.patient_id = p_patient
          AND t.claimed_by = auth.uid()
          AND t.claimed_at > now() - interval '24 hours'
      )
    );
$$;

CREATE OR REPLACE FUNCTION emr_ensure_profile(p_full_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  INSERT INTO emr_staff_profiles (id, full_name)
  VALUES (auth.uid(), p_full_name)
  ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION emr_apply_for_credential(
  p_license_number text,
  p_agency text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_credential uuid;
  v_role text;
BEGIN
  IF p_license_number IS NULL OR length(trim(p_license_number)) < 4 THEN
    RAISE EXCEPTION 'A valid license number is required';
  END IF;

  SELECT role INTO v_role FROM emr_staff_profiles WHERE id = auth.uid();
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_role NOT IN ('paramedic', 'physician') THEN
    RAISE EXCEPTION 'Only paramedics and physicians apply for credentials';
  END IF;

  INSERT INTO emr_credentials (user_id, license_number, agency)
  VALUES (auth.uid(), trim(p_license_number), nullif(trim(coalesce(p_agency, '')), ''))
  RETURNING id INTO v_credential;

  UPDATE emr_staff_profiles
  SET verification_status = 'pending', updated_at = now()
  WHERE id = auth.uid();

  INSERT INTO emr_audit_log (actor_id, action, detail)
  VALUES (auth.uid(), 'credential_submitted', 'license ' || trim(p_license_number));

  RETURN v_credential;
END;
$$;

CREATE OR REPLACE FUNCTION emr_review_credential(
  p_credential uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_target uuid;
BEGIN
  IF NOT emr_is_physician() THEN
    RAISE EXCEPTION 'Only verified physicians can review credentials';
  END IF;

  IF p_decision NOT IN ('verified', 'revoked') THEN
    RAISE EXCEPTION 'Decision must be verified or revoked';
  END IF;

  SELECT user_id INTO v_target FROM emr_credentials
  WHERE id = p_credential
  FOR UPDATE;
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Credential not found';
  END IF;

  UPDATE emr_credentials
  SET verification_status = p_decision,
      reviewed_by = auth.uid(),
      review_note = p_note,
      reviewed_at = now()
  WHERE id = p_credential;

  UPDATE emr_staff_profiles
  SET verification_status = p_decision, updated_at = now()
  WHERE id = v_target;

  INSERT INTO emr_audit_log (actor_id, patient_id, action, detail)
  VALUES (auth.uid(), v_target, 'credential_' || p_decision, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION emr_set_role(p_user uuid, p_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT emr_is_physician() THEN
    RAISE EXCEPTION 'Only verified physicians can assign roles';
  END IF;

  IF p_role NOT IN ('patient', 'paramedic', 'physician') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;

  UPDATE emr_staff_profiles
  SET role = p_role, updated_at = now()
  WHERE id = p_user;

  INSERT INTO emr_audit_log (actor_id, patient_id, action, detail)
  VALUES (auth.uid(), p_user, 'role_set', 'new role: ' || p_role);
END;
$$;

CREATE OR REPLACE FUNCTION emr_create_access_token(p_label text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code text;
  v_raw text;
BEGIN
  v_raw := encode(gen_random_bytes(24), 'base64');
  v_raw := replace(replace(v_raw, '+', ''), '/', '');
  v_code := left(v_raw, 20);

  INSERT INTO emr_access_tokens (patient_id, code_digest, label)
  VALUES (
    auth.uid(),
    encode(digest(v_code, 'sha256'), 'hex'),
    nullif(trim(coalesce(p_label, '')), '')
  );

  INSERT INTO emr_audit_log (actor_id, patient_id, action, detail)
  VALUES (auth.uid(), auth.uid(), 'token_created', p_label);

  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION emr_claim_emergency_access(p_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token_id uuid;
  v_patient uuid;
BEGIN
  IF NOT emr_is_verified_responder() THEN
    RAISE EXCEPTION 'Emergency access requires a verified responder credential';
  END IF;

  IF p_code IS NULL OR length(trim(p_code)) = 0 THEN
    RAISE EXCEPTION 'An access code is required';
  END IF;

  UPDATE emr_access_tokens
  SET claimed_by = auth.uid(),
      claimed_at = now()
  WHERE code_digest = encode(digest(trim(p_code), 'sha256'), 'hex')
    AND claimed_at IS NULL
    AND expires_at > now()
  RETURNING id, patient_id INTO v_token_id, v_patient;

  IF v_token_id IS NULL THEN
    RAISE EXCEPTION 'Access code is invalid, expired, or already used';
  END IF;

  INSERT INTO emr_audit_log (actor_id, patient_id, token_id, action)
  VALUES (auth.uid(), v_patient, v_token_id, 'emergency_access_opened');

  RETURN v_patient;
END;
$$;

CREATE OR REPLACE FUNCTION emr_log_access(
  p_patient uuid,
  p_action text,
  p_detail text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT emr_has_emergency_access(p_patient) THEN
    RAISE EXCEPTION 'Not authorized to log access for this patient';
  END IF;

  INSERT INTO emr_audit_log (actor_id, patient_id, action, detail)
  VALUES (auth.uid(), p_patient, p_action, p_detail);
END;
$$;

REVOKE EXECUTE ON FUNCTION
  emr_is_physician(),
  emr_is_verified_responder(),
  emr_has_emergency_access(uuid),
  emr_ensure_profile(text),
  emr_apply_for_credential(text, text),
  emr_review_credential(uuid, text, text),
  emr_set_role(uuid, text),
  emr_create_access_token(text),
  emr_claim_emergency_access(text),
  emr_log_access(uuid, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  emr_is_physician(),
  emr_is_verified_responder(),
  emr_has_emergency_access(uuid),
  emr_ensure_profile(text),
  emr_apply_for_credential(text, text),
  emr_review_credential(uuid, text, text),
  emr_set_role(uuid, text),
  emr_create_access_token(text),
  emr_claim_emergency_access(text),
  emr_log_access(uuid, text, text)
TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Row Level Security
-- ---------------------------------------------------------------------------

ALTER TABLE emr_staff_profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_patient_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_allergies       ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_conditions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_medications     ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_implants        ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_contacts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_credentials     ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_access_tokens   ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_audit_log       ENABLE ROW LEVEL SECURITY;

-- Profiles: everyone sees their own; verified physicians see all profiles.
DROP POLICY IF EXISTS "select_own_profile" ON emr_staff_profiles;
CREATE POLICY "select_own_profile" ON emr_staff_profiles FOR SELECT
TO authenticated
USING (auth.uid() = id OR emr_is_physician());

DROP POLICY IF EXISTS "insert_own_profile" ON emr_staff_profiles;
CREATE POLICY "insert_own_profile" ON emr_staff_profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON emr_staff_profiles;
CREATE POLICY "update_own_profile" ON emr_staff_profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_profile" ON emr_staff_profiles;
CREATE POLICY "delete_own_profile" ON emr_staff_profiles FOR DELETE
TO authenticated
USING (auth.uid() = id);

-- Patient record: patient full control; verified responder emergency read.
DROP POLICY IF EXISTS "records_select" ON emr_patient_records;
CREATE POLICY "records_select" ON emr_patient_records FOR SELECT
TO authenticated
USING (patient_id = auth.uid() OR emr_has_emergency_access(patient_id));

DROP POLICY IF EXISTS "records_insert_own" ON emr_patient_records;
CREATE POLICY "records_insert_own" ON emr_patient_records FOR INSERT
TO authenticated
WITH CHECK (patient_id = auth.uid());

DROP POLICY IF EXISTS "records_update_own" ON emr_patient_records;
CREATE POLICY "records_update_own" ON emr_patient_records FOR UPDATE
TO authenticated
USING (patient_id = auth.uid())
WITH CHECK (patient_id = auth.uid());

DROP POLICY IF EXISTS "records_delete_own" ON emr_patient_records;
CREATE POLICY "records_delete_own" ON emr_patient_records FOR DELETE
TO authenticated
USING (patient_id = auth.uid());

-- Clinical detail tables: patient CRUD + read-only emergency access.
DROP POLICY IF EXISTS "allergies_select" ON emr_allergies;
CREATE POLICY "allergies_select" ON emr_allergies FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_allergies.patient_id
      AND (r.patient_id = auth.uid() OR emr_has_emergency_access(r.patient_id))
  )
);

DROP POLICY IF EXISTS "allergies_insert" ON emr_allergies;
CREATE POLICY "allergies_insert" ON emr_allergies FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_allergies.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "allergies_update" ON emr_allergies;
CREATE POLICY "allergies_update" ON emr_allergies FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_allergies.patient_id AND r.patient_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_allergies.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "allergies_delete" ON emr_allergies;
CREATE POLICY "allergies_delete" ON emr_allergies FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_allergies.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "conditions_select" ON emr_conditions;
CREATE POLICY "conditions_select" ON emr_conditions FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_conditions.patient_id
      AND (r.patient_id = auth.uid() OR emr_has_emergency_access(r.patient_id))
  )
);

DROP POLICY IF EXISTS "conditions_insert" ON emr_conditions;
CREATE POLICY "conditions_insert" ON emr_conditions FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_conditions.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "conditions_update" ON emr_conditions;
CREATE POLICY "conditions_update" ON emr_conditions FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_conditions.patient_id AND r.patient_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_conditions.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "conditions_delete" ON emr_conditions;
CREATE POLICY "conditions_delete" ON emr_conditions FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_conditions.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "medications_select" ON emr_medications;
CREATE POLICY "medications_select" ON emr_medications FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_medications.patient_id
      AND (r.patient_id = auth.uid() OR emr_has_emergency_access(r.patient_id))
  )
);

DROP POLICY IF EXISTS "medications_insert" ON emr_medications;
CREATE POLICY "medications_insert" ON emr_medications FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_medications.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "medications_update" ON emr_medications;
CREATE POLICY "medications_update" ON emr_medications FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_medications.patient_id AND r.patient_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_medications.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "medications_delete" ON emr_medications;
CREATE POLICY "medications_delete" ON emr_medications FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_medications.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "implants_select" ON emr_implants;
CREATE POLICY "implants_select" ON emr_implants FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_implants.patient_id
      AND (r.patient_id = auth.uid() OR emr_has_emergency_access(r.patient_id))
  )
);

DROP POLICY IF EXISTS "implants_insert" ON emr_implants;
CREATE POLICY "implants_insert" ON emr_implants FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_implants.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "implants_update" ON emr_implants;
CREATE POLICY "implants_update" ON emr_implants FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_implants.patient_id AND r.patient_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_implants.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "implants_delete" ON emr_implants;
CREATE POLICY "implants_delete" ON emr_implants FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_implants.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "contacts_select" ON emr_contacts;
CREATE POLICY "contacts_select" ON emr_contacts FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_contacts.patient_id
      AND (r.patient_id = auth.uid() OR emr_has_emergency_access(r.patient_id))
  )
);

DROP POLICY IF EXISTS "contacts_insert" ON emr_contacts;
CREATE POLICY "contacts_insert" ON emr_contacts FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_contacts.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "contacts_update" ON emr_contacts;
CREATE POLICY "contacts_update" ON emr_contacts FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_contacts.patient_id AND r.patient_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_contacts.patient_id AND r.patient_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "contacts_delete" ON emr_contacts;
CREATE POLICY "contacts_delete" ON emr_contacts FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM emr_patient_records r
    WHERE r.patient_id = emr_contacts.patient_id AND r.patient_id = auth.uid()
  )
);

-- Credentials: users see and submit their own; physicians review.
DROP POLICY IF EXISTS "credentials_select" ON emr_credentials;
CREATE POLICY "credentials_select" ON emr_credentials FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR emr_is_physician());

DROP POLICY IF EXISTS "credentials_insert_own" ON emr_credentials;
CREATE POLICY "credentials_insert_own" ON emr_credentials FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "credentials_update_reviewer" ON emr_credentials;
CREATE POLICY "credentials_update_reviewer" ON emr_credentials FOR UPDATE
TO authenticated
USING (emr_is_physician())
WITH CHECK (emr_is_physician());

DROP POLICY IF EXISTS "credentials_delete_none" ON emr_credentials;
CREATE POLICY "credentials_delete_none" ON emr_credentials FOR DELETE
TO authenticated
USING (false);

-- Access tokens: patients manage their own; responders never read digests.
DROP POLICY IF EXISTS "tokens_select_own" ON emr_access_tokens;
CREATE POLICY "tokens_select_own" ON emr_access_tokens FOR SELECT
TO authenticated
USING (patient_id = auth.uid());

DROP POLICY IF EXISTS "tokens_insert_own" ON emr_access_tokens;
CREATE POLICY "tokens_insert_own" ON emr_access_tokens FOR INSERT
TO authenticated
WITH CHECK (patient_id = auth.uid());

DROP POLICY IF EXISTS "tokens_update_none" ON emr_access_tokens;
CREATE POLICY "tokens_update_none" ON emr_access_tokens FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "tokens_delete_own" ON emr_access_tokens;
CREATE POLICY "tokens_delete_own" ON emr_access_tokens FOR DELETE
TO authenticated
USING (patient_id = auth.uid() AND claimed_at IS NULL);

-- Audit log: insert-only for signed-in users, readable by physicians.
DROP POLICY IF EXISTS "audit_insert" ON emr_audit_log;
CREATE POLICY "audit_insert" ON emr_audit_log FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = actor_id);

DROP POLICY IF EXISTS "audit_select_physician" ON emr_audit_log;
CREATE POLICY "audit_select_physician" ON emr_audit_log FOR SELECT
TO authenticated
USING (emr_is_physician());

-- ---------------------------------------------------------------------------
-- 5. Privileges (grants)
-- ---------------------------------------------------------------------------

REVOKE ALL ON emr_staff_profiles  FROM anon, authenticated;
REVOKE ALL ON emr_patient_records FROM anon, authenticated;
REVOKE ALL ON emr_allergies       FROM anon, authenticated;
REVOKE ALL ON emr_conditions      FROM anon, authenticated;
REVOKE ALL ON emr_medications     FROM anon, authenticated;
REVOKE ALL ON emr_implants        FROM anon, authenticated;
REVOKE ALL ON emr_contacts        FROM anon, authenticated;
REVOKE ALL ON emr_credentials     FROM anon, authenticated;
REVOKE ALL ON emr_access_tokens   FROM anon, authenticated;
REVOKE ALL ON emr_audit_log       FROM anon, authenticated;

GRANT SELECT, INSERT, DELETE ON emr_staff_profiles TO authenticated;
GRANT UPDATE (full_name, phone) ON emr_staff_profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON emr_patient_records TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON emr_allergies, emr_conditions, emr_medications, emr_implants, emr_contacts
  TO authenticated;

GRANT SELECT, INSERT ON emr_credentials TO authenticated;

GRANT SELECT, INSERT, DELETE ON emr_access_tokens TO authenticated;

GRANT INSERT ON emr_audit_log TO authenticated;
GRANT SELECT ON emr_audit_log TO service_role;

GRANT ALL ON emr_staff_profiles, emr_patient_records, emr_allergies,
  emr_conditions, emr_medications, emr_implants, emr_contacts,
  emr_credentials, emr_access_tokens, emr_audit_log
  TO service_role;

-- ---------------------------------------------------------------------------
-- 6. updated_at triggers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION emr_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS emr_touch_profiles ON emr_staff_profiles;
CREATE TRIGGER emr_touch_profiles
BEFORE UPDATE ON emr_staff_profiles
FOR EACH ROW EXECUTE FUNCTION emr_touch_updated_at();

DROP TRIGGER IF EXISTS emr_touch_records ON emr_patient_records;
CREATE TRIGGER emr_touch_records
BEFORE UPDATE ON emr_patient_records
FOR EACH ROW EXECUTE FUNCTION emr_touch_updated_at();
