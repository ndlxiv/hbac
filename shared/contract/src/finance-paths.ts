export const BILL_PAYMENTS_PATH = '/bills?section=payments';
export const BILL_WORK_PATH = '/bills?section=work';

export function billWorkLink(publicId: string | null): string {
  return publicId ? `${BILL_WORK_PATH}&bill=${encodeURIComponent(publicId)}` : BILL_WORK_PATH;
}
