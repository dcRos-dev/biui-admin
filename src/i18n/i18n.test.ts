import { describe, expect, it } from 'vitest';
import { ApiError, NETWORK_ERROR, codeFromBody } from '../api/errors';
import { en } from './en';
import { errorText, hasKey, translate } from './index';
import { it as itDict } from './it';

describe('dictionaries', () => {
  it('Italian and English have the same keys and no empty text', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(itDict).sort());
    for (const [key, text] of [...Object.entries(en), ...Object.entries(itDict)]) {
      expect(text.trim(), key).not.toBe('');
    }
  });
  it('the same placeholders on both sides', () => {
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    for (const key of Object.keys(itDict) as Array<keyof typeof itDict>) {
      expect(holes(en[key]), key).toBe(holes(itDict[key]));
    }
  });
  it('fills the placeholders', () => {
    expect(translate('it', 'claim.other', { name: 'Anna' })).toBe('In lavorazione da Anna');
    expect(translate('en', 'pager.page', { page: 3 })).toBe('Page 3');
  });
});

describe('texts for the codes of the photo check', () => {
  it('every reason of the backend is translated', () => {
    const reasons = [
      'LOW_CONFIDENCE', 'GALLERY', 'HAND', 'PERSON', 'MULTIPLE_OBJECTS',
      'PRODUCT_MISMATCH', 'WRONG_TYPE', 'BLURRY', 'CHECK_UNAVAILABLE', 'PROPOSED_BY_VENUE',
    ];
    for (const reason of reasons) expect(hasKey(`reviewReason.${reason}`), reason).toBe(true);
    for (const source of ['USER_UPLOAD', 'ADMIN_UPLOAD', 'LEGACY']) {
      expect(hasKey(`imageSource.${source}`), source).toBe(true);
    }
  });
});

describe('errorText', () => {
  const codes = [
    'Invalid credentials', 'MFA_REQUIRED', 'MFA_TOKEN_INVALID', 'MFA_CODE_INVALID',
    'ACTIVATION_CODE_INVALID', 'MFA_LOCKED', 'MFA_ALREADY_ACTIVE', 'MFA_SETUP_NOT_STARTED',
    'ADMIN_SESSION_INVALID', 'ADMIN_REQUEST_REJECTED', 'ADMIN_MFA_NOT_CONFIGURED',
    'ADMIN_ACCOUNT_RESTRICTED', 'ADMIN_REQUIRED', 'ALREADY_HANDLED', 'CLAIMED_BY_OTHER',
    'PRODUCT_CONFLICT', 'PRODUCT_NOT_FOUND', 'IMAGE_NOT_FOUND', 'CONTENT_FLAG_NOT_FOUND',
    'CURSOR_INVALID', 'IMAGE_NOT_READY', 'IMAGE_VINTAGE_NOT_ALLOWED', 'RATE_LIMITED', 'VALIDATION_ERROR', 'UNKNOWN_ERROR',
  ];
  it('every code of the backend has its own message in both languages', () => {
    for (const code of codes) {
      expect(hasKey(`err.${code}`), code).toBe(true);
      for (const lang of ['it', 'en'] as const) {
        const text = errorText(lang, new ApiError(400, code), {});
        expect(text, code).not.toContain('{');
        expect(text, code).not.toBe(translate(lang, 'err.UNMAPPED', { code, status: 400 }));
      }
    }
  });
  it('the lock message says how long to wait', () => {
    const text = errorText('it', new ApiError(429, 'MFA_LOCKED', {}, 900));
    expect(text).toContain('15 minuti');
  });
  it('network failure and unknown codes', () => {
    expect(errorText('it', new ApiError(0, NETWORK_ERROR))).toContain('non risponde');
    expect(errorText('it', new ApiError(500, 'WHATEVER'))).toContain('WHATEVER');
    expect(errorText('en', new Error('x'))).toContain('CLIENT');
  });
});

describe('codeFromBody', () => {
  it('takes the message code, a list is a validation error', () => {
    expect(codeFromBody({ message: 'ALREADY_HANDLED' }, 409)).toBe('ALREADY_HANDLED');
    expect(codeFromBody({ message: ['x must be a string'] }, 400)).toBe('VALIDATION_ERROR');
    expect(codeFromBody(undefined, 429)).toBe('RATE_LIMITED');
    expect(codeFromBody(undefined, 500)).toBe('UNKNOWN_ERROR');
  });
});
