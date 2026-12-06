export interface Account {
  id: string;
  name: string;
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
  goals: Array<Omit<Goal, 'balances'> & { balances?: Record<string, number> }>;
  logs: LogEntry[];
  accounts?: Account[];
}
