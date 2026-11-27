import { useCallback, useState } from 'react';
import { Landing, type Role } from '@/screens/Landing';
import { CreateProfile } from '@/screens/CreateProfile';
import { QrPass } from '@/screens/QrPass';
import { EditInfo } from '@/screens/EditInfo';
import { DoctorPortal } from '@/screens/DoctorPortal';
import { Toast, type ToastKind } from '@/components/Toast';
import { InstallBanner } from '@/components/InstallBanner';

import type { MunqidhProfile } from '@/lib/munqidh';

type Screen =
  | { name: 'landing' }
  | { name: 'create' }
  | { name: 'pass'; munqidhId: string }
  | { name: 'edit'; profile: MunqidhProfile }
  | { name: 'doctor' };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'landing' });
  const [toast, setToast] = useState<{ kind: ToastKind; message: string } | null>(null);

  const showError = useCallback((message: string) => {
    setToast({ kind: 'error', message });
  }, []);
  const showNotice = useCallback((message: string) => {
    setToast({ kind: 'success', message });
  }, []);

  const handleChoose = (role: Role) => {
    if (role === 'patient') {
      setScreen({ name: 'create' });
    } else {
      setScreen({ name: 'doctor' });
    }
  };

  const handleCreated = (munqidhId: string) => {
    setScreen({ name: 'pass', munqidhId });
    showNotice('Your Munqidh pass is ready.');
  };

  const handleEditInfo = async (munqidhId: string) => {
    try {
      const response = await fetch(`http://localhost:5000/api/profiles/${munqidhId}`);
      if (!response.ok) throw new Error('Failed to fetch profile');
      const data = await response.json();

      if (!data) {
        showError('Could not load your profile for editing.');
        return;
      }
      setScreen({ name: 'edit', profile: data as MunqidhProfile });
    } catch (error) {
      showError('Could not load your profile for editing.');
    }
  };

  return (
    <div className="mx-auto min-h-dvh w-full max-w-md bg-offwhite sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-[2.5rem] sm:overflow-hidden sm:shadow-lifted">
      {screen.name === 'landing' && <Landing onChoose={handleChoose} />}

      {screen.name === 'create' && (
        <CreateProfile
          onCreated={handleCreated}
          onBack={() => setScreen({ name: 'landing' })}
          onError={showError}
        />
      )}

      {screen.name === 'pass' && (
        <QrPass
          key={screen.munqidhId}
          munqidhId={screen.munqidhId}
          onEditInfo={() => handleEditInfo(screen.munqidhId)}
          onBack={() => setScreen({ name: 'landing' })}
          onError={showError}
        />
      )}

      {screen.name === 'edit' && (
        <EditInfo
          key={screen.profile.id}
          profile={screen.profile}
          onSaved={() => {
            setScreen({ name: 'pass', munqidhId: screen.profile.munqidh_id });
            showNotice('Your info was updated.');
          }}
          onCancel={() => setScreen({ name: 'pass', munqidhId: screen.profile.munqidh_id })}
          onError={showError}
        />
      )}

      {screen.name === 'doctor' && (
        <DoctorPortal
          onBack={() => setScreen({ name: 'landing' })}
          onError={showError}
          onNotice={showNotice}
        />
      )}

      {toast && (
        <Toast kind={toast.kind} message={toast.message} onDismiss={() => setToast(null)} />
      )}

      <InstallBanner />
    </div>
  );
}
