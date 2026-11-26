import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Pencil, BadgeCheck, Loader2 } from 'lucide-react';
import { QrCode as QrIcon, AlertTriangle, Phone, Clock } from 'lucide-react';
import QRCode from 'qrcode';
import { supabase } from '@/lib/supabase';
import {
  qrPayload,
  formatDob,
  type MunqidhProfile,
} from '@/lib/munqidh';

interface QrPassProps {
  munqidhId: string;
  onEditInfo: () => void;
  onBack: () => void;
  onError: (message: string) => void;
}

function BloodBadge({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-coral px-4 py-1.5 text-lg font-extrabold text-white shadow-card">
      {type}
    </span>
  );
}

export function QrPass({ munqidhId, onEditInfo, onBack, onError }: QrPassProps) {
  const [profile, setProfile] = useState<MunqidhProfile | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  const loadProfile = useCallback(
    async (showSpinner: boolean) => {
      if (showSpinner) setRefreshing(true);
      const { data, error } = await supabase
        .from('munqidh_profiles')
        .select('*')
        .eq('munqidh_id', munqidhId)
        .maybeSingle();

      if (!mounted.current) return;
      setRefreshing(false);
      setLoading(false);

      if (error || !data) {
        onError('Could not load your record. Please try again.');
        return;
      }
      setProfile(data as MunqidhProfile);
    },
    [munqidhId, onError]
  );

  useEffect(() => {
    mounted.current = true;
    loadProfile(false);
    return () => {
      mounted.current = false;
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    QRCode.toDataURL(qrPayload(profile), {
      width: 640,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0F292A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => onError('Could not render your QR code.'));
  }, [profile, onError]);

  const hasClinical =
    profile != null &&
    (profile.blood_type || profile.allergies || profile.conditions ||
      profile.emergency_contact_name || profile.emergency_contact_phone);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-offwhite">
        <Loader2 className="h-8 w-8 animate-spin text-teal" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-offwhite" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex items-center gap-3 px-5 pt-6 pb-2">
        <button
          onClick={onBack}
          aria-label="Go back"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-ink shadow-card transition active:scale-95 hover:bg-mint"
        >
          <ChevronLeft />
        </button>
        <h1 className="text-xl font-extrabold text-slate-ink">My Munqidh QR</h1>
      </header>

      {profile && (
        <main className="flex-1 space-y-5 px-5 pb-12">
          {/* QR card */}
          <section className="rounded-3xl bg-mint p-6 shadow-card">
            <div className="rounded-3xl bg-white p-5 shadow-card">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Munqidh QR code for ${profile.full_name}, pass ${profile.munqidh_id}`}
                  className="mx-auto aspect-square w-full max-w-[280px]"
                />
              ) : (
                <div className="mx-auto flex aspect-square w-full max-w-[280px] items-center justify-center">
                  <QrIcon className="h-16 w-16 text-slate-soft/40" aria-hidden />
                </div>
              )}
              <p className="mt-4 text-center text-lg font-extrabold tracking-[0.14em] text-slate-ink">
                {profile.munqidh_id}
              </p>
              <p className="mt-1 text-center text-sm font-semibold text-slate-soft">
                Show this to rescuers and doctors
              </p>
            </div>
          </section>

          {/* Identity card */}
          <section className="rounded-3xl bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold leading-tight text-slate-ink">
                  {profile.full_name}
                </h2>
                <p className="mt-1 text-sm font-semibold text-slate-soft">
                  DOB {formatDob(profile.date_of_birth)}
                </p>
              </div>
              <span className="rounded-full bg-mint px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-deep">
                Verified holder
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="font-semibold text-slate-soft">ID Number</dt>
              <dd className="text-right font-bold text-slate-ink">{profile.national_id}</dd>
              <dt className="font-semibold text-slate-soft">Pass ID</dt>
              <dd className="text-right font-bold tracking-wider text-slate-ink">{profile.munqidh_id}</dd>
            </dl>
          </section>

          {/* Medical summary */}
          <section
            className={`rounded-3xl p-5 shadow-card ${hasClinical ? 'bg-white' : 'bg-mint'}`}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold uppercase tracking-wider text-slate-ink">
                Medical Summary
              </h2>
              {hasClinical ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal/10 px-3 py-1 text-xs font-bold text-teal-deep">
                  <BadgeCheck className="h-4 w-4" aria-hidden />
                  Doctor verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-soft ring-1 ring-slate-soft/20">
                  <Clock className="h-4 w-4" aria-hidden />
                  Pending Doctor Verification
                </span>
              )}
            </div>

            {hasClinical && profile ? (
              <div className="mt-4 space-y-4">
                {profile.blood_type && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-soft">Blood Type</span>
                    <BloodBadge type={profile.blood_type} />
                  </div>
                )}
                {profile.allergies && (
                  <div
                    className={`rounded-2xl px-4 py-3 ${
                      profile.allergies.toLowerCase().includes('none')
                        ? 'bg-mint'
                        : 'bg-coralsoft'
                    }`}
                  >
                    <p
                      className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                        profile.allergies.toLowerCase().includes('none')
                          ? 'text-teal-deep'
                          : 'text-coral'
                      }`}
                    >
                      {profile.allergies.toLowerCase().includes('none') ? (
                        <BadgeCheck className="h-4 w-4" aria-hidden />
                      ) : (
                        <AlertTriangle className="h-4 w-4" aria-hidden />
                      )}
                      Critical Allergies
                    </p>
                    <p className="mt-1 text-sm font-bold leading-snug text-slate-ink">
                      {profile.allergies}
                    </p>
                  </div>
                )}
                {profile.conditions && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-soft">
                      Chronic Conditions / Medications
                    </p>
                    <p className="mt-1 text-sm font-bold leading-snug text-slate-ink">
                      {profile.conditions}
                    </p>
                  </div>
                )}
                {(profile.emergency_contact_name || profile.emergency_contact_phone) && (
                  <div className="rounded-2xl bg-mint px-4 py-3">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-deep">
                      <Phone className="h-4 w-4" aria-hidden />
                      Emergency Contact
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-ink">
                      {profile.emergency_contact_name}
                      {profile.emergency_contact_phone && (
                        <span className="font-semibold text-slate-soft">
                          {' '}· {profile.emergency_contact_phone}
                        </span>
                      )}
                    </p>
                  </div>
                )}
                {profile.clinical_updated_at && (
                  <p className="text-xs font-semibold text-slate-soft">
                    Last updated by a doctor:{' '}
                    {new Date(profile.clinical_updated_at).toLocaleString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm font-semibold leading-relaxed text-slate-soft">
                Your medical details will appear here once a verified doctor fills
                them in. Meanwhile, your QR and identity card are ready to use.
              </p>
            )}
          </section>

          {/* Actions */}
          <div className="space-y-3 pt-1">
            <button
              onClick={() => loadProfile(true)}
              disabled={refreshing}
              className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-teal text-base font-bold text-white shadow-card transition active:scale-[0.98] hover:bg-teal-deep disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
            >
              <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
              Refresh Medical Record
            </button>
            <button
              onClick={onEditInfo}
              className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl border-2 border-teal bg-white text-base font-bold text-teal shadow-card transition active:scale-[0.98] hover:bg-mint focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
            >
              <Pencil className="h-5 w-5" aria-hidden />
              Edit Basic Info
            </button>
          </div>
        </main>
      )}
    </div>
  );
}

function ChevronLeft() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <path d="M15 19l-7-7 7-7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
