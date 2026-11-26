/*
# Harden function search_path

Fixes the one remaining security-linter warning: the updated_at trigger
function had a mutable search_path. It now pins search_path to empty, which
is the strictest setting for a trigger that only touches NEW.updated_at.

No access changes; no data changes.
*/
CREATE OR REPLACE FUNCTION emr_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
