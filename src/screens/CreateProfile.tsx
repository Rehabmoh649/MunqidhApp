import { useState } from 'react';
import { HeartPulse, ShieldCheck, ChevronLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isValidDob } from '@/lib/munqidh';

interface CreateProfileProps {
  onCreated: (munqidhId: string) => void;
  onBack: () => void;
  onError: (message: string) => void;
}

export function CreateProfile({ onCreated, onBack, onError }: CreateProfileProps) {
  const [fullName, setFullName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [dob, setDob] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; nationalId?: string; dob?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (!fullName.trim()) next.fullName = 'Full name is required.';
    if (!nationalId.trim()) next.nationalId = 'National / ID number is required.';
    if (!dob) next.dob = 'Date of birth is required.';
    else if (!isValidDob(dob)) next.dob = 'Enter a valid date.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);

    const { data, error } = await supabase
      .from('munqidh_profiles')
      .insert({ full_name: fullName.trim(), national_id: nationalId.trim(), date_of_birth: dob })
      .select('munqidh_id')
      .single();

    setSubmitting(false);

    if (error || !data) {
      onError('Could not create your profile. Please check your connection and try again.');
      return;
    }
    onCreated(data.munqidh_id);
  };

  const inputBase =
    'w-full rounded-2xl border-2 bg-white px-4 py-4 text-base font-semibold text-slate-ink placeholder:font-normal placeholder:text-slate-soft/60 shadow-card transition focus-visible:outline-none';

  return (
    <div className="flex min-h-dvh flex-col bg-offwhite" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex items-center gap-3 px-5 pt-6 pb-2">
        <button
          onClick={onBack}
          aria-label="Go back"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-ink shadow-card transition active:scale-95 hover:bg-mint"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <h1 className="text-xl font-extrabold text-slate-ink">Create Munqidh Profile</h1>
      </header>

      <main className="flex-1 px-6 pb-10">
        <div className="mt-2 flex items-center gap-2 rounded-2xl bg-mint px-4 py-3 text-sm font-semibold text-teal-deep">
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden />
          Your identity stays yours. Only verified doctors can add medical data.
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <label htmlFor="fullName" className="mb-2 block text-sm font-bold text-slate-ink">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder="e.g. Sara Abdullah"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={`${inputBase} ${errors.fullName ? 'border-coral' : 'border-transparent'}`}
            />
            {errors.fullName && (
              <p role="alert" className="mt-2 text-sm font-semibold text-coral">{errors.fullName}</p>
            )}
          </div>

          <div>
            <label htmlFor="nationalId" className="mb-2 block text-sm font-bold text-slate-ink">
              National / ID Number
            </label>
            <input
              id="nationalId"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 1098765432"
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value)}
              className={`${inputBase} ${errors.nationalId ? 'border-coral' : 'border-transparent'}`}
            />
            {errors.nationalId && (
              <p role="alert" className="mt-2 text-sm font-semibold text-coral">{errors.nationalId}</p>
            )}
          </div>

          <div>
            <label htmlFor="dob" className="mb-2 block text-sm font-bold text-slate-ink">
              Date of Birth
            </label>
            <input
              id="dob"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className={`${inputBase} ${dob ? '' : 'text-slate-soft/60'} ${
                errors.dob ? 'border-coral' : 'border-transparent'
              }`}
            />
            {errors.dob && (
              <p role="alert" className="mt-2 text-sm font-semibold text-coral">{errors.dob}</p>
            )}
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="mt-8 flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-teal text-lg font-bold text-white shadow-card transition active:scale-[0.98] hover:bg-teal-deep disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
        >
          <HeartPulse className="h-6 w-6" aria-hidden />
          {submitting ? 'Creating…' : 'Generate My QR Code'}
        </button>
      </main>
    </div>
  );
}
