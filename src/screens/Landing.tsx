import { QrCode, Stethoscope } from 'lucide-react';

export type Role = 'patient' | 'doctor';

interface LandingProps {
  onChoose: (role: Role) => void;
}

export function Landing({ onChoose }: LandingProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-offwhite" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="px-6 pt-14 pb-8 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-teal shadow-card">
          <svg viewBox="0 0 24 24" className="h-9 w-9 text-white" fill="none" aria-hidden>
            <path
              d="M12 21s-7-4.35-9.33-8.4C.9 9.5 2.15 5.9 5.4 5.1c1.9-.46 3.9.3 5.1 1.9l1.5 2 1.5-2c1.2-1.6 3.2-2.36 5.1-1.9 3.25.8 4.5 4.4 2.73 7.5C19 16.65 12 21 12 21z"
              fill="currentColor"
            />
            <path d="M8 12h2l1.5-3 2 5L15 11h2" stroke="#E6F4F1" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-ink">
          Munqidh
        </h1>
        <p className="mt-1 text-sm font-semibold uppercase tracking-[0.2em] text-teal">
          Rescuer
        </p>
        <p className="mx-auto mt-4 max-w-xs text-base leading-relaxed text-slate-soft">
          Your health identity in your pocket. One scan shows rescuers who you are
          and what they must know to save you.
        </p>
      </header>

      <main className="flex flex-1 flex-col justify-end gap-4 px-6 pb-10" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 2.5rem)' }}>
        <button
          onClick={() => onChoose('patient')}
          className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-teal px-6 text-lg font-bold text-white shadow-card transition active:scale-[0.98] hover:bg-teal-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
        >
          <QrCode className="h-6 w-6" aria-hidden />
          Create Munqidh Profile
        </button>
        <button
          onClick={() => onChoose('doctor')}
          className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl border-2 border-teal bg-white px-6 text-lg font-bold text-teal shadow-card transition active:scale-[0.98] hover:bg-mint focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
        >
          <Stethoscope className="h-6 w-6" aria-hidden />
          Doctor Portal
        </button>
        <p className="mt-2 text-center text-xs leading-relaxed text-slate-soft">
          In an emergency, anyone can scan a Munqidh QR code — no app account
          needed — to see blood type, allergies, conditions and emergency contact.
        </p>
      </main>
    </div>
  );
}
