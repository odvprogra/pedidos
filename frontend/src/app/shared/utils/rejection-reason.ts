export type RejectionReason = 'OUT_OF_STOCK' | 'CLOSING' | 'TOO_BUSY';

export const REJECTION_REASONS: RejectionReason[] = ['OUT_OF_STOCK', 'CLOSING', 'TOO_BUSY'];

export const REJECTION_REASON_LABELS: Record<RejectionReason, string> = {
  OUT_OF_STOCK: 'Se agotó un producto',
  CLOSING: 'El local está por cerrar',
  TOO_BUSY: 'Hay demasiados pedidos',
};
