import { useEffect, useRef, useState } from 'react';
import type { BackupData, Account, Goal, LogEntry, SpendBucket } from './types';
import { GoalCard } from './components/GoalCard';

const STORAGE_KEY = 'seybings_v1';
const LEGACY_STORAGE_KEY = 'personal_savings_v1';
const DEFAULT_ACCOUNT: Account = { id: 'pbn', name: 'PBN', balance: 3700 };

const DEFAULT_GOALS: Goal[] = [
  { id: '1', name: 'Emergency Fund', target: 10000, saved: 2500, balances: { [DEFAULT_ACCOUNT.id]: 2500 } },
  { id: '2', name: 'New Gear', target: 5000, saved: 1200, balances: { [DEFAULT_ACCOUNT.id]: 1200 } },
];

interface SavingsData {
  accounts: Account[];
  goals: Goal[];
  logs: LogEntry[];
  buckets: SpendBucket[];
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
    return { id: goal.id, name: goal.name, target: goal.target, saved, balances };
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
  }));
}

function loadData(): SavingsData {
  const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) {
    return { accounts: [DEFAULT_ACCOUNT], goals: DEFAULT_GOALS, logs: [], buckets: [] };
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
  return {
    accounts: normalizedAccounts,
    goals,
    logs: Array.isArray(stored.logs) ? stored.logs : [],
    buckets: normalizeBuckets(stored.buckets, normalizedAccounts),
  };
}

