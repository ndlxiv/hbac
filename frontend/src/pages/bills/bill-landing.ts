/**
 * What the menu's Thu/Chi (`/bills`) opens (Plan BT):
 *
 *   form  nothing created and nothing half written: the form, as the menu always opened
 *   wait  something it needs is still being read (or read again): draw a placeholder, decide later
 *   list  the list of khoản (with a line for a draft, when there is one)
 *
 * A former member (alumnus) never gets the form. A link carrying ?bill= always gets the list, since
 * it points at one khoản.
 */
export type Landing = 'form' | 'wait' | 'list';

export interface LandingInput {
  alumni: boolean;
  /** The list of the member's khoản has never been read yet. */
  listPending: boolean;
  /** It is being read again (after a khoản was just created the cached list is empty and out of date). */
  listFetching: boolean;
  /** The account's copy of a draft has never been read yet. */
  draftPending: boolean;
  created: number;
  /** A draft with something in it, from this tab or the account. */
  hasDraft: boolean;
  /** The address names a khoản to open. */
  opensBill: boolean;
  /** What the member owes has never been read yet. */
  debtsPending: boolean;
  /** They owe something, or reported a transfer not confirmed yet: "Tôi cần trả" heads the list (Plan CE A3). */
  owes: boolean;
}

export function landing(i: LandingInput): Landing {
  if (i.listPending) return 'wait';
  if (i.alumni || i.opensBill || i.created > 0) return 'list';
  // Nothing created: what they owe and whether there is a draft decide, so wait for every answer first.
  if (i.listFetching || i.draftPending || i.debtsPending) return 'wait';
  // Someone who owes money and pressed Thu/Chi came to see it, not to create a khoản (Plan CE A3).
  if (i.owes) return 'list';
  return i.hasDraft ? 'list' : 'form';
}
