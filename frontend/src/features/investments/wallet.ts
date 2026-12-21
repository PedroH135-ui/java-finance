import { money } from '../../lib/format';
export interface Goal {
  id: string;
  title: string;
  target: string;
  missing: string | null;
  percent: string | null;
}
export interface Holding {
  id: string;
  name: string;
  balance: string;
  date: string | null;
  profit: string | null;
  available: string | null;
  status: string;
  checkedAt: string;
  goal: Goal | null;
}
export interface Product {
  label: string;
  activeBalance: string;
  positions: Holding[];
}
export interface Bank {
  name: string;
  activeBalance: string;
  products: Product[];
}
export interface Wallet {
  banks: Bank[];
  partial: boolean;
  checkedAt: string | null;
  invested: string | null;
  available: string | null;
  profit: string | null;
  assigned: string | null;
  unassigned: string | null;
  assignedPercent: string | null;
}
export interface Monthly {
  month: string;
  contributions: string | null;
  withdrawals: string | null;
}
export interface Summary {
  positions: Position[];
  flows: {
    automatic: boolean;
    destination: string | null;
    id: string;
    description: string;
    amount: string;
    date: string;
    nature: string;
    instrument: string;
  }[];
  totalFlows: number;
  contributions: string;
  withdrawals: string;
  netContributions: string;
  history: Monthly[];
  suggestions: { id: string; description: string; instrument: string; nature: string }[];
}
export interface Position {
  id: string;
  name: string;
  institution: string;
  instrument: string;
  reportedValue: string;
  valueDate: string;
  version: number;
}
export const amount = (value: string | null, hidden: boolean) =>
  hidden ? '••••••' : value == null ? 'Indisponível' : money(value);
export const percent = (v: string | null) => (v == null ? '—' : String(v).replace('.', ',') + '%');
export const bankName = (s: string) =>
  /^nu pagamentos\b|^nubank\b/i.test(s)
    ? 'Nubank'
    : /^banco inter\b/i.test(s)
      ? 'Inter'
      : s || 'Banco vinculado';
export function holdings(w: Wallet) {
  return w.banks.flatMap((b) =>
    b.products.flatMap((p) => p.positions.map((h) => ({ ...h, bank: bankName(b.name), product: p.label }))),
  );
}
export type Detail = ReturnType<typeof holdings>[number];
export function shiftMonth(m: string, d: number) {
  const dt = new Date(m + '-01T00:00Z');
  dt.setUTCMonth(dt.getUTCMonth() + d);
  return dt.toISOString().slice(0, 7);
}
