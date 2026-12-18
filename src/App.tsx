import { useEffect, useRef, useState } from 'react';
import type {
  BackupData,
  Account,
  Goal,
  LogEntry,
  RecurringSchedule,
  ScheduleFrequency,
  SpendBucket,
} from './types';
import { GoalCard } from './components/GoalCard';

const STORAGE_KEY = 'seybings_v1';
const LEGACY_STORAGE_KEY = 'personal_savings_v1';
const DEFAULT_ACCOUNT: Account = { id: 'pbn', name: 'PBN', balance: 3700 };

const DEFAULT_GOALS: Goal[] = [
  { id: '1', name: 'Emergency Fund', target: 10000, saved: 2500, balances: { [DEFAULT_ACCOUNT.id]: 2500 }, includeInTotals: true, status: 'active' },
  { id: '2', name: 'New Gear', target: 5000, saved: 1200, balances: { [DEFAULT_ACCOUNT.id]: 1200 }, includeInTotals: true, status: 'active' },
];

interface SavingsData {
  accounts: Account[];
  goals: Goal[];
  logs: LogEntry[];
  buckets: SpendBucket[];
  schedules: RecurringSchedule[];
  hideAmounts: boolean;
  lastTransaction?: TransactionSnapshot;
}

interface TransactionSnapshot {
  accounts: Account[];
  goals: Goal[];
  logs: LogEntry[];
  buckets: SpendBucket[];
  schedules: RecurringSchedule[];
}

