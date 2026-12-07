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
  accountId: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  balances: Record<string, number>;
}

export interface LogEntry {
  id: string;
  goalName: string;
  amount: number;
  date: string;
  accountName?: string;
}

export interface BackupData {
  goals: Array<Goal & { balances?: Record<string, number> }>;
  logs: LogEntry[];
  accounts?: Array<Omit<Account, 'balance'> & { balance?: number }>;
  buckets?: Array<Omit<SpendBucket, 'saved'> & { saved?: number }>;
}
