import { useEffect, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { isApiError } from '../api/errors';
import type { ConfirmedSession, MfaSetup } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { Logo } from '../components/Logo';
import { Notice } from '../components/Notice';
import { useI18n } from '../i18n';
import { downloadText, recoveryFileText } from '../lib/recovery';

type Step =
  | { name: 'credentials' }
  | { name: 'code'; mfaToken: string }
  | { name: 'activation'; setupToken: string }
  | { name: 'enroll'; setupToken: string; setup: MfaSetup }
  | { name: 'recovery'; confirmed: ConfirmedSession; setup: MfaSetup };

/** The only sign-in screen: password, then the code; first access included. */
export function LoginPage() {
  const { status, signIn, endReason } = useAuth();
  const { t, error } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const target = (location.state as { from?: string } | null)?.from ?? '/';
  const [step, setStep] = useState<Step>({ name: 'credentials' });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated' && step.name !== 'recovery') {
    return <Navigate to={target} replace />;
  }

  const fail = (e: unknown) => {
    if (isApiError(e, 'MFA_TOKEN_INVALID')) {
      setStep({ name: 'credentials' });
    }
    setMessage(error(e));
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const enter = (session: Parameters<typeof signIn>[0]) => {
    signIn(session);
    navigate(target, { replace: true });
  };

  return (
    <main className="login">
      <h1 aria-label={t('app.name')}>
        <Logo width={150} />
        <span className="badge">Admin</span>
      </h1>
      {endReason === 'IDLE' && <Notice kind="info">{t('login.idleEnded')}</Notice>}
      {endReason === 'EXPIRED' && <Notice kind="info">{t('login.sessionEnded')}</Notice>}
      {message && <Notice kind="error">{message}</Notice>}

      {step.name === 'credentials' && (
        <CredentialsForm
          busy={busy}
          onSubmit={(email, password) =>
            run(async () => {
              const next = await authApi.login(email, password);
              setStep(
                next.step === 'MFA_REQUIRED'
                  ? { name: 'code', mfaToken: next.mfaToken }
                  : { name: 'activation', setupToken: next.setupToken },
              );
            })
          }
        />
      )}

      {step.name === 'code' && (
        <CodeForm
          busy={busy}
          onBack={() => setStep({ name: 'credentials' })}
          onSubmit={(proof) =>
            run(async () => {
              const session = await authApi.verify(step.mfaToken, proof);
              enter(session);
            })
          }
        />
      )}

      {step.name === 'activation' && (
        <ActivationForm
          busy={busy}
          onSubmit={(activationCode) =>
            run(async () => {
              const setup = await authApi.setup(step.setupToken, activationCode);
              setStep({ name: 'enroll', setupToken: step.setupToken, setup });
            })
          }
        />
      )}

      {step.name === 'enroll' && (
        <EnrollForm
          setup={step.setup}
          busy={busy}
          onSubmit={(code) =>
            run(async () => {
              const confirmed = await authApi.confirm(step.setupToken, code);
              setStep({ name: 'recovery', confirmed, setup: step.setup });
            })
          }
        />
      )}

      {step.name === 'recovery' && (
        <RecoveryCodes
          confirmed={step.confirmed}
          setup={step.setup}
          onDone={() => enter(step.confirmed)}
        />
      )}
    </main>
  );
}

function CredentialsForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (email: string, password: string) => void;
}) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(email.trim(), password);
  };
  return (
    <form onSubmit={submit} className="card form">
      <h2>{t('login.title')}</h2>
      <label>
        {t('login.email')}
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
      </label>
      <label>
        {t('login.password')}
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      <button type="submit" disabled={busy}>
        {t('login.next')}
      </button>
    </form>
  );
}

function CodeForm({
  busy,
  onSubmit,
  onBack,
}: {
  busy: boolean;
  onSubmit: (proof: { code: string } | { recoveryCode: string }) => void;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const [recovery, setRecovery] = useState(false);
  const [value, setValue] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = value.replace(/\s+/g, '');
    onSubmit(recovery ? { recoveryCode: clean } : { code: clean });
  };
  return (
    <form onSubmit={submit} className="card form">
      <h2>{recovery ? t('login.recoveryTitle') : t('login.codeTitle')}</h2>
      <p className="hint">{recovery ? t('login.recoveryHint') : t('login.codeHint')}</p>
      <label>
        {recovery ? t('login.recoveryCode') : t('login.code')}
        <input
          key={recovery ? 'recovery' : 'code'}
          type="text"
          inputMode={recovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          maxLength={recovery ? 40 : 6}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
          autoFocus
        />
      </label>
      <button type="submit" disabled={busy}>
        {t('login.verify')}
      </button>
      <div className="links">
        <button
          type="button"
          className="link"
          onClick={() => {
            setRecovery(!recovery);
            setValue('');
          }}
        >
          {recovery ? t('login.useCode') : t('login.useRecovery')}
        </button>
        <button type="button" className="link" onClick={onBack}>
          {t('login.back')}
        </button>
      </div>
    </form>
  );
}

function ActivationForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (activationCode: string) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(value.trim());
      }}
    >
      <h2>{t('setup.title')}</h2>
      <p className="hint">{t('setup.activationHint')}</p>
      <label>
        {t('setup.activationCode')}
        <input
          type="text"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
          autoFocus
        />
      </label>
      <button type="submit" disabled={busy}>
        {t('login.next')}
      </button>
    </form>
  );
}

/** The QR is drawn here, in the browser: the secret never goes to a service. */
function EnrollForm({
  setup,
  busy,
  onSubmit,
}: {
  setup: MfaSetup;
  busy: boolean;
  onSubmit: (code: string) => void;
}) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [code, setCode] = useState('');
  useEffect(() => {
    if (canvas.current) {
      void QRCode.toCanvas(canvas.current, setup.otpauthUrl, { width: 200, margin: 1 });
    }
  }, [setup.otpauthUrl]);
  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(code.replace(/\s+/g, ''));
      }}
    >
      <h2>{t('setup.scanTitle')}</h2>
      <p className="hint">{t('setup.scanHint')}</p>
      <canvas ref={canvas} className="qr" aria-label={t('setup.qrLabel')} />
      <p className="hint">{t('setup.manual')}</p>
      <code className="secret">{setup.secret}</code>
      <label>
        {t('setup.firstCode')}
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
      </label>
      <button type="submit" disabled={busy}>
        {t('setup.activate')}
      </button>
    </form>
  );
}

/** Shown once: the way in is only open after the codes are saved. */
function RecoveryCodes({
  confirmed,
  setup,
  onDone,
}: {
  confirmed: ConfirmedSession;
  setup: MfaSetup;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [downloaded, setDownloaded] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <section className="card form">
      <h2>{t('setup.recoveryTitle')}</h2>
      <p className="hint">{t('setup.recoveryHint')}</p>
      <ul className="codes">
        {confirmed.recoveryCodes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          downloadText(
            'biui-admin-recovery-codes.txt',
            recoveryFileText(confirmed.recoveryCodes, setup.account, setup.issuer),
          );
          setDownloaded(true);
        }}
      >
        {t('setup.download')}
      </button>
      <label className="check">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
          disabled={!downloaded}
        />{' '}
        {t('setup.saved')}
      </label>
      <button type="button" onClick={onDone} disabled={!saved}>
        {t('setup.enter')}
      </button>
    </section>
  );
}
