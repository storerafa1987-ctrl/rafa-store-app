export interface RLSContext {
  principalId: string;
  role: 'customer' | 'guest' | 'admin';
}

export interface RLSOwnedRow {
  id: string;
  ownerId: string;
}

export type RLSAction = 'select' | 'insert' | 'update' | 'delete';

export function canAccessRow(ctx: RLSContext, row: RLSOwnedRow, action: RLSAction): boolean {
  if (!ctx.principalId) return false;
  if (ctx.role === 'admin') return true;

  if (action === 'insert') {
    return row.ownerId === ctx.principalId;
  }

  return row.ownerId === ctx.principalId;
}

export function assertRowAccess(ctx: RLSContext, row: RLSOwnedRow, action: RLSAction): void {
  if (!canAccessRow(ctx, row, action)) {
    const err = new Error('Acceso denegado por política de seguridad por fila (RLS).');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
}

export function filterRowsByRLS<T extends RLSOwnedRow>(ctx: RLSContext, rows: T[]): T[] {
  return rows.filter((row) => canAccessRow(ctx, row, 'select'));
}
