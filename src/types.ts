export interface Account {
  id: string;
  name: string;
  balance: number;
}

export interface SpendBucket {
  id: string;
  name: string;
  amount: number;
  saved: number;
  spent: number;
  accountId: string;
  dueDate?: string;
  reserveRemaining?: boolean;
  category?: string;
  color?: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  balances: Record<string, number>;
  dueDate?: string;
  includeInTotals?: boolean;
  status?: 'active' | 'paused' | 'completed' | 'archived';
}

export interface LogEntry {
  id: string;
  goalName: string;
  amount: number;
  date: string;
  accountName?: string;
  accountId?: string;
  goalId?: string;
  bucketId?: string;
  kind?: 'deposit' | 'spend' | 'transfer' | 'allocation';
  detail?: string;
}

export type ScheduleFrequency = 'daily' | 'weekly' | 'payday_15' | 'payday_30' | 'monthly';

export interface RecurringSchedule {
  id: string;
  name: string;
  amount: number;
  accountId: string;
  frequency: ScheduleFrequency;
  nextDate: string;
  goalId?: string;
  active: boolean;
}

export interface BackupData {
  goals: Array<Goal & {
    balances?: Record<string, number>;
    includeInTotals?: boolean;
    status?: Goal['status'];
  }>;
  logs: LogEntry[];
  accounts?: Array<Omit<Account, 'balance'> & { balance?: number }>;
  buckets?: Array<Omit<SpendBucket, 'saved'> & { saved?: number }>;
  schedules?: RecurringSchedule[];
  hideAmounts?: boolean;
}
