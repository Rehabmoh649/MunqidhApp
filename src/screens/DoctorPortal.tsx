import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanLine,
  Loader2,
  RotateCcw,
  Stethoscope,
  BadgeCheck,
  AlertTriangle,
  Phone,
  X,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from '@/lib/supabase';
import {
  BLOOD_TYPES,
  formatDob,
  parseScannedPayload,
  type MunqidhProfile,
} from '@/lib/munqidh';

interface DoctorPortalProps {
  onBack: () => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}

const SCANNER_ELEMENT_ID = 'munqidh-qr-reader';

export function DoctorPortal({ onBack, onError, onNotice }: DoctorPortalProps) {
  const [profile, setProfile] = useState<MunqidhProfile | null>(null);
  const [scanning, setScanning] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [manualId, setManualId] = useState('');

  const [bloodType, setBloodType] = useState('');
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const scanner = scannerRef.current;
      if (scanner) {
        scanner.stop().then(() => scanner.clear()).catch(() => {});
        scannerRef.current = null;
      }
    };
  }, []);

  const stopScanner = useCallback(() => {
    const scanner = scannerRef.current;
    if (scanner) {
      scanner.stop().then(() => scanner.clear()).catch(() => {});
      scannerRef.current = null;
    }
    setScanning(false);
  }, []);

  const lookupPatient = useCallback(
    async (munqidhId: string) => {
      const { data, error } = await supabase
        .from('munqidh_profiles')
        .select('*')
        .eq('munqidh_id', munqidhId)
        .maybeSingle();

      if (!mounted.current) return;
      if (error || !data) {
        onError(`No patient found for pass ${munqidhId}.`);
        return;
      }

      const p = data as MunqidhProfile;
      setProfile(p);
      setBloodType(p.blood_type ?? '');
      setAllergies(p.allergies ?? '');
      setConditions(p.conditions ?? '');
      setContactName(p.emergency_contact_name ?? '');
      setContactPhone(p.emergency_contact_phone ?? '');
      setFieldError(null);
      setSavedJustNow(false);
    },
    [onError]
  );

  const startScanner = useCallback(async () => {
    setStartingCamera(true);
    try {
      const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID, {
        verbose: false,
        formatsToSupport: undefined,
      });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const id = parseScannedPayload(decodedText);
          stopScanner();
          if (!id) {
            onError('That code is not a Munqidh pass. Try the patient\u2019s QR again.');
            return;
          }
          lookupPatient(id);
        },
        () => {}
      );
      if (mounted.current) setScanning(true);
    } catch {
      stopScanner();
      if (mounted.current) {
        onError('Camera unavailable. You can type the pass ID below instead.');
      }
    } finally {
      if (mounted.current) setStartingCamera(false);
    }
  }, [lookupPatient, onError, stopScanner]);

  const handleSave = async () => {
    if (!bloodType) {
      setFieldError('Select a blood type.');
      return;
    }
    setFieldError(null);
    setSaving(true);

    const { error } = await supabase.rpc('munqidh_update_clinical', {
      p_munqidh_id: profile!.munqidh_id,
      p_blood_type: bloodType,
      p_allergies: allergies,
      p_conditions: conditions,
      p_contact_name: contactName,
      p_contact_phone: contactPhone,
    });

    setSaving(false);

    if (error) {
      onError(
        error.message.includes('verified physicians')
          ? 'Your physician account must be verified before updating records.'
          : 'Could not save the clinical record. Please try again.'
      );
      return;
    }
    setSavedJustNow(true);
    onNotice('Clinical record saved and verified.');
  };

  const inputBase =
    'w-full rounded-2xl border-2 bg-white px-4 py-4 text-base font-semibold text-slate-ink placeholder:font-normal placeholder:text-slate-soft/60 shadow-card transition focus-visible:outline-none';

  return (
    <div className="flex min-h-dvh flex-col bg-offwhite" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex items-center gap-3 px-5 pt-6 pb-2">
        <button
          onClick={() => {
            stopScanner();
            onBack();
          }}
          aria-label="Go back"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-ink shadow-card transition active:scale-95 hover:bg-mint"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
        <h1 className="text-xl font-extrabold text-slate-ink">Doctor Portal</h1>
      </header>

      <main className="flex-1 px-5 pb-12">
        {!profile ? (
          <div className="space-y-5">
            <div className="rounded-3xl bg-mint p-6 text-center shadow-card">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-white shadow-card">
                <ScanLine className="h-8 w-8 text-teal" aria-hidden />
              </div>
              <h2 className="mt-4 text-lg font-extrabold text-slate-ink">Scan Patient QR</h2>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-soft">
                Point the camera at the patient\u2019s Munqidh pass to open their
                clinical record.
              </p>
            </div>

            <div
              id={SCANNER_ELEMENT_ID}
              className={`overflow-hidden rounded-3xl bg-slate-ink shadow-card ${
                scanning ? '' : 'hidden'
              }`}
            />

            {scanning ? (
              <button
                onClick={stopScanner}
                className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-coral text-base font-bold text-white shadow-card transition active:scale-[0.98] hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-coral"
              >
                <X className="h-5 w-5" aria-hidden />
                Stop Camera
              </button>
            ) : (
              <button
                onClick={startScanner}
                disabled={startingCamera}
                className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-teal text-base font-bold text-white shadow-card transition active:scale-[0.98] hover:bg-teal-deep disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
              >
                {startingCamera ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                ) : (
                  <ScanLine className="h-5 w-5" aria-hidden />
                )}
                {startingCamera ? 'Starting camera…' : 'Start Camera Scan'}
              </button>
            )}

            <div className="rounded-3xl bg-white p-5 shadow-card">
              <label htmlFor="manualId" className="text-sm font-bold text-slate-ink">
                Or enter pass ID manually
              </label>
              <div className="mt-3 flex gap-2">
                <input
                  id="manualId"
                  type="text"
                  placeholder="MQ-XXXX-XXXX"
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value.toUpperCase())}
                  className={`${inputBase} flex-1 tracking-wider`}
                />
                <button
                  onClick={() => {
                    const id = manualId.trim().toUpperCase();
                    if (/^MQ-[0-9A-F]{4}-[0-9A-F]{4}$/.test(id)) {
                      lookupPatient(id);
                    } else {
                      onError('Pass IDs look like MQ-1A2B-3C4D.');
                    }
                  }}
                  className="shrink-0 rounded-2xl bg-mint px-5 text-sm font-bold text-teal-deep transition active:scale-95 hover:bg-teal hover:text-white"
                >
                  Open
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Patient identity header */}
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
                  {profile.munqidh_id}
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="font-semibold text-slate-soft">ID Number</dt>
                <dd className="text-right font-bold text-slate-ink">{profile.national_id}</dd>
              </dl>
              <button
                onClick={() => {
                  setProfile(null);
                  setManualId('');
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-mint px-4 py-2 text-sm font-bold text-teal-deep transition active:scale-95 hover:bg-teal hover:text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                Scan another patient
              </button>
            </section>

            {/* Clinical form */}
            <section className="rounded-3xl bg-white p-5 shadow-card">
              <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-wider text-slate-ink">
                <Stethoscope className="h-5 w-5 text-teal" aria-hidden />
                Clinical Update
              </h2>

              <div className="mt-5 space-y-5">
                <div>
                  <label htmlFor="bloodType" className="mb-2 block text-sm font-bold text-slate-ink">
                    Blood Type
                  </label>
                  <select
                    id="bloodType"
                    value={bloodType}
                    onChange={(e) => {
                      setBloodType(e.target.value);
                      setFieldError(null);
                    }}
                    className={`${inputBase} ${fieldError ? 'border-coral' : 'border-transparent'}`}
                  >
                    <option value="">Select blood type…</option>
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="allergies" className="mb-2 block text-sm font-bold text-slate-ink">
                    Critical Allergies
                  </label>
                  <textarea
                    id="allergies"
                    rows={3}
                    placeholder="e.g. Penicillin (anaphylaxis), peanuts — or type “None”"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    className={`${inputBase} resize-none ${
                      allergies && !allergies.toLowerCase().includes('none')
                        ? 'border-coral'
                        : 'border-transparent'
                    }`}
                  />
                  {allergies && !allergies.toLowerCase().includes('none') && (
                    <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-coral">
                      <AlertTriangle className="h-4 w-4" aria-hidden />
                      Will be flagged as a critical alert on the patient\u2019s card.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="conditions" className="mb-2 block text-sm font-bold text-slate-ink">
                    Chronic Conditions / Medications
                  </label>
                  <textarea
                    id="conditions"
                    rows={3}
                    placeholder="e.g. Type 1 diabetes — insulin 10u morning"
                    value={conditions}
                    onChange={(e) => setConditions(e.target.value)}
                    className={`${inputBase} resize-none border-transparent`}
                  />
                </div>

                <div className="rounded-2xl bg-mint p-4">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-deep">
                    <Phone className="h-4 w-4" aria-hidden />
                    Emergency Contact
                  </p>
                  <div className="mt-3 space-y-3">
                    <input
                      id="contactName"
                      type="text"
                      placeholder="Contact name"
                      aria-label="Emergency contact name"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className={inputBase}
                    />
                    <input
                      id="contactPhone"
                      type="tel"
                      inputMode="tel"
                      placeholder="Contact phone"
                      aria-label="Emergency contact phone"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                </div>

                {fieldError && (
                  <p role="alert" className="text-sm font-semibold text-coral">{fieldError}</p>
                )}

                {savedJustNow && (
                  <p className="flex items-center gap-2 rounded-2xl bg-teal/10 px-4 py-3 text-sm font-bold text-teal-deep">
                    <BadgeCheck className="h-5 w-5" aria-hidden />
                    Saved. The patient\u2019s card is updated instantly.
                  </p>
                )}

                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-teal text-lg font-bold text-white shadow-card transition active:scale-[0.98] hover:bg-teal-deep disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
                >
                  {saving ? 'Saving…' : 'Save Clinical Record'}
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
