import { ENV_LABEL } from '../config';

/** On every page: nobody must mistake staging for the real thing. */
export function EnvBanner() {
  if (!ENV_LABEL) return null;
  return (
    <div className="env-banner" role="note">
      {ENV_LABEL}
    </div>
  );
}
