import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { ApiError } from '../api/errors';
import { interpretConflict } from '../lib/conflicts';
import type { DecisionState } from '../lib/useDecision';
import { DecisionNotice } from './DecisionNotice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function render(state: DecisionState, props: { onNext?: () => void; onForce?: () => void } = {}) {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <I18nProvider>
        <DecisionNotice state={state} {...props} />
      </I18nProvider>,
    ),
  );
  return host;
}

describe('DecisionNotice', () => {
  it('says who decided first and how, and offers the next one', async () => {
    const conflict = interpretConflict(
      new ApiError(409, 'ALREADY_HANDLED', {
        handled: {
          outcome: 'APPROVED',
          by: { id: 'a', displayName: 'Anna', email: 'a@x.it' },
          at: '2026-12-16T10:00:00Z',
        },
      }),
    );
    const onNext = vi.fn();
    const onForce = vi.fn();
    const host = await render({ kind: 'conflict', conflict: conflict as never }, { onNext, onForce });
    expect(host.textContent).toContain('Anna ha già deciso: approvata');
    const buttons = [...host.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Prossimo', 'Cambia comunque']);
    await act(async () => buttons[0]?.click());
    await act(async () => buttons[1]?.click());
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onForce).toHaveBeenCalledTimes(1);
  });

  it('a product conflict lists the fields changed by someone else', async () => {
    const host = await render({
      kind: 'conflict',
      conflict: { kind: 'PRODUCT_CONFLICT', current: null, changedFields: ['name', 'producer'] },
    });
    expect(host.textContent).toContain('name, producer');
  });

  it('warns when the decision went over another ADMIN\'s claim', async () => {
    const host = await render({
      kind: 'done',
      overridden: { id: 'a', displayName: 'Anna', email: 'a@x.it' },
    });
    expect(host.textContent).toContain('Fatto.');
    expect(host.textContent).toContain('riservato a Anna');
  });

  it('an error shows its own message, never a generic one', async () => {
    const host = await render({ kind: 'error', error: new ApiError(404, 'IMAGE_NOT_FOUND') });
    expect(host.textContent).toBe('La foto non esiste più.');
  });

  it('nothing while idle', async () => {
    const host = await render({ kind: 'idle' });
    expect(host.textContent).toBe('');
  });
});
