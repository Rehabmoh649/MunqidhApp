import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isValidDob, type MunqidhProfile } from '@/lib/munqidh';

interface EditInfoProps {
  profile: MunqidhProfile;
  onSaved: () => void;
  onCancel: () => void;
  onError: (message: string) => void;
}

export function EditInfo({ profile, onSaved, onCancel, onError }: EditInfoProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [nationalId, setNationalId] = useState(profile.national_id);
  const [dob, setDob] = useState(profile.date_of_birth);
  const [errors, setErrors] = useState<{ fullName?: string; nationalId?: string; dob?: string }>({});
  const [saving, setSaving] = useState(false);

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (!fullName.trim()) next.fullName = 'Full name is required.';
    if (!nationalId.trim()) next.nationalId = 'National / ID number is required.';
    if (!dob) next.dob = 'Date of birth is required.';
    else if (!isValidDob(dob)) next.dob = 'Enter a valid date.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);

    const { error } = await supabase
      .from('munqidh_profiles')
      .update({
        full_name: fullName.trim(),
        national_id: nationalId.trim(),
        date_of_birth: dob,
      })
      .eq('munqidh_id', profile.munqidh_id);

    setSaving(false);

    if (error) {
      onError('Could not save your changes. Please try again.');
      return;
    }
    onSaved();
  };

  const inputBase =
    'w-full rounded-2xl border-2 bg-white px-4 py-4 text-base font-semibold text-slate-ink placeholder:font-normal placeholder:text-slate-soft/60 shadow-card transition focus-visible:outline-none';

  return (
    <div className="flex min-h-dvh flex-col bg-offwhite" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex items-center gap-3 px-5 pt-6 pb-2">
        <button
          onClick={onCancel}
          aria-label="Cancel editing"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-ink shadow-card transition active:scale-95 hover:bg-mint"
        >
          <XIcon />
        </button>
        <h1 className="text-xl font-extrabold text-slate-ink">Edit Basic Info</h1>
      </header>

      <main className="flex-1 px-6 pb-10">
        <div className="mt-2 flex items-center gap-2 rounded-2xl bg-mint px-4 py-3 text-sm font-semibold text-teal-deep">
          <Pencil className="h-5 w-5 shrink-0" aria-hidden />
          Medical details are managed by your doctor and cannot be edited here.
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <label htmlFor="editName" className="mb-2 block text-sm font-bold text-slate-ink">
              Full Name
            </label>
            <input
              id="editName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={`${inputBase} ${errors.fullName ? 'border-coral' : 'border-transparent'}`}
            />
            {errors.fullName && (
              <p role="alert" className="mt-2 text-sm font-semibold text-coral">{errors.fullName}</p>
            )}
          </div>

          <div>
            <label htmlFor="editId" className="mb-2 block text-sm font-bold text-slate-ink">
              National / ID Number
            </label>
            <input
              id="editId"
              type="text"
              inputMode="numeric"
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value)}
              className={`${inputBase} ${errors.nationalId ? 'border-coral' : 'border-transparent'}`}
            />
            {errors.nationalId && (
              <p role="alert" className="mt-2 text-sm font-semibold text-coral">{errors.nationalId}</p>
            )}
          </div>

          <div>
            <label htmlFor="editDob" className="mb-2 block text-sm font-bold text-slate-ink">
              Date of Birth
            </label>
            <input
              id="editDob"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className={`${inputBase} ${errors.dob ? 'border-coral' : 'border-transparent'}`}
            />
            {errors.dob && (
              <p role="alert" className="mt-2 text-sm font-semibold text-coral">{errors.dob}</p>
            )}
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="mt-8 flex min-h-[64px] w-full items-center justify-center rounded-2xl bg-teal text-lg font-bold text-white shadow-card transition active:scale-[0.98] hover:bg-teal-deep disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
        >
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </main>
    </div>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
