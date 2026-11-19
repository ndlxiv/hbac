import { describe, expect, it } from 'vitest';
import { landing, type LandingInput } from './bill-landing';

const base: LandingInput = { alumni: false, listPending: false, listFetching: false, draftPending: false, created: 0, hasDraft: false, opensBill: false, debtsPending: false, owes: false };
const at = (over: Partial<LandingInput>) => landing({ ...base, ...over });

describe('a member who owes money (Plan CE A3)', () => {
  it('sees what they owe, never the form, even with nothing created', () => {
    expect(at({ owes: true })).toBe('list');
  });

  it('waits to know whether they owe before choosing the form', () => {
    expect(at({ debtsPending: true })).toBe('wait');
    expect(at({ debtsPending: true, created: 1 })).toBe('list');
  });
});

describe('what the menu opens', () => {
  it('opens the form for a member with nothing created and nothing begun', () => {
    expect(at({})).toBe('form');
  });

  it('opens the list as soon as there is one khoản', () => {
    expect(at({ created: 1 })).toBe('list');
    expect(at({ created: 40, hasDraft: true })).toBe('list');
  });

  it('opens the list, with the draft line, when nothing is created but a draft waits', () => {
    expect(at({ hasDraft: true })).toBe('list');
  });

  it('never opens the form for a former member, whatever they have', () => {
    expect(at({ alumni: true })).toBe('list');
    expect(at({ alumni: true, created: 3 })).toBe('list');
    expect(at({ alumni: true, hasDraft: true })).toBe('list');
  });

  it('opens the list for a link to one khoản', () => {
    expect(at({ opensBill: true })).toBe('list');
  });
});

describe('not deciding too early', () => {
  it('waits while the list has not been read', () => {
    expect(at({ listPending: true })).toBe('wait');
    expect(at({ listPending: true, alumni: true })).toBe('wait');
  });

  it('waits for the account\'s draft before choosing the form, since a draft would make it the list', () => {
    expect(at({ draftPending: true })).toBe('wait');
    expect(at({ draftPending: true, created: 2 })).toBe('list');
  });

  it('does not send the member back to the form when the first khoản was just created', () => {
    // The cached list is still empty while the fresh one is on its way.
    expect(at({ listFetching: true, created: 0 })).toBe('wait');
    expect(at({ listFetching: false, created: 1 })).toBe('list');
  });
});
