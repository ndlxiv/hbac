/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: shared/contract/src/actions.ts
 * Regenerate: npm run gen:router
 *
 * 30 actions. 99_router.js reads this to dispatch and to enforce
 * auth before the handler runs, so a handler can no longer be reached by
 * forgetting its own requireAdminToken_ call.
 */

var ACTION_SPECS = {
  login: { argc: 2, auth: 'public', tokenArg: null },
  requestPasswordCode: { argc: 1, auth: 'public', tokenArg: null },
  setPasswordWithCode: { argc: 3, auth: 'public', tokenArg: null },
  getData: { argc: 1, auth: 'session', tokenArg: 0 },
  getMyProfile: { argc: 1, auth: 'session', tokenArg: 0 },
  getMyDebts: { argc: 1, auth: 'session', tokenArg: 0 },
  changePassword: { argc: 3, auth: 'session', tokenArg: 0 },
  updateMyBank: { argc: 2, auth: 'session', tokenArg: 0 },
  confirmMyPayment: { argc: 2, auth: 'session', tokenArg: 0 },
  getMyCreatedBills: { argc: 1, auth: 'session', tokenArg: 0 },
  getPendingPaymentsForOwner: { argc: 1, auth: 'session', tokenArg: 0 },
  getPendingCounts: { argc: 1, auth: 'session', tokenArg: 0 },
  reviewPayment: { argc: 4, auth: 'session', tokenArg: 0 },
  setMemberRole: { argc: 3, auth: 'admin', tokenArg: 0 },
  addMember: { argc: 2, auth: 'admin', tokenArg: 0 },
  setMemberActive: { argc: 3, auth: 'admin', tokenArg: 0 },
  updateMemberInfo: { argc: 4, auth: 'admin', tokenArg: 0 },
  adminInviteReset: { argc: 2, auth: 'admin', tokenArg: 0 },
  getPendingBills: { argc: 1, auth: 'admin', tokenArg: 0 },
  approveBill: { argc: 2, auth: 'admin', tokenArg: 0 },
  rejectBill: { argc: 3, auth: 'admin', tokenArg: 0 },
  getAllPendingPayments: { argc: 1, auth: 'admin', tokenArg: 0 },
  createBillFromFormImproved: { argc: 1, auth: 'session', tokenArg: "payload:token" },
  getDashboardData: { argc: 1, auth: 'admin', tokenArg: 0 },
  updateSettings: { argc: 2, auth: 'admin', tokenArg: 1 },
  getLogs: { argc: 2, auth: 'admin', tokenArg: 1 },
  toggleReminderTrigger: { argc: 2, auth: 'admin', tokenArg: 1 },
  toggleApprovalReport: { argc: 2, auth: 'admin', tokenArg: 1 },
  getUnpaidDebtSummary: { argc: 1, auth: 'admin', tokenArg: 0 },
  triggerBillAction: { argc: 3, auth: 'admin', tokenArg: 2 }
};
