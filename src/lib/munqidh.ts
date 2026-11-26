export interface MunqidhProfile {
  id: string;
  user_id: string;
  munqidh_id: string;
  full_name: string;
  national_id: string;
  date_of_birth: string;
  blood_type: string | null;
  allergies: string | null;
  conditions: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  clinical_updated_at: string | null;
  created_at: string;
}

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export function qrPayload(p: Pick<MunqidhProfile, 'munqidh_id' | 'full_name'>): string {
  return `MUNQIDH|${p.munqidh_id}|${p.full_name}`;
}

export function formatDob(dob: string): string {
  const d = new Date(dob + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dob;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function isValidDob(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return false;
  const [y, m, day] = value.split('-').map(Number);
  return d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day;
}

export function parseScannedPayload(text: string): string | null {
  const parts = text.split('|');
  if (parts.length >= 2 && parts[0] === 'MUNQIDH') return parts[1].trim().toUpperCase();
  const trimmed = text.trim().toUpperCase();
  return /^MQ-[0-9A-F]{4}-[0-9A-F]{4}$/.test(trimmed) ? trimmed : null;
}
