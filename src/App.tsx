import { useEffect, useRef, useState } from 'react';
import type { BackupData, Account, Goal, LogEntry } from './types';
import { GoalCard } from './components/GoalCard';

const STORAGE_KEY = 'seybings_v1';
const LEGACY_STORAGE_KEY = 'personal_savings_v1';
const DEFAULT_ACCOUNT: Account = { id: 'pbn', name: 'PBN' };

const DEFAULT_GOALS: Goal[] = [
  { id: '1', name: 'Emergency Fund', target: 10000, saved: 2500, balances: { [DEFAULT_ACCOUNT.id]: 2500 } },
  { id: '2', name: 'New Gear', target: 5000, saved: 1200, balances: { [DEFAULT_ACCOUNT.id]: 1200 } },
];

interface SavingsData {
  accounts: Account[];
  goals: Goal[];
  logs: LogEntry[];
}

function normalizeGoals(goals: BackupData['goals'], accounts: Account[]): Goal[] {
  const accountIds = new Set(accounts.map((account) => account.id));
  return goals.map((goal) => {
    const balances = Object.fromEntries(
      Object.entries(goal.balances ?? {})
        .filter(([id, amount]) => accountIds.has(id) && Number.isFinite(amount) && amount >= 0),
    );

    if (goal.balances === undefined && accounts[0]) {
      balances[accounts[0].id] = Number.isFinite(goal.saved) && goal.saved > 0 ? goal.saved : 0;
    }

    const saved = Object.values(balances).reduce((sum, amount) => sum + amount, 0);
    return { ...goal, saved, balances };
  });
}

function loadData(): SavingsData {
  const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return { accounts: [DEFAULT_ACCOUNT], goals: DEFAULT_GOALS, logs: [] };

  const stored = JSON.parse(raw) as Partial<BackupData>;
  const accounts = Array.isArray(stored.accounts) && stored.accounts.length > 0
    ? stored.accounts.filter((account) => account && typeof account.id === 'string' && typeof account.name === 'string')
    : [DEFAULT_ACCOUNT];

  if (accounts.length === 0) accounts.push(DEFAULT_ACCOUNT);

  return {
    accounts,
    goals: Array.isArray(stored.goals) ? normalizeGoals(stored.goals, accounts) : DEFAULT_GOALS,
    logs: Array.isArray(stored.logs) ? stored.logs : [],
  };
}

export default function App() {
  const [data, setData] = useState<SavingsData>(loadData);
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newAccountName, setNewAccountName] = useState('');
  const [accountError, setAccountError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const totalSaved = data.goals.reduce((sum, goal) => sum + goal.saved, 0);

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

    const account = { id: crypto.randomUUID(), name };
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
    if (!window.confirm(`Remove ${account.name} and move its balances into ${destination.name}?`)) return;

    setData((current) => ({
      ...current,
      accounts: current.accounts.filter((item) => item.id !== account.id),
      goals: current.goals.map((goal) => {
        const transferred = goal.balances[account.id] ?? 0;
        const balances = { ...goal.balances };
        delete balances[account.id];
        balances[destination.id] = (balances[destination.id] ?? 0) + transferred;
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

  const updateBalance = (goal: Goal, accountId: string, delta: number): boolean => {
    const available = goal.balances[accountId] ?? 0;
    if (!Number.isFinite(delta) || delta === 0 || (delta < 0 && Math.abs(delta) > available)) return false;
    const amount = Math.abs(delta);
    const accountName = data.accounts.find((account) => account.id === accountId)?.name ?? 'Account';

    setData((current) => ({
      ...current,
      goals: current.goals.map((item) => {
        if (item.id !== goal.id) return item;
        const balances = { ...item.balances, [accountId]: available + delta };
        const saved = Object.values(balances).reduce((sum, balance) => sum + balance, 0);
        return { ...item, saved, balances };
      }),
      logs: [{
        id: crypto.randomUUID(),
        goalName: goal.name,
        accountName,
        amount: delta,
        date: new Date().toLocaleDateString(),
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
        const accounts = Array.isArray(parsed.accounts) && parsed.accounts.length > 0
          ? parsed.accounts
          : [DEFAULT_ACCOUNT];
        setData({
          accounts,
          goals: normalizeGoals(parsed.goals, accounts),
          logs: parsed.logs,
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
          {data.accounts.map((account) => (
            <div className="account-row" key={account.id}>
              <span className="account-dot" aria-hidden="true" />
              <span className="account-name">{account.name}</span>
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
          ))}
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
        <p className="helper-text">Removing an account transfers its savings to the first remaining account.</p>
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
              onUpdateBalance={updateBalance}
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
