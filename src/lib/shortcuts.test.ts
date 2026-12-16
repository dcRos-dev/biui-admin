import { describe, expect, it } from 'vitest';
import { shortcutFor } from './shortcuts';

const press = (key: string, extra: Partial<Parameters<typeof shortcutFor>[0]> = {}) =>
  shortcutFor({ key, ctrlKey: false, metaKey: false, altKey: false, target: document.body, ...extra });

describe('shortcutFor', () => {
  it('A, R, N and Esc', () => {
    expect(press('a')).toBe('approve');
    expect(press('A')).toBe('approve');
    expect(press('r')).toBe('reject');
    expect(press('n')).toBe('next');
    expect(press('Escape')).toBe('escape');
    expect(press('x')).toBeNull();
  });
  it('leaves the browser shortcuts alone', () => {
    expect(press('r', { ctrlKey: true })).toBeNull();
    expect(press('a', { metaKey: true })).toBeNull();
  });
  it('a checkbox or a button in focus does not stop the shortcuts', () => {
    const box = document.createElement('input');
    box.type = 'checkbox';
    const button = document.createElement('button');
    expect(press('a', { target: box })).toBe('approve');
    expect(press('n', { target: button })).toBe('next');
  });
  it('does not fire while typing, except Esc', () => {
    const input = document.createElement('input');
    const area = document.createElement('textarea');
    expect(press('a', { target: input })).toBeNull();
    expect(press('n', { target: area })).toBeNull();
    expect(press('Escape', { target: area })).toBe('escape');
  });
});