interface ScheduleEditValues {
  id: string;
  name: string;
  amount: string;
  accountId: string;
  frequency: ScheduleFrequency;
  nextDate: string;
  goalId: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallPlatform = 'ios' | 'android' | 'desktop' | 'other';
type AppPage = 'overview' | 'money' | 'reminders' | 'goals';

const APP_PAGES: { id: AppPage; label: string; kicker: string; title: string; description: string }[] = [
  {
    id: 'overview',
    label: 'Overview',
    kicker: 'YOUR OVERVIEW',
    title: 'Your money at a glance',
    description: 'Check your total and jump to the section you need.',
  },
  {
    id: 'money',
    label: 'Money Locations',
    kicker: 'MONEY LOCATIONS',
    title: 'Your accounts and spending',
    description: 'Manage balances, transfers, and money set aside for spending.',
  },
  {
    id: 'reminders',
    label: 'Deposit Reminders',
    kicker: 'DEPOSIT REMINDERS',
    title: 'Plan your deposits',
    description: 'Set reminders and record deposits when they actually happen.',
  },
  {
    id: 'goals',
    label: 'Your Goals',
    kicker: 'YOUR GOALS',
    title: 'Make progress on what matters',
    description: 'Create savings goals and track the money set aside for each one.',
  },
];

function isAppRunningStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || ('standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
}

function getInstallPlatform(): InstallPlatform {
  const userAgent = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  if (/Macintosh|Windows|Linux|X11/i.test(userAgent)) return 'desktop';
  return 'other';
}

function normalizeGoals(goals: BackupData['goals'], accounts: Account[]): Goal[] {
  const accountIds = new Set(accounts.map((account) => account.id));
  return goals.map((goal) => {
    const balances = Object.fromEntries(
      Object.entries(goal.balances ?? {})
        .filter(([id, amount]) => accountIds.has(id) && Number.isFinite(amount) && amount >= 0),
    );
    const previousSaved = Number.isFinite(goal.saved) && goal.saved >= 0 ? goal.saved : 0;
    if (Object.values(balances).every((amount) => amount === 0) && previousSaved > 0 && accounts[0]) {
      balances[accounts[0].id] = previousSaved;
    }
    const saved = Object.values(balances).reduce((sum, amount) => sum + amount, 0);
    const status = ['active', 'paused', 'completed', 'archived'].includes(goal.status ?? '')
      ? goal.status
      : 'active';
    return {
      id: goal.id,
      name: goal.name,
      target: goal.target,
      saved,
      balances,
      dueDate: typeof goal.dueDate === 'string' ? goal.dueDate : undefined,
      includeInTotals: goal.includeInTotals !== false,
      status,
    };
  });
}

function normalizeAccounts(
  accounts: BackupData['accounts'],
  goals: Goal[],
  legacyGoals: BackupData['goals'] = [],
): Account[] {
  const savedAccounts = Array.isArray(accounts)
    ? accounts.filter((account) => account && typeof account.id === 'string' && typeof account.name === 'string')
    : [];
  const normalized = savedAccounts.map((account) => ({
    id: account.id,
    name: account.name,
    balance: typeof account.balance === 'number' && Number.isFinite(account.balance) && account.balance >= 0
      ? account.balance
      : legacyGoals.some((goal) => goal.balances && Object.hasOwn(goal.balances, account.id))
        ? legacyGoals.reduce((sum, goal) => sum + (goal.balances?.[account.id] ?? 0), 0)
        : account.id === savedAccounts[0]?.id
          ? goals.reduce((sum, goal) => sum + goal.saved, 0)
          : 0,
  }));
  if (Array.isArray(accounts) && accounts.length === 0) return [];
  return normalized.length > 0
    ? normalized
    : [{
      ...DEFAULT_ACCOUNT,
      balance: goals.reduce((sum, goal) => sum + goal.saved, 0),
    }];
}

function normalizeBuckets(buckets: BackupData['buckets'], accounts: Account[]): SpendBucket[] {
  if (!Array.isArray(buckets)) return [];
  const accountIds = new Set(accounts.map((account) => account.id));
  return buckets.filter((bucket) => (
    bucket
    && typeof bucket.id === 'string'
    && typeof bucket.name === 'string'
    && Number.isFinite(bucket.amount)
    && bucket.amount > 0
    && accountIds.has(bucket.accountId)
  )).map((bucket) => ({
    ...bucket,
    saved: typeof bucket.saved === 'number' && Number.isFinite(bucket.saved) && bucket.saved >= 0
      ? Math.min(bucket.amount, bucket.saved)
      : 0,
    spent: typeof bucket.spent === 'number' && Number.isFinite(bucket.spent) && bucket.spent >= 0
      ? bucket.spent
      : 0,
    dueDate: typeof bucket.dueDate === 'string' ? bucket.dueDate : undefined,
    reserveRemaining: bucket.reserveRemaining === true,
    category: typeof bucket.category === 'string' ? bucket.category : '',
    color: typeof bucket.color === 'string' ? bucket.color : 'blue',
  }));
}

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function nextScheduleDate(value: string, frequency: ScheduleFrequency): string {
  const next = parseLocalDate(value);
  if (frequency === 'daily') next.setDate(next.getDate() + 1);
  if (frequency === 'weekly') next.setDate(next.getDate() + 7);
  if (frequency === 'monthly') {
    const day = next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
  }
  if (frequency === 'payday_15') {
    const currentDay = next.getDate();
    next.setDate(1);
    if (currentDay >= 15) next.setMonth(next.getMonth() + 1);
    next.setDate(15);
  }
  if (frequency === 'payday_30') {
    const currentLastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    const currentDay = next.getDate();
    next.setDate(1);
    if (currentDay >= Math.min(30, currentLastDay)) next.setMonth(next.getMonth() + 1);
    next.setDate(Math.min(30, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
  }
  return localDateKey(next);
}

function normalizeSchedules(schedules: BackupData['schedules'], accounts: Account[], goals: Goal[]): RecurringSchedule[] {
  if (!Array.isArray(schedules)) return [];
  const accountIds = new Set(accounts.map((account) => account.id));
  const goalIds = new Set(goals.map((goal) => goal.id));
  const frequencies: ScheduleFrequency[] = ['daily', 'weekly', 'payday_15', 'payday_30', 'monthly'];
  return schedules.filter((schedule) => (
    schedule
    && typeof schedule.id === 'string'
    && typeof schedule.name === 'string'
    && Number.isFinite(schedule.amount)
    && schedule.amount > 0
    && accountIds.has(schedule.accountId)
    && frequencies.includes(schedule.frequency)
    && (!schedule.goalId || goalIds.has(schedule.goalId))
    && /^\d{4}-\d{2}-\d{2}$/.test(schedule.nextDate)
  )).map((schedule) => ({ ...schedule, active: schedule.active !== false }));
}

function ActivityList({ logs, hideAmounts }: { logs: LogEntry[]; hideAmounts: boolean }) {
  if (logs.length === 0) return <p className="helper-text">No activity recorded yet.</p>;
  return (
    <div className="activity-list">
      {logs.map((log) => (
        <div className="activity-row" key={log.id}>
          <div>
            <strong>{log.goalName}</strong>
            <span>{log.detail ? `${log.detail} · ` : ''}{log.accountName ? `${log.accountName} · ` : ''}{log.date}</span>
          </div>
          <strong className={log.amount >= 0 ? 'activity-positive' : 'activity-negative'}>
            {log.amount >= 0 ? '+' : '−'}{hideAmounts ? '₱••••' : `₱${Math.abs(log.amount).toLocaleString()}`}
          </strong>
        </div>
      ))}
    </div>
  );
}

function loadData(): SavingsData {
  const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) {
    return {
      accounts: [DEFAULT_ACCOUNT],
      goals: DEFAULT_GOALS,
      logs: [],
      buckets: [],
      schedules: [],
      hideAmounts: false,
    };
  }

  const stored = JSON.parse(raw) as Partial<BackupData>;
  const rawGoals = Array.isArray(stored.goals) ? stored.goals : DEFAULT_GOALS;
  const accounts = normalizeAccounts(stored.accounts, [], rawGoals);
  const goals = normalizeGoals(rawGoals, accounts);
  const allocatedByAccount = new Map<string, number>();
  for (const goal of goals) {
    for (const [accountId, amount] of Object.entries(goal.balances)) {
      allocatedByAccount.set(accountId, (allocatedByAccount.get(accountId) ?? 0) + amount);
    }
  }
  const normalizedAccounts = accounts.map((account) => ({
    ...account,
    balance: Math.max(account.balance, allocatedByAccount.get(account.id) ?? 0),
  }));
  const buckets = normalizeBuckets(stored.buckets, normalizedAccounts);
  const bucketSavedByAccount = new Map<string, number>();
  for (const bucket of buckets) {
    bucketSavedByAccount.set(
      bucket.accountId,
      (bucketSavedByAccount.get(bucket.accountId) ?? 0) + bucket.saved,
    );
  }
  const fundedAccounts = normalizedAccounts.map((account) => ({
    ...account,
    balance: Math.max(account.balance, (allocatedByAccount.get(account.id) ?? 0) + (bucketSavedByAccount.get(account.id) ?? 0)),
  }));
  return {
    accounts: fundedAccounts,
    goals,
    logs: Array.isArray(stored.logs) ? stored.logs : [],
    buckets,
    schedules: normalizeSchedules(stored.schedules, fundedAccounts, goals),
    hideAmounts: stored.hideAmounts === true,
  };
}

export default function App() {
  const [data, setData] = useState<SavingsData>(loadData);
  const [activePage, setActivePage] = useState<AppPage>('overview');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isAppInstalled, setIsAppInstalled] = useState(isAppRunningStandalone);
  const [showInstallBanner, setShowInstallBanner] = useState(() => !isAppRunningStandalone());
  const [showInstallInstructions, setShowInstallInstructions] = useState(false);
  const [installError, setInstallError] = useState('');
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newGoalDueDate, setNewGoalDueDate] = useState('');
  const [newAccountName, setNewAccountName] = useState('');
  const [moneyAmounts, setMoneyAmounts] = useState<Record<string, string>>({});
  const [bucketName, setBucketName] = useState('');
  const [bucketAmount, setBucketAmount] = useState('');
  const [bucketDueDate, setBucketDueDate] = useState('');
  const [bucketCategory, setBucketCategory] = useState('');
  const [bucketReserveRemaining, setBucketReserveRemaining] = useState(false);
  const [bucketMoneyAmounts, setBucketMoneyAmounts] = useState<Record<string, string>>({});
  const [bucketAccountId, setBucketAccountId] = useState(data.accounts[0]?.id ?? '');
  const [transferFromId, setTransferFromId] = useState(data.accounts[0]?.id ?? '');
  const [transferToId, setTransferToId] = useState(data.accounts[1]?.id ?? '');
  const [transferAmount, setTransferAmount] = useState('');
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleAmount, setScheduleAmount] = useState('');
  const [scheduleAccountId, setScheduleAccountId] = useState(data.accounts[0]?.id ?? '');
  const [scheduleGoalId, setScheduleGoalId] = useState('');
  const [scheduleFrequency, setScheduleFrequency] = useState<ScheduleFrequency>('payday_15');
  const [scheduleNextDate, setScheduleNextDate] = useState(localDateKey());
  const [scheduleEdit, setScheduleEdit] = useState<ScheduleEditValues | null>(null);
  const [bucketError, setBucketError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [transferError, setTransferError] = useState('');
  const [scheduleError, setScheduleError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const installDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    const dialog = installDialogRef.current;
    if (showInstallInstructions && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [showInstallInstructions]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setInstallPrompt(null);
      setShowInstallBanner(false);
      setShowInstallInstructions(false);
      setInstallError('');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const requestInstall = async () => {
    if (!installPrompt) {
      setShowInstallBanner(true);
      setShowInstallInstructions(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsAppInstalled(true);
        setShowInstallBanner(false);
        setShowInstallInstructions(false);
      } else {
        setShowInstallInstructions(true);
      }
    } catch (error) {
      setInstallPrompt(null);
      setShowInstallBanner(true);
      setShowInstallInstructions(true);
      setInstallError(error instanceof Error ? error.message : 'The install prompt could not be opened.');
    }
  };

  const excludedGoalAmount = data.goals
    .filter((goal) => goal.includeInTotals === false)
    .reduce((sum, goal) => sum + goal.saved, 0);
  const totalMoney = Math.max(0, data.accounts.reduce((sum, account) => sum + account.balance, 0) - excludedGoalAmount);
  const formattedAmount = (amount: number) => data.hideAmounts ? '₱••••' : `₱${amount.toLocaleString()}`;
  const activeTransferFromId = data.accounts.some((account) => account.id === transferFromId)
    ? transferFromId
    : data.accounts[0]?.id ?? '';
  const activeTransferToId = data.accounts.some((account) => account.id === transferToId && account.id !== activeTransferFromId)
    ? transferToId
    : data.accounts.find((account) => account.id !== activeTransferFromId)?.id ?? '';
  const activeBucketAccountId = data.accounts.some((account) => account.id === bucketAccountId)
    ? bucketAccountId
    : data.accounts[0]?.id ?? '';
  const activeScheduleAccountId = data.accounts.some((account) => account.id === scheduleAccountId)
    ? scheduleAccountId
    : data.accounts[0]?.id ?? '';
  const reservedForAccount = (accountId: string) => {
    const goalFunds = data.goals.reduce((sum, goal) => sum + (goal.balances[accountId] ?? 0), 0);
    const bucketFunds = data.buckets
      .filter((bucket) => bucket.accountId === accountId)
      .reduce(
        (sum, bucket) => sum + bucket.saved
          + (bucket.reserveRemaining ? Math.max(0, bucket.amount - bucket.saved - bucket.spent) : 0),
        0,
      );
    return goalFunds + bucketFunds;
  };
  const availableForAccount = (accountId: string) => (
    (data.accounts.find((account) => account.id === accountId)?.balance ?? 0) - reservedForAccount(accountId)
  );
  const totalSetAside = data.accounts.reduce((sum, account) => sum + reservedForAccount(account.id), 0);
  const totalAvailable = data.accounts.reduce((sum, account) => sum + Math.max(0, availableForAccount(account.id)), 0);
  const activeGoals = data.goals.filter((goal) => !goal.status || goal.status === 'active').length;
  const currentPage = APP_PAGES.find((page) => page.id === activePage) ?? APP_PAGES[0];

  const commitTransaction = (update: (current: SavingsData) => SavingsData) => {
    setData((current) => ({
      ...update(current),
      lastTransaction: {
        accounts: current.accounts,
        goals: current.goals,
        logs: current.logs,
        buckets: current.buckets,
        schedules: current.schedules,
      },
    }));
  };

  const undoLastTransaction = () => {
    setData((current) => {
      if (!current.lastTransaction) return current;
      return {
        ...current,
        ...current.lastTransaction,
        lastTransaction: undefined,
      };
    });
  };

  const addGoal = (event: React.FormEvent) => {
    event.preventDefault();
    const target = Number(newTarget);
    if (!newName.trim() || !Number.isFinite(target) || target <= 0) return;

    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      goals: [...current.goals, {
        id: crypto.randomUUID(),
        name: newName.trim(),
        target,
        saved: 0,
        balances: Object.fromEntries(current.accounts.map((account) => [account.id, 0])),
        dueDate: newGoalDueDate || undefined,
        includeInTotals: true,
        status: 'active',
      }],
    }));
    setNewName('');
    setNewTarget('');
    setNewGoalDueDate('');
  };

  const addAccount = (event: React.FormEvent) => {
    event.preventDefault();
    const name = newAccountName.trim();
    if (!name) return;
    if (data.accounts.some((account) => account.name.toLowerCase() === name.toLowerCase())) {
      setAccountError('An account with that name already exists.');
      return;
    }

    const account = { id: crypto.randomUUID(), name, balance: 0 };
    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      accounts: [...current.accounts, account],
      goals: current.goals.map((goal) => ({
        ...goal,
        balances: { ...goal.balances, [account.id]: 0 },
      })),
    }));
    setNewAccountName('');
    setAccountError('');
  };

  const removeAccount = (account: Account) => {
    const destination = data.accounts.find((item) => item.id !== account.id);
    const goalFunds = data.goals.reduce((sum, goal) => sum + (goal.balances[account.id] ?? 0), 0);
    const linkedBuckets = data.buckets.filter((bucket) => bucket.accountId === account.id).length;
    const linkedSchedules = data.schedules.filter((schedule) => schedule.accountId === account.id).length;
    const confirmation = destination
      ? `Remove ${account.name} and move its balance, goal allocations, buckets, and reminders into ${destination.name}?`
      : `Remove ${account.name}? This is your last account. Its ${formattedAmount(account.balance)} balance and ${formattedAmount(goalFunds)} in goal allocations will be deleted, along with ${linkedBuckets} linked ${linkedBuckets === 1 ? 'bucket' : 'buckets'} and ${linkedSchedules} ${linkedSchedules === 1 ? 'reminder' : 'reminders'}. Historical activity will be kept.`;
    if (!window.confirm(confirmation)) return;

    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      buckets: current.buckets.flatMap((bucket) => {
        if (bucket.accountId !== account.id) return [bucket];
        return destination ? [{ ...bucket, accountId: destination.id }] : [];
      }),
      schedules: current.schedules.flatMap((schedule) => {
        if (schedule.accountId !== account.id) return [schedule];
        return destination ? [{ ...schedule, accountId: destination.id }] : [];
      }),
      accounts: current.accounts
        .filter((item) => item.id !== account.id)
        .map((item) => destination && item.id === destination.id
          ? { ...item, balance: item.balance + account.balance }
          : item),
      goals: current.goals.map((goal) => {
        const transferred = goal.balances[account.id] ?? 0;
        const balances = { ...goal.balances };
        delete balances[account.id];
        if (destination) {
          balances[destination.id] = (balances[destination.id] ?? 0) + transferred;
          return { ...goal, balances };
        }
        return {
          ...goal,
          balances,
          saved: Object.values(balances).reduce((sum, amount) => sum + amount, 0),
        };
      }),
    }));
    setAccountError('');
  };

  const deleteGoal = (id: string) => {
    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      goals: current.goals.filter((goal) => goal.id !== id),
      schedules: current.schedules.map((schedule) => (
        schedule.goalId === id ? { ...schedule, goalId: undefined } : schedule
      )),
    }));
  };

  const updateGoalBalance = (goal: Goal, accountId: string, delta: number): boolean => {
    const savedInAccount = goal.balances[accountId] ?? 0;
    const account = data.accounts.find((item) => item.id === accountId);
    if (
      !account
      || !Number.isFinite(delta)
      || delta === 0
      || (delta > 0 && delta > availableForAccount(accountId))
      || (delta < 0 && Math.abs(delta) > savedInAccount)
    ) return false;

    commitTransaction((current) => ({
      ...current,
      accounts: delta < 0
        ? current.accounts.map((item) => item.id === accountId
          ? { ...item, balance: item.balance + delta }
          : item)
        : current.accounts,
      goals: current.goals.map((item) => {
        if (item.id !== goal.id) return item;
        const balances = { ...item.balances, [accountId]: savedInAccount + delta };
        return { ...item, saved: item.saved + delta, balances };
      }),
      logs: [{
        id: crypto.randomUUID(),
        goalName: goal.name,
        accountName: account.name,
        accountId,
        goalId: goal.id,
        amount: delta,
        date: new Date().toLocaleDateString(),
        kind: delta > 0 ? 'allocation' : 'spend',
      }, ...current.logs.slice(0, 19)],
    }));
    return true;
  };

  const updateGoal = (id: string, changes: Partial<Goal>) => {
    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      goals: current.goals.map((goal) => goal.id === id ? { ...goal, ...changes } : goal),
    }));
  };

  const addSchedule = (event: React.FormEvent) => {
    event.preventDefault();
    const name = scheduleName.trim() || (scheduleGoalId
      ? data.goals.find((goal) => goal.id === scheduleGoalId)?.name ?? 'Goal deposit'
      : 'Recurring deposit');
    const amount = Number(scheduleAmount);
    if (!Number.isFinite(amount) || amount <= 0 || !activeScheduleAccountId || !scheduleNextDate) {
      setScheduleError('Choose an account, date, and amount greater than zero.');
      return;
    }

    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      schedules: [...current.schedules, {
        id: crypto.randomUUID(),
        name,
        amount,
        accountId: activeScheduleAccountId,
        frequency: scheduleFrequency,
        nextDate: scheduleNextDate,
        goalId: scheduleGoalId || undefined,
        active: true,
      }],
    }));
    setScheduleName('');
    setScheduleAmount('');
    setScheduleError('');
  };

  const saveScheduleEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!scheduleEdit) return;
    const amount = Number(scheduleEdit.amount);
    if (
      !scheduleEdit.name.trim()
      || !Number.isFinite(amount)
      || amount <= 0
      || !data.accounts.some((account) => account.id === scheduleEdit.accountId)
      || !scheduleEdit.nextDate
      || (scheduleEdit.goalId && !data.goals.some((goal) => goal.id === scheduleEdit.goalId))
    ) {
      setScheduleError('Enter a name, valid amount, account, and next reminder date.');
      return;
    }

    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      schedules: current.schedules.map((schedule) => schedule.id === scheduleEdit.id
        ? {
          ...schedule,
          name: scheduleEdit.name.trim(),
          amount,
          accountId: scheduleEdit.accountId,
          frequency: scheduleEdit.frequency,
          nextDate: scheduleEdit.nextDate,
          goalId: scheduleEdit.goalId || undefined,
        }
        : schedule),
    }));
    setScheduleEdit(null);
    setScheduleError('');
  };

  const recordScheduledDeposit = (schedule: RecurringSchedule) => {
    const account = data.accounts.find((item) => item.id === schedule.accountId);
    if (!account || schedule.nextDate > localDateKey()) return;
    const goal = schedule.goalId ? data.goals.find((item) => item.id === schedule.goalId) : undefined;
    const log: LogEntry = {
      id: crypto.randomUUID(),
      goalName: goal?.name ?? schedule.name,
      accountName: account.name,
      accountId: account.id,
      goalId: goal?.id,
      amount: schedule.amount,
      date: new Date().toLocaleDateString(),
      kind: goal ? 'allocation' : 'deposit',
      detail: `Scheduled ${schedule.frequency.replace('_', '/')}`,
    };
    commitTransaction((current) => ({
      ...current,
      accounts: current.accounts.map((item) => item.id === account.id
        ? { ...item, balance: item.balance + schedule.amount }
        : item),
      goals: goal
        ? current.goals.map((item) => item.id === goal.id
          ? {
            ...item,
            saved: item.saved + schedule.amount,
            balances: { ...item.balances, [account.id]: (item.balances[account.id] ?? 0) + schedule.amount },
          }
          : item)
        : current.goals,
      logs: [log, ...current.logs.slice(0, 19)],
      schedules: current.schedules.map((item) => item.id === schedule.id
        ? { ...item, nextDate: nextScheduleDate(item.nextDate, item.frequency) }
        : item),
    }));
  };

  const transferBetweenAccounts = (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(transferAmount);
    const source = data.accounts.find((account) => account.id === activeTransferFromId);
    const destination = data.accounts.find((account) => account.id === activeTransferToId);
    if (
      !source
      || !destination
      || source.id === destination.id
      || !Number.isFinite(amount)
      || amount <= 0
      || amount > availableForAccount(source.id)
    ) {
      setTransferError("Choose two different accounts and enter an amount within the source account's available balance.");
      return;
    }

    commitTransaction((current) => ({
      ...current,
      accounts: current.accounts.map((account) => account.id === source.id
        ? { ...account, balance: account.balance - amount }
        : account.id === destination.id
          ? { ...account, balance: account.balance + amount }
          : account),
      logs: [
        {
          id: crypto.randomUUID(),
          goalName: `Transfer to ${destination.name}`,
          accountName: source.name,
          accountId: source.id,
          amount: -amount,
          date: new Date().toLocaleDateString(),
          kind: 'transfer',
          detail: `To ${destination.name}`,
        },
        {
          id: crypto.randomUUID(),
          goalName: `Transfer from ${source.name}`,
          accountName: destination.name,
          accountId: destination.id,
          amount,
          date: new Date().toLocaleDateString(),
          kind: 'transfer',
          detail: `From ${source.name}`,
        },
        ...current.logs.slice(0, 18),
      ],
    }));
    setTransferAmount('');
    setTransferError('');
  };

  const addMoney = (event: React.FormEvent, accountId: string) => {
    event.preventDefault();
    const amount = Number(moneyAmounts[accountId]);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) return;

    commitTransaction((current) => ({
      ...current,
      accounts: current.accounts.map((item) => item.id === accountId
        ? { ...item, balance: item.balance + amount }
        : item),
      logs: [{
        id: crypto.randomUUID(),
        goalName: 'Money added',
        accountName: account.name,
        accountId,
        amount,
        date: new Date().toLocaleDateString(),
        kind: 'deposit',
      }, ...current.logs.slice(0, 19)],
    }));
    setMoneyAmounts((current) => ({ ...current, [accountId]: '' }));
  };

  const spendMoney = (accountId: string) => {
    const amount = Number(moneyAmounts[accountId]);
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account || !Number.isFinite(amount) || amount <= 0 || amount > availableForAccount(accountId)) return;

    commitTransaction((current) => ({
      ...current,
      accounts: current.accounts.map((item) => item.id === accountId
        ? { ...item, balance: item.balance - amount }
        : item),
      logs: [{
        id: crypto.randomUUID(),
        goalName: 'Money spent',
        accountName: account.name,
        accountId,
        amount: -amount,
        date: new Date().toLocaleDateString(),
        kind: 'spend',
      }, ...current.logs.slice(0, 19)],
    }));
    setMoneyAmounts((current) => ({ ...current, [accountId]: '' }));
  };

  const addBucket = (event: React.FormEvent) => {
    event.preventDefault();
    const name = bucketName.trim();
    const amount = Number(bucketAmount);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      setBucketError('Enter a bucket name and an amount greater than zero.');
      return;
    }
    if (!activeBucketAccountId) {
      setBucketError('Add a money location before creating a spending bucket.');
      return;
    }
    if (bucketReserveRemaining && amount > availableForAccount(activeBucketAccountId)) {
      setBucketError('There is not enough available money to reserve this planned spend.');
      return;
    }

    setData((current) => ({
      ...current,
      lastTransaction: undefined,
      buckets: [...current.buckets, {
        id: crypto.randomUUID(),
        name,
        amount,
        saved: 0,
        spent: 0,
        accountId: activeBucketAccountId,
        dueDate: bucketDueDate || undefined,
        reserveRemaining: bucketReserveRemaining,
        category: bucketCategory.trim(),
      }],
    }));
    setBucketName('');
    setBucketAmount('');
    setBucketDueDate('');
    setBucketCategory('');
    setBucketReserveRemaining(false);
    setBucketError('');
  };

  const updateBucketFunds = (bucket: SpendBucket, delta: number): boolean => {
    const account = data.accounts.find((item) => item.id === bucket.accountId);
    const amount = Math.abs(delta);
    const accountAvailable = availableForAccount(bucket.accountId);
    if (
      !account
      || !Number.isFinite(delta)
      || delta === 0
      || (delta > 0 && (
        amount > bucket.amount - bucket.saved
        || (!bucket.reserveRemaining && amount > accountAvailable)
      ))
      || (delta < 0 && amount > bucket.saved)
    ) return false;

    commitTransaction((current) => ({
      ...current,
      accounts: delta < 0
        ? current.accounts.map((item) => item.id === bucket.accountId
          ? { ...item, balance: item.balance + delta }
          : item)
        : current.accounts,
      buckets: current.buckets.map((item) => item.id === bucket.id
        ? {
          ...item,
          saved: item.saved + delta,
          spent: item.spent + (delta < 0 ? amount : 0),
        }
        : item),
      logs: [{
          id: crypto.randomUUID(),
          goalName: bucket.name,
          accountName: account.name,
          accountId: bucket.accountId,
          bucketId: bucket.id,
          amount: delta,
          date: new Date().toLocaleDateString(),
          kind: delta < 0 ? 'spend' : 'allocation',
        }, ...current.logs.slice(0, 19)],
    }));
    return true;
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `seybings-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      try {
        const parsed = JSON.parse(String(loadEvent.target?.result)) as Partial<BackupData>;
        if (!Array.isArray(parsed.goals) || !Array.isArray(parsed.logs)) {
          throw new Error('Backup is missing goals or activity data.');
        }
        const accounts = normalizeAccounts(parsed.accounts, [], parsed.goals);
        const goals = normalizeGoals(parsed.goals, accounts);
        const allocatedByAccount = new Map<string, number>();
        for (const goal of goals) {
          for (const [accountId, amount] of Object.entries(goal.balances)) {
            allocatedByAccount.set(accountId, (allocatedByAccount.get(accountId) ?? 0) + amount);
          }
        }
        const goalFundedAccounts = accounts.map((account) => ({
          ...account,
          balance: Math.max(account.balance, allocatedByAccount.get(account.id) ?? 0),
        }));
        const buckets = normalizeBuckets(parsed.buckets, goalFundedAccounts);
        const bucketSavedByAccount = new Map<string, number>();
        for (const bucket of buckets) {
          bucketSavedByAccount.set(
            bucket.accountId,
            (bucketSavedByAccount.get(bucket.accountId) ?? 0) + bucket.saved,
          );
        }
        const normalizedAccounts = goalFundedAccounts.map((account) => ({
          ...account,
          balance: Math.max(
            account.balance,
            (allocatedByAccount.get(account.id) ?? 0) + (bucketSavedByAccount.get(account.id) ?? 0),
          ),
        }));
        setData({
          accounts: normalizedAccounts,
          goals,
          logs: parsed.logs,
          buckets,
          schedules: normalizeSchedules(parsed.schedules, normalizedAccounts, goals),
          hideAmounts: parsed.hideAmounts === true,
        });
      } catch {
        window.alert('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand">
          <img className="brand-icon" src="/icon.svg" alt="" />
          <div>
            <p className="eyebrow">YOUR MONEY, YOUR MILESTONES</p>
            <h1>Seybings</h1>
          </div>
        </div>
        <div className="header-actions">
          {!isAppInstalled && (
            <button className="primary-button install-header-button" type="button" onClick={requestInstall}>
              Install
            </button>
          )}
          <button
            className="quiet-button"
            type="button"
            aria-pressed={data.hideAmounts}
            onClick={() => setData((current) => ({ ...current, hideAmounts: !current.hideAmounts }))}
          >
            {data.hideAmounts ? 'Show amounts' : 'Hide amounts'}
          </button>
          {data.lastTransaction && (
            <button className="quiet-button" type="button" onClick={undoLastTransaction}>Undo</button>
          )}
          <button className="quiet-button" type="button" onClick={exportBackup}>Export</button>
          <button className="quiet-button" type="button" onClick={() => fileInputRef.current?.click()}>Import</button>
          <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={importBackup} hidden />
        </div>
      </header>

      {showInstallBanner && !isAppInstalled && (
        <aside className="install-banner" aria-label="Install Seybings">
          <div className="install-banner-copy">
            <p className="section-kicker">TAKE SEYBINGS WITH YOU</p>
            <strong>Add Seybings to your Home Screen</strong>
            <p>Open it like an app and keep using it offline after your first online visit.</p>
          </div>
          <div className="install-banner-actions">
            <button className="primary-button" type="button" onClick={requestInstall}>
              {installPrompt ? 'Install Seybings' : getInstallPlatform() === 'ios' ? 'How to install' : 'Install Seybings'}
            </button>
            <button
              className="text-button install-dismiss-button"
              type="button"
              aria-label="Dismiss install suggestion"
              onClick={() => setShowInstallBanner(false)}
            >
              Not now
            </button>
          </div>
        </aside>
      )}

      {showInstallInstructions && !isAppInstalled && (
        <dialog
          ref={installDialogRef}
          className="install-dialog"
          aria-labelledby="install-dialog-title"
          onCancel={() => setShowInstallInstructions(false)}
        >
            <p className="section-kicker">ADD SEYBINGS TO YOUR DEVICE</p>
            <h2 id="install-dialog-title">
              {getInstallPlatform() === 'ios' ? 'Install on iPhone or iPad' : 'Install Seybings'}
            </h2>
            {installError && <p className="install-dialog-error" role="alert">{installError}</p>}
            {getInstallPlatform() === 'ios' ? (
              <>
                <p>Safari does not allow websites to open the install prompt automatically. Add Seybings from Safari’s Share menu:</p>
                <ol>
                  <li>Open this page in <strong>Safari</strong>.</li>
                  <li>Tap the <strong>Share</strong> button.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
                </ol>
              </>
            ) : getInstallPlatform() === 'android' ? (
              <>
                <p>If the browser install prompt is unavailable, install Seybings from Chrome:</p>
                <ol>
                  <li>Open this page in <strong>Chrome</strong>.</li>
                  <li>Tap the <strong>⋮</strong> menu.</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                </ol>
              </>
            ) : (
              <>
                <p>If the browser install prompt is unavailable, use your browser’s install option:</p>
                <ol>
                  <li>Open the browser menu or address bar.</li>
                  <li>Choose <strong>Install Seybings</strong> or <strong>Install app</strong>.</li>
                </ol>
              </>
            )}
            <button
              className="quiet-button install-dialog-close"
              type="button"
              onClick={() => {
                setShowInstallInstructions(false);
                setInstallError('');
              }}
            >
              Close
            </button>
        </dialog>
      )}

      <section className="summary-card" aria-label="Total money overview">
        <div>
          <p className="section-kicker">TOTAL MONEY</p>
          <p className="total-amount" key={totalMoney}>{formattedAmount(totalMoney)}</p>
          <p className="summary-caption">
            {formattedAmount(totalSetAside)} set aside · {formattedAmount(totalAvailable)} free across {data.accounts.length} {data.accounts.length === 1 ? 'account' : 'accounts'}
          </p>
        </div>
        <div className="summary-mark" aria-hidden="true">₱</div>
      </section>

      <nav className="page-navigation" aria-label="Main navigation">
        {APP_PAGES.map((page) => (
          <button
            className={`page-navigation-button${activePage === page.id ? ' is-active' : ''}`}
            type="button"
            key={page.id}
            aria-current={activePage === page.id ? 'page' : undefined}
            onClick={() => setActivePage(page.id)}
          >
            <span>{page.label}</span>
            <small>
              {page.id === 'money' ? `${data.accounts.length} ${data.accounts.length === 1 ? 'account' : 'accounts'}`
                : page.id === 'reminders' ? `${data.schedules.length} ${data.schedules.length === 1 ? 'reminder' : 'reminders'}`
                  : page.id === 'goals' ? `${activeGoals} active ${activeGoals === 1 ? 'goal' : 'goals'}`
                    : 'Summary'}
            </small>
          </button>
        ))}
      </nav>

      <section className="page-intro" aria-live="polite" key={activePage}>
        <p className="section-kicker">{currentPage.kicker}</p>
        <h2>{currentPage.title}</h2>
        <p>{currentPage.description}</p>
      </section>

      {activePage === 'overview' && (
        <section className="overview-links" aria-label="App sections">
          {APP_PAGES.filter((page) => page.id !== 'overview').map((page) => (
            <button
              className="overview-link-card"
              type="button"
              key={page.id}
              onClick={() => setActivePage(page.id)}
            >
              <span className="overview-link-title">{page.label}</span>
              <span className="overview-link-description">{page.description}</span>
              <span className="overview-link-action">Open section <span aria-hidden="true">→</span></span>
            </button>
          ))}
        </section>
      )}

      {activePage === 'money' && (
      <section className="panel account-panel">
        <div className="section-heading">
          <div>
            <p className="section-kicker">MONEY LOCATIONS</p>
            <h2>Your accounts</h2>
          </div>
          <span className="account-count">{data.accounts.length} {data.accounts.length === 1 ? 'account' : 'accounts'}</span>
        </div>
        <div className="account-list">
          {data.accounts.length === 0 && (
            <p className="empty-state">No money locations yet. Add an account below to start tracking money.</p>
          )}
          {data.accounts.map((account) => {
            const allocated = reservedForAccount(account.id);
            const enteredAmount = Number(moneyAmounts[account.id] ?? '');
            return (
              <div className="account-entry" key={account.id}>
                <div className="account-row">
                  <span className="account-dot" aria-hidden="true" />
                  <span className="account-name">{account.name}</span>
                  <span className="account-total">{formattedAmount(account.balance)}</span>
                  <button
                    className="remove-account"
                    type="button"
                    onClick={() => removeAccount(account)}
                    aria-label={`Remove ${account.name} account`}
                    title={`Remove ${account.name}`}
                  >
                    Remove
                  </button>
                </div>
                <p className="account-balance-note">
                  {formattedAmount(Math.max(0, account.balance - allocated))} available · {formattedAmount(allocated)} set aside
                </p>
                <form className="account-money-form" onSubmit={(event) => addMoney(event, account.id)}>
                  <input
                    className="input-field"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="any"
                    required
                    aria-label={`Amount to add or spend from ${account.name}`}
                    placeholder="Amount"
                    value={moneyAmounts[account.id] ?? ''}
                    onChange={(event) => setMoneyAmounts((current) => ({
                      ...current,
                      [account.id]: event.target.value,
                    }))}
                  />
                  <button className="quiet-button" type="submit">Add money</button>
                  <button
                    className="action-button spend-button"
                    type="button"
                    disabled={!Number.isFinite(enteredAmount)
                      || enteredAmount <= 0
                      || enteredAmount > account.balance - allocated}
                    onClick={() => spendMoney(account.id)}
                  >
                    Spend
                  </button>
                </form>
                <details className="entity-history">
                  <summary>Account activity ({data.logs.filter((log) => log.accountId === account.id).length})</summary>
                  <ActivityList
                    logs={data.logs.filter((log) => log.accountId === account.id)}
                    hideAmounts={data.hideAmounts}
                  />
                </details>
              </div>
            );
          })}
        </div>
        <form className="add-account-form" onSubmit={addAccount}>
          <input
            className="input-field"
            aria-label="New account name"
            placeholder="e.g. GCash"
            value={newAccountName}
            onChange={(event) => {
              setNewAccountName(event.target.value);
              setAccountError('');
            }}
          />
          <button className="primary-button" type="submit">Add account</button>
        </form>
        {accountError && <p className="form-error" role="alert">{accountError}</p>}
        {data.accounts.length > 1 && (
          <form className="transfer-form" onSubmit={transferBetweenAccounts}>
            <p className="field-label">Transfer available money between accounts</p>
            <select
              className="input-field"
              aria-label="Transfer from account"
              value={activeTransferFromId}
              onChange={(event) => setTransferFromId(event.target.value)}
            >
              {data.accounts.map((account) => <option value={account.id} key={account.id}>{account.name}</option>)}
            </select>
            <select
              className="input-field"
              aria-label="Transfer to account"
              value={activeTransferToId}
              onChange={(event) => setTransferToId(event.target.value)}
            >
              {data.accounts.filter((account) => account.id !== activeTransferFromId)
                .map((account) => <option value={account.id} key={account.id}>{account.name}</option>)}
            </select>
            <input
              className="input-field"
              type="number"
              min="0.01"
              step="any"
              required
              aria-label="Transfer amount"
              placeholder="Amount ₱"
              value={transferAmount}
              onChange={(event) => setTransferAmount(event.target.value)}
            />
            <button className="primary-button" type="submit">Transfer</button>
          </form>
        )}
          {transferError && <p className="form-error" role="alert">{transferError}</p>}
        <p className="helper-text">Money set aside in a goal or bucket remains in this account until you spend it.</p>
        <p className="helper-text">Removing an account moves its balance and linked items to another account. Removing the last account permanently deletes its balance, goal allocations, buckets, and reminders; activity history remains.</p>

      <div className="account-buckets">
        <div className="section-heading">
          <div>
            <p className="section-kicker">PLAN WHAT TO SPEND</p>
            <h3>Your spending buckets</h3>
          </div>
          <span className="account-count">
            {formattedAmount(data.buckets.reduce((sum, bucket) => sum + bucket.saved, 0))} set aside
          </span>
        </div>
        <form className="add-bucket-form" onSubmit={addBucket}>
          <input
            className="input-field bucket-name-input"
            aria-label="Bucket name"
            placeholder="What do you need to spend on?"
            required
            value={bucketName}
            onChange={(event) => setBucketName(event.target.value)}
          />
          <input
            className="input-field bucket-amount-input"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="any"
            aria-label="Bucket savings goal"
            placeholder="Goal amount ₱"
            required
            value={bucketAmount}
            onChange={(event) => setBucketAmount(event.target.value)}
          />
          <select
            className="input-field bucket-account-select"
            aria-label="Account to spend from"
            value={activeBucketAccountId}
            onChange={(event) => setBucketAccountId(event.target.value)}
          >
            {data.accounts.map((account) => (
              <option value={account.id} key={account.id}>{account.name}</option>
            ))}
          </select>
          <input
            className="input-field"
            type="date"
            aria-label="Bucket due date"
            value={bucketDueDate}
            onChange={(event) => setBucketDueDate(event.target.value)}
          />
          <input
            className="input-field"
            aria-label="Bucket category"
            placeholder="Category (optional)"
            value={bucketCategory}
            onChange={(event) => setBucketCategory(event.target.value)}
          />
          <label className="reserve-toggle">
            <input
              type="checkbox"
              checked={bucketReserveRemaining}
              onChange={(event) => setBucketReserveRemaining(event.target.checked)}
            />
            Reserve remaining amount
          </label>
          <button className="primary-button" type="submit">Add bucket</button>
        </form>
        {bucketError && <p className="form-error" role="alert">{bucketError}</p>}
        <p className="helper-text">Each bucket is a savings goal funded from its linked account's available balance.</p>
        {data.buckets.length > 0 ? (
          <div className="bucket-list">
            {data.buckets.map((bucket) => {
              const account = data.accounts.find((item) => item.id === bucket.accountId);
              const available = availableForAccount(bucket.accountId);
              const remaining = bucket.amount - bucket.saved;
              const bucketAmountValue = Number(bucketMoneyAmounts[bucket.id] ?? '');
              const canFund = bucketAmountValue > 0
                && bucketAmountValue <= remaining
                && (bucket.reserveRemaining === true || bucketAmountValue <= available);
              const canSpend = bucketAmountValue > 0 && bucketAmountValue <= bucket.saved;
              const pct = Math.min(100, Math.round((bucket.saved / bucket.amount) * 100));
              const daysToDue = bucket.dueDate
                ? Math.ceil(
                  (new Date(`${bucket.dueDate}T00:00:00`).getTime()
                    - new Date(new Date().toDateString()).getTime()) / 86400000,
                )
                : undefined;
              return (
                <div className={`bucket-row bucket-color-${bucket.color ?? 'blue'}`} key={bucket.id}>
                  <div className="bucket-content">
                    <div className="bucket-description">
                      <strong>{bucket.name}</strong>
                      <span>
                        {account?.name ?? 'Account'} · {formattedAmount(bucket.saved)} of {formattedAmount(bucket.amount)}
                        {bucket.category ? ` · ${bucket.category}` : ''}
                        {bucket.dueDate ? ` · Due ${bucket.dueDate}${daysToDue !== undefined && daysToDue < 0 ? ' · Overdue' : daysToDue !== undefined && daysToDue <= 7 ? ' · Due soon' : ''}` : ''}
                      </span>
                      {bucket.reserveRemaining && <span className="reserve-badge">Remaining funds reserved</span>}
                    </div>
                    <div
                      className="progress-track bucket-progress"
                      role="progressbar"
                      aria-label={`${bucket.name} funding progress`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div className={`progress-fill${pct === 100 ? ' complete' : ''}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="bucket-fund-actions">
                      <input
                        className="input-field"
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="any"
                        aria-label={`Amount to add or spend for ${bucket.name}`}
                        placeholder="Amount"
                        value={bucketMoneyAmounts[bucket.id] ?? ''}
                        onChange={(event) => setBucketMoneyAmounts((current) => ({
                          ...current,
                          [bucket.id]: event.target.value,
                        }))}
                      />
                      <button
                        className="action-button add-button"
                        type="button"
                        disabled={!canFund}
                        onClick={() => {
                          const updated = updateBucketFunds(bucket, bucketAmountValue);
                          setBucketError(updated ? '' : 'That amount exceeds the available account balance or bucket goal.');
                          if (updated) setBucketMoneyAmounts((current) => ({ ...current, [bucket.id]: '' }));
                        }}
                      >
                        Add to goal
                      </button>
                      <button
                        className="action-button spend-button"
                        type="button"
                        disabled={!canSpend}
                        onClick={() => {
                          const updated = updateBucketFunds(bucket, -bucketAmountValue);
                          setBucketError(updated ? '' : 'Not enough money set aside in this bucket.');
                          if (updated) setBucketMoneyAmounts((current) => ({ ...current, [bucket.id]: '' }));
                        }}
                      >
                        Spend
                      </button>
                    </div>
                    <details className="entity-history">
                      <summary>Bucket activity ({data.logs.filter((log) => log.bucketId === bucket.id).length})</summary>
                      <ActivityList
                        logs={data.logs.filter((log) => log.bucketId === bucket.id)}
                        hideAmounts={data.hideAmounts}
                      />
                    </details>
                  </div>
                  <div className="bucket-actions">
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Remove ${bucket.name} bucket`}
                      title="Remove bucket"
                      onClick={() => setData((current) => ({
                        ...current,
                        lastTransaction: undefined,
                        buckets: current.buckets.filter((item) => item.id !== bucket.id),
                      }))}
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bucket-empty-state">No spending buckets yet. Add a goal for an expense you need to save for.</div>
        )}
      </div>
      </section>
      )}

      {activePage === 'reminders' && (
      <section className="panel schedule-panel">
        <div className="section-heading">
          <div>
            <p className="section-kicker">DEPOSIT REMINDERS</p>
            <h2>Recurring deposits</h2>
          </div>
          <span className="account-count">Reminders only</span>
        </div>
        <form className="schedule-form" onSubmit={addSchedule}>
          <input
            className="input-field"
            aria-label="Schedule name"
            placeholder="Deposit reminder"
            value={scheduleName}
            onChange={(event) => setScheduleName(event.target.value)}
          />
          <input
            className="input-field"
            type="number"
            min="0.01"
            step="any"
            required
            aria-label="Recurring deposit amount"
            placeholder="Amount ₱"
            value={scheduleAmount}
            onChange={(event) => setScheduleAmount(event.target.value)}
          />
          <select
            className="input-field"
            aria-label="Deposit frequency"
            value={scheduleFrequency}
            onChange={(event) => setScheduleFrequency(event.target.value as ScheduleFrequency)}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="payday_15">Every 15th</option>
            <option value="payday_30">Every 30th / month end</option>
            <option value="monthly">Monthly</option>
          </select>
          <select
            className="input-field"
            aria-label="Deposit account"
            value={activeScheduleAccountId}
            onChange={(event) => setScheduleAccountId(event.target.value)}
          >
            {data.accounts.map((account) => <option value={account.id} key={account.id}>{account.name}</option>)}
          </select>
          <select
            className="input-field"
            aria-label="Deposit goal (optional)"
            value={scheduleGoalId}
            onChange={(event) => setScheduleGoalId(event.target.value)}
          >
            <option value="">Deposit to account only</option>
            {data.goals.filter((goal) => goal.status === 'active')
              .map((goal) => <option value={goal.id} key={goal.id}>{goal.name}</option>)}
          </select>
          <label className="schedule-date-label">
            Next reminder
            <input
              className="input-field"
              type="date"
              required
              value={scheduleNextDate}
              onChange={(event) => setScheduleNextDate(event.target.value)}
            />
          </label>
          <button className="primary-button" type="submit">Add reminder</button>
        </form>
        {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
        <p className="helper-text">Reminders do not move money automatically. Open Seybings and record each deposit when it happens.</p>
        <div className="schedule-list">
          {data.schedules.map((schedule) => {
            const due = schedule.nextDate <= localDateKey();
            const daysToSchedule = Math.ceil(
              (parseLocalDate(schedule.nextDate).getTime() - parseLocalDate(localDateKey()).getTime()) / 86400000,
            );
            const scheduleGoal = schedule.goalId ? data.goals.find((goal) => goal.id === schedule.goalId) : undefined;
            const account = data.accounts.find((item) => item.id === schedule.accountId);
            return (
              <div className="schedule-entry" key={schedule.id}>
                <div className={`schedule-row${due ? ' is-due' : daysToSchedule <= 7 ? ' is-soon' : ''}`}>
                  <div>
                    <strong>{schedule.name}</strong>
                    <span>{formattedAmount(schedule.amount)} · {schedule.frequency.replace('_', '/')} · {account?.name ?? 'Account'}{scheduleGoal ? ` → ${scheduleGoal.name}` : ''}</span>
                    <span>{schedule.active
                      ? due
                        ? `Due ${schedule.nextDate}`
                        : daysToSchedule <= 7
                          ? `Due soon · ${schedule.nextDate}`
                          : `Next ${schedule.nextDate}`
                      : `Paused · ${schedule.nextDate}`}</span>
                  </div>
                  <div className="schedule-actions">
                    {due && schedule.active && (
                      <button className="action-button add-button" type="button" onClick={() => recordScheduledDeposit(schedule)}>
                        Record deposit
                      </button>
                    )}
                    <button
                      className="quiet-button"
                      type="button"
                      onClick={() => setScheduleEdit({
                        id: schedule.id,
                        name: schedule.name,
                        amount: String(schedule.amount),
                        accountId: schedule.accountId,
                        frequency: schedule.frequency,
                        nextDate: schedule.nextDate,
                        goalId: schedule.goalId ?? '',
                      })}
                    >
                      Edit
                    </button>
                    <button
                      className="quiet-button"
                      type="button"
                      onClick={() => setData((current) => ({
                        ...current,
                        lastTransaction: undefined,
                        schedules: current.schedules.map((item) => item.id === schedule.id
                          ? { ...item, active: !item.active }
                          : item),
                      }))}
                    >
                      {schedule.active ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Remove ${schedule.name} reminder`}
                      onClick={() => {
                        setData((current) => ({
                          ...current,
                          lastTransaction: undefined,
                          schedules: current.schedules.filter((item) => item.id !== schedule.id),
                        }));
                        if (scheduleEdit?.id === schedule.id) setScheduleEdit(null);
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
                {scheduleEdit?.id === schedule.id && (
                  <form className="schedule-edit-form" onSubmit={saveScheduleEdit}>
                    <input
                      className="input-field"
                      aria-label="Edit reminder name"
                      required
                      value={scheduleEdit.name}
                      onChange={(event) => setScheduleEdit({ ...scheduleEdit, name: event.target.value })}
                    />
                    <input
                      className="input-field"
                      type="number"
                      min="0.01"
                      step="any"
                      aria-label="Edit reminder amount"
                      required
                      value={scheduleEdit.amount}
                      onChange={(event) => setScheduleEdit({ ...scheduleEdit, amount: event.target.value })}
                    />
                    <select
                      className="input-field"
                      aria-label="Edit reminder account"
                      value={scheduleEdit.accountId}
                      onChange={(event) => setScheduleEdit({ ...scheduleEdit, accountId: event.target.value })}
                    >
                      {data.accounts.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
                    </select>
                    <select
                      className="input-field"
                      aria-label="Edit reminder frequency"
                      value={scheduleEdit.frequency}
                      onChange={(event) => setScheduleEdit({ ...scheduleEdit, frequency: event.target.value as ScheduleFrequency })}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="payday_15">Every 15th</option>
                      <option value="payday_30">Every 30th / month end</option>
                      <option value="monthly">Monthly</option>
                    </select>
                    <select
                      className="input-field"
                      aria-label="Edit reminder goal"
                      value={scheduleEdit.goalId}
                      onChange={(event) => setScheduleEdit({ ...scheduleEdit, goalId: event.target.value })}
                    >
                      <option value="">Account only</option>
                      {data.goals.map((goal) => <option value={goal.id} key={goal.id}>{goal.name}</option>)}
                    </select>
                    <input
                      className="input-field"
                      type="date"
                      aria-label="Edit next reminder date"
                      required
                      value={scheduleEdit.nextDate}
                      onChange={(event) => setScheduleEdit({ ...scheduleEdit, nextDate: event.target.value })}
                    />
                    <button className="primary-button" type="submit">Save reminder</button>
                    <button className="quiet-button" type="button" onClick={() => setScheduleEdit(null)}>Cancel</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </section>
      )}

      {activePage === 'goals' && (
      <section className="goals-section">
        <div className="section-heading">
          <div>
            <p className="section-kicker">KEEP MOVING FORWARD</p>
            <h2>Your goals</h2>
          </div>
        </div>
        <form className="add-goal-form" onSubmit={addGoal}>
          <input
            className="input-field goal-name-input"
            placeholder="New goal name"
            aria-label="New goal name"
            required
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
          />
          <input
            className="input-field goal-target-input"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="any"
            required
            placeholder="Target ₱"
            aria-label="Goal target amount"
            value={newTarget}
            onChange={(event) => setNewTarget(event.target.value)}
          />
          <input
            className="input-field goal-due-input"
            type="date"
            aria-label="Goal due date"
            value={newGoalDueDate}
            onChange={(event) => setNewGoalDueDate(event.target.value)}
          />
          <button className="primary-button" type="submit">Add goal</button>
        </form>

        <div className="goal-list">
          {data.goals.filter((goal) => !goal.status || goal.status === 'active').length > 0 ? data.goals
            .filter((goal) => !goal.status || goal.status === 'active').map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              accounts={data.accounts}
              availableTotal={totalAvailable}
              logs={data.logs.filter((log) => log.goalId === goal.id || (!log.goalId && log.goalName === goal.name))}
              hideAmounts={data.hideAmounts}
              onUpdateBalance={updateGoalBalance}
              onUpdateGoal={updateGoal}
              onDeleteGoal={deleteGoal}
            />
          )) : (
            <div className="empty-state">No goals yet. Add one above to get started.</div>
          )}
        </div>
        {data.goals.some((goal) => goal.status && goal.status !== 'active') && (
          <details className="inactive-goals">
            <summary>Paused, completed, and archived goals</summary>
            <div className="goal-list">
              {data.goals.filter((goal) => goal.status && goal.status !== 'active').map((goal) => (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  accounts={data.accounts}
                  availableTotal={totalAvailable}
                  logs={data.logs.filter((log) => log.goalId === goal.id || (!log.goalId && log.goalName === goal.name))}
                  hideAmounts={data.hideAmounts}
                  onUpdateBalance={updateGoalBalance}
                  onUpdateGoal={updateGoal}
                  onDeleteGoal={deleteGoal}
                />
              ))}
            </div>
          </details>
        )}
      </section>
      )}

      {activePage === 'overview' && (
        <section className="panel activity-panel">
          <div className="section-heading activity-heading">
            <div>
              <p className="section-kicker">LATEST UPDATES</p>
              <h2>Recent activity</h2>
            </div>
            {data.logs.length > 0 && (
              <button className="text-button" type="button" onClick={() => setData((current) => ({
                ...current,
                logs: [],
                lastTransaction: undefined,
              }))}>
                Clear
              </button>
            )}
          </div>
          <div className="activity-list">
            {data.logs.map((log) => (
              <div className="activity-row" key={log.id}>
                <div>
                  <strong>{log.goalName}</strong>
                  <span>{log.accountName ? `${log.accountName} · ` : ''}{log.date}</span>
                </div>
                <strong className={log.amount >= 0 ? 'activity-positive' : 'activity-negative'}>
                  {log.amount >= 0 ? '+' : '−'}₱{Math.abs(log.amount).toLocaleString()}
                </strong>
              </div>
            ))}
          </div>
          {data.logs.length === 0 && <p className="helper-text">No activity recorded yet.</p>}
        </section>
      )}

      <footer className="app-footer">
        <img src="/icon.svg" alt="" />
        <span>Small steps. Stronger savings.</span>
        <span className="footer-copyright">Seybings · Made for your goals</span>
      </footer>
    </main>
  );
}