export default function App() {
  const [data, setData] = useState<SavingsData>(loadData);
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newAccountName, setNewAccountName] = useState('');
  const [moneyAmounts, setMoneyAmounts] = useState<Record<string, string>>({});
  const [bucketName, setBucketName] = useState('');
  const [bucketAmount, setBucketAmount] = useState('');
  const [bucketMoneyAmounts, setBucketMoneyAmounts] = useState<Record<string, string>>({});
  const [bucketAccountId, setBucketAccountId] = useState(data.accounts[0]?.id ?? '');
  const [bucketError, setBucketError] = useState('');
  const [accountError, setAccountError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const totalSaved = data.goals.reduce((sum, goal) => sum + goal.saved, 0);
  const activeBucketAccountId = data.accounts.some((account) => account.id === bucketAccountId)
    ? bucketAccountId
    : data.accounts[0]?.id ?? '';

  const addGoal = (event: React.FormEvent) => {
    event.preventDefault();
    const target = Number(newTarget);
    if (!newName.trim() || !Number.isFinite(target) || target <= 0) return;

    setData((current) => ({
      ...current,
      goals: [...current.goals, {
        id: crypto.randomUUID(),
        name: newName.trim(),
        target,
        saved: 0,
        balances: Object.fromEntries(current.accounts.map((account) => [account.id, 0])),
      }],
    }));
    setNewName('');
    setNewTarget('');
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
    if (data.accounts.length <= 1) {
      setAccountError('Keep at least one account. Add another before removing this one.');
      return;
    }
    const destination = data.accounts.find((item) => item.id !== account.id);
    if (!destination) return;
    if (!window.confirm(`Remove ${account.name} and move its money and buckets into ${destination.name}?`)) return;

    setData((current) => ({
      ...current,
      buckets: current.buckets.map((bucket) => (
        bucket.accountId === account.id ? { ...bucket, accountId: destination.id } : bucket
      )),
      accounts: current.accounts
        .filter((item) => item.id !== account.id)
        .map((item) => item.id === destination.id
          ? { ...item, balance: item.balance + account.balance }
          : item),
      goals: current.goals.map((goal) => {
        const transferred = goal.balances[account.id] ?? 0;
        const balances = { ...goal.balances, [destination.id]: (goal.balances[destination.id] ?? 0) + transferred };
        delete balances[account.id];
        return { ...goal, balances };
      }),
    }));
    setAccountError('');
  };

  const deleteGoal = (id: string) => {
    setData((current) => ({
      ...current,
      goals: current.goals.filter((goal) => goal.id !== id),
    }));
  };

  const updateGoalBalance = (goal: Goal, accountId: string, delta: number): boolean => {
    const savedInAccount = goal.balances[accountId] ?? 0;
    const account = data.accounts.find((item) => item.id === accountId);
    const savedAcrossGoals = data.goals.reduce((sum, item) => sum + (item.balances[accountId] ?? 0), 0);
    const savedInBuckets = data.buckets
      .filter((bucket) => bucket.accountId === accountId)
      .reduce((sum, bucket) => sum + bucket.saved, 0);
    if (
      !account
      || !Number.isFinite(delta)
      || delta === 0
      || (delta > 0 && delta > account.balance - savedAcrossGoals - savedInBuckets)
      || (delta < 0 && Math.abs(delta) > savedInAccount)
    ) return false;

    setData((current) => ({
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
        amount: delta,
        date: new Date().toLocaleDateString(),
      }, ...current.logs.slice(0, 19)],
    }));
    return true;
  };

  const addMoney = (event: React.FormEvent, accountId: string) => {
    event.preventDefault();
    const amount = Number(moneyAmounts[accountId]);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) return;

    setData((current) => ({
      ...current,
      accounts: current.accounts.map((item) => item.id === accountId
        ? { ...item, balance: item.balance + amount }
        : item),
      logs: [{
        id: crypto.randomUUID(),
        goalName: 'Money added',
        accountName: account.name,
        amount,
        date: new Date().toLocaleDateString(),
      }, ...current.logs.slice(0, 19)],
    }));
    setMoneyAmounts((current) => ({ ...current, [accountId]: '' }));
  };

  const spendMoney = (accountId: string) => {
    const amount = Number(moneyAmounts[accountId]);
    const account = data.accounts.find((item) => item.id === accountId);
    const allocated = data.buckets
      .filter((bucket) => bucket.accountId === accountId)
      .reduce((sum, bucket) => sum + bucket.saved, 0);
    if (!account || !Number.isFinite(amount) || amount <= 0 || amount > account.balance - allocated) return;

    setData((current) => ({
      ...current,
      accounts: current.accounts.map((item) => item.id === accountId
        ? { ...item, balance: item.balance - amount }
        : item),
      logs: [{
        id: crypto.randomUUID(),
        goalName: 'Money spent',
        accountName: account.name,
        amount: -amount,
        date: new Date().toLocaleDateString(),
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

    setData((current) => ({
      ...current,
      buckets: [...current.buckets, {
        id: crypto.randomUUID(),
        name,
        amount,
        saved: 0,
        accountId: activeBucketAccountId,
      }],
    }));
    setBucketName('');
    setBucketAmount('');
    setBucketError('');
  };

  const updateBucketFunds = (bucket: SpendBucket, delta: number): boolean => {
    const account = data.accounts.find((item) => item.id === bucket.accountId);
    const bucketAllocations = data.buckets
      .filter((item) => item.accountId === bucket.accountId)
      .reduce((sum, item) => sum + item.saved, 0);
    const goalAllocations = data.goals
      .reduce((sum, goal) => sum + (goal.balances[bucket.accountId] ?? 0), 0);
    const amount = Math.abs(delta);
    if (
      !account
      || !Number.isFinite(delta)
      || delta === 0
      || (delta > 0 && (
        amount > bucket.amount - bucket.saved
        || amount > account.balance - bucketAllocations - goalAllocations
      ))
      || (delta < 0 && amount > bucket.saved)
    ) return false;

    setData((current) => ({
      ...current,
      accounts: delta < 0
        ? current.accounts.map((item) => item.id === bucket.accountId
          ? { ...item, balance: item.balance + delta }
          : item)
        : current.accounts,
      buckets: current.buckets.map((item) => item.id === bucket.id
        ? { ...item, saved: item.saved + delta }
        : item),
      ...(delta < 0 ? {
        logs: [{
          id: crypto.randomUUID(),
          goalName: bucket.name,
          accountName: account.name,
          amount: delta,
          date: new Date().toLocaleDateString(),
        }, ...current.logs.slice(0, 19)],
      } : {}),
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
        const normalizedAccounts = accounts.map((account) => ({
          ...account,
          balance: Math.max(account.balance, allocatedByAccount.get(account.id) ?? 0),
        }));
        setData({
          accounts: normalizedAccounts,
          goals,
          logs: parsed.logs,
          buckets: normalizeBuckets(parsed.buckets, normalizedAccounts),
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
          <button className="quiet-button" type="button" onClick={exportBackup}>Export</button>
          <button className="quiet-button" type="button" onClick={() => fileInputRef.current?.click()}>Import</button>
          <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={importBackup} hidden />
        </div>
      </header>

      <section className="summary-card" aria-label="Savings overview">
        <div>
          <p className="section-kicker">TOTAL SAVED</p>
          <p className="total-amount">₱{totalSaved.toLocaleString()}</p>
          <p className="summary-caption">Across {data.goals.length} {data.goals.length === 1 ? 'goal' : 'goals'}</p>
        </div>
        <div className="summary-mark" aria-hidden="true">₱</div>
      </section>

      <section className="panel account-panel">
        <div className="section-heading">
          <div>
            <p className="section-kicker">MONEY LOCATIONS</p>
            <h2>Your accounts</h2>
          </div>
          <span className="account-count">{data.accounts.length} {data.accounts.length === 1 ? 'account' : 'accounts'}</span>
        </div>
        <div className="account-list">
          {data.accounts.map((account) => {
            const bucketAllocations = data.buckets
              .filter((bucket) => bucket.accountId === account.id)
              .reduce((sum, bucket) => sum + bucket.saved, 0);
            const goalAllocations = data.goals
              .reduce((sum, goal) => sum + (goal.balances[account.id] ?? 0), 0);
            const allocated = bucketAllocations + goalAllocations;
            const enteredAmount = Number(moneyAmounts[account.id] ?? '');
            return (
              <div className="account-entry" key={account.id}>
                <div className="account-row">
                  <span className="account-dot" aria-hidden="true" />
                  <span className="account-name">{account.name}</span>
                  <span className="account-total">₱{account.balance.toLocaleString()}</span>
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
                  ₱{Math.max(0, account.balance - allocated).toLocaleString()} available · ₱{allocated.toLocaleString()} set aside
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
        <p className="helper-text">Money set aside in a bucket remains part of this account until you spend it.</p>
        <p className="helper-text">Removing an account transfers its balance and buckets to the first remaining account.</p>

      <div className="account-buckets">
        <div className="section-heading">
          <div>
            <p className="section-kicker">PLAN WHAT TO SPEND</p>
            <h3>Your spending buckets</h3>
          </div>
          <span className="account-count">
            ₱{data.buckets.reduce((sum, bucket) => sum + bucket.saved, 0).toLocaleString()} set aside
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
          <button className="primary-button" type="submit">Add bucket</button>
        </form>
        {bucketError && <p className="form-error" role="alert">{bucketError}</p>}
        <p className="helper-text">Each bucket is a savings goal funded from its linked account's available balance.</p>
        {data.buckets.length > 0 ? (
          <div className="bucket-list">
            {data.buckets.map((bucket) => {
              const account = data.accounts.find((item) => item.id === bucket.accountId);
              const bucketAllocations = data.buckets
                .filter((item) => item.accountId === bucket.accountId)
                .reduce((sum, item) => sum + item.saved, 0);
              const goalAllocations = data.goals
                .reduce((sum, goal) => sum + (goal.balances[bucket.accountId] ?? 0), 0);
              const available = (account?.balance ?? 0) - bucketAllocations - goalAllocations;
              const remaining = bucket.amount - bucket.saved;
              const bucketAmountValue = Number(bucketMoneyAmounts[bucket.id] ?? '');
              const canFund = bucketAmountValue > 0
                && bucketAmountValue <= remaining
                && bucketAmountValue <= available;
              const canSpend = bucketAmountValue > 0 && bucketAmountValue <= bucket.saved;
              const pct = Math.min(100, Math.round((bucket.saved / bucket.amount) * 100));
              return (
                <div className="bucket-row" key={bucket.id}>
                  <div className="bucket-content">
                    <div className="bucket-description">
                      <strong>{bucket.name}</strong>
                      <span>{account?.name ?? 'Account'} · ₱{bucket.saved.toLocaleString()} of ₱{bucket.amount.toLocaleString()}</span>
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
                  </div>
                  <div className="bucket-actions">
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Remove ${bucket.name} bucket`}
                      title="Remove bucket"
                      onClick={() => setData((current) => ({
                        ...current,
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
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
          />
          <input
            className="input-field goal-target-input"
            type="number"
            inputMode="decimal"
            min="0"
            placeholder="Target ₱"
            aria-label="Goal target amount"
            value={newTarget}
            onChange={(event) => setNewTarget(event.target.value)}
          />
          <button className="primary-button" type="submit">Add goal</button>
        </form>

        <div className="goal-list">
          {data.goals.length > 0 ? data.goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              accounts={data.accounts}
              onUpdateBalance={updateGoalBalance}
              onDeleteGoal={deleteGoal}
            />
          )) : (
            <div className="empty-state">No goals yet. Add one above to get started.</div>
          )}
        </div>
      </section>

      {data.logs.length > 0 && (
        <section className="panel activity-panel">
          <div className="section-heading activity-heading">
            <div>
              <p className="section-kicker">LATEST UPDATES</p>
              <h2>Recent activity</h2>
            </div>
            <button className="text-button" type="button" onClick={() => setData((current) => ({ ...current, logs: [] }))}>
              Clear
            </button>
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
