import { QrCode, Stethoscope } from 'lucide-react';

export type Role = 'patient' | 'doctor';

interface LandingProps {
  onChoose: (role: Role) => void;
}

export function Landing({ onChoose }: LandingProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-offwhite" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="px-6 pt-14 pb-8 text-center">
        <img
          src="/icons/munqidh-icon.svg"
          alt="Munqidh medical shield logo"
          className="mx-auto h-20 w-20 rounded-3xl object-cover shadow-card"
        />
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
