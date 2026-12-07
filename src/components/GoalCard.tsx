import { useState } from 'react';
import type { Account, Goal, LogEntry } from '../types';

interface GoalCardProps {
  goal: Goal;
  accounts: Account[];
  availableTotal: number;
  logs: LogEntry[];
  hideAmounts: boolean;
  onUpdateBalance: (goal: Goal, accountId: string, delta: number) => boolean;
  onUpdateGoal: (id: string, changes: Partial<Goal>) => void;
  onDeleteGoal: (id: string) => void;
}

const PRESETS = [100, 500, 1000];

function money(amount: number, hidden: boolean): string {
  return hidden ? '₱••••' : `₱${amount.toLocaleString()}`;
}

function remainingPaydays(dueDate?: string): number {
  if (!dueDate) return 0;
  const [year, month, day] = dueDate.split('-').map(Number);
  const due = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (due <= today) return 0;
  let count = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), 1);
  while (cursor <= due) {
    for (const payday of [
      new Date(cursor.getFullYear(), cursor.getMonth(), 15),
      new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0),
    ]) {
      if (payday > today && payday <= due) count += 1;
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return count;
}

function dueStatus(dueDate?: string, status?: Goal['status']): string {
  if (status === 'paused') return 'Paused';
  if (status === 'completed') return 'Completed';
  if (status === 'archived') return 'Archived';
  if (!dueDate) return 'On track';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [year, month, day] = dueDate.split('-').map(Number);
  const due = new Date(year, month - 1, day);
  if (due < today) return 'Behind';
  const days = Math.ceil((due.getTime() - today.getTime()) / 86400000);
  return days <= 7 ? 'Due soon' : 'On track';
}

export function GoalCard({
  goal,
  accounts,
  availableTotal,
  logs,
  hideAmounts,
  onUpdateBalance,
  onUpdateGoal,
  onDeleteGoal,
}: GoalCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(goal.name);
  const [editTarget, setEditTarget] = useState(String(goal.target));
  const [editDueDate, setEditDueDate] = useState(goal.dueDate ?? '');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [error, setError] = useState('');
  const activeAccountId = accounts.some((account) => account.id === accountId)
    ? accountId
    : accounts[0]?.id ?? '';
  const pct = Math.min(100, Math.round((goal.saved / goal.target) * 100));
  const numericAmount = Number(amount);
  const detailsId = `goal-details-${goal.id}`;
  const paydays = remainingPaydays(goal.dueDate);
  const requiredPerPayday = paydays > 0 ? Math.max(0, goal.target - goal.saved) / paydays : 0;
  const stateLabel = dueStatus(goal.dueDate, goal.status);

  const handleAction = (delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    const updated = onUpdateBalance(goal, activeAccountId, delta);
    setError(updated
      ? ''
      : delta > 0
        ? 'Not enough available in this account to add to the goal.'
        : 'Not enough saved in this account to spend that amount.');
    if (updated) setAmount('');
  };

  const handleCustomAction = (multiplier: 1 | -1) => {
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    handleAction(numericAmount * multiplier);
  };

  const saveEdits = (event: React.FormEvent) => {
    event.preventDefault();
    const target = Number(editTarget);
    if (!editName.trim() || !Number.isFinite(target) || target <= 0) return;
    onUpdateGoal(goal.id, { name: editName.trim(), target, dueDate: editDueDate || undefined });
    setEditing(false);
  };

  return (
    <article className={`goal-card${expanded ? ' is-expanded' : ''}`}>
      <div className="goal-card-header">
        <button
          className="goal-toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((current) => !current)}
        >
          <span className="goal-toggle-copy">
            <span className="goal-name">{goal.name}</span>
            <span className="goal-total">
              {money(goal.saved, hideAmounts)} <span>of {money(goal.target, hideAmounts)}</span>
            </span>
          </span>
          <span className="goal-toggle-meta">
            <span className={`goal-status status-${stateLabel.toLowerCase().replaceAll(' ', '-')}`}>{stateLabel}</span>
            <span className="goal-percent">{pct}%</span>
            <span className="goal-chevron" aria-hidden="true">{expanded ? '−' : '+'}</span>
          </span>
        </button>
        <button
          className="icon-button delete-goal"
          type="button"
          onClick={() => onDeleteGoal(goal.id)}
          aria-label={`Delete ${goal.name} goal`}
          title="Delete goal"
        >
          ×
        </button>
      </div>

      <div className="account-balances goal-summary-balances" aria-label="Goal funds by account">
        {accounts.map((account) => (
          <div className="balance-chip" key={account.id}>
            <span>{account.name}</span>
            <strong>{money(goal.balances[account.id] ?? 0, hideAmounts)}</strong>
          </div>
        ))}
      </div>

      <div id={detailsId} className="goal-details" hidden={!expanded}>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`${goal.name} progress`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`progress-fill${pct === 100 ? ' complete' : ''}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="goal-allocation-summary">
          {money(goal.saved, hideAmounts)} saved toward this goal · {money(availableTotal, hideAmounts)} free across accounts
        </p>
        {goal.dueDate && (
          <p className="goal-due-note">
            Due {goal.dueDate}
            {paydays > 0 ? ` · ${money(requiredPerPayday, hideAmounts)} per payday` : ''}
          </p>
        )}

        <div className="goal-management-actions">
          <button className="quiet-button" type="button" onClick={() => setEditing((current) => !current)}>
            {editing ? 'Cancel edit' : 'Edit'}
          </button>
          <button
            className="quiet-button"
            type="button"
            onClick={() => onUpdateGoal(goal.id, { status: goal.status === 'paused' ? 'active' : 'paused' })}
          >
            {goal.status === 'paused' ? 'Resume' : 'Pause'}
          </button>
          <button
            className="quiet-button"
            type="button"
            onClick={() => onUpdateGoal(goal.id, { status: goal.status === 'completed' ? 'active' : 'completed' })}
          >
            {goal.status === 'completed' ? 'Reopen' : 'Complete'}
          </button>
          <button
            className="quiet-button"
            type="button"
            onClick={() => onUpdateGoal(goal.id, { status: goal.status === 'archived' ? 'active' : 'archived' })}
          >
            {goal.status === 'archived' ? 'Restore' : 'Archive'}
          </button>
        </div>

        {editing && (
          <form className="goal-edit-form" onSubmit={saveEdits}>
            <input className="input-field" aria-label="Edit goal name" required value={editName} onChange={(event) => setEditName(event.target.value)} />
            <input className="input-field" type="number" min="0.01" step="any" aria-label="Edit goal target" required value={editTarget} onChange={(event) => setEditTarget(event.target.value)} />
            <input className="input-field" type="date" aria-label="Goal due date" value={editDueDate} onChange={(event) => setEditDueDate(event.target.value)} />
            <button className="primary-button" type="submit">Save changes</button>
          </form>
        )}

        <label className="goal-total-toggle">
          <input
            type="checkbox"
            checked={goal.includeInTotals !== false}
            onChange={(event) => onUpdateGoal(goal.id, { includeInTotals: event.target.checked })}
          />
          Include in Total Saved
        </label>

        <label className="field-label" htmlFor={`goal-account-${goal.id}`}>Add or spend from account</label>
        <select
          id={`goal-account-${goal.id}`}
          className="input-field account-select"
          value={activeAccountId}
          onChange={(event) => {
            setAccountId(event.target.value);
            setError('');
          }}
        >
          {accounts.map((account) => (
            <option value={account.id} key={account.id}>{account.name}</option>
          ))}
        </select>

        <div className="preset-actions">
          {PRESETS.map((preset) => (
            <button className="preset-button" key={preset} type="button" onClick={() => handleAction(preset)}>
              +{money(preset, hideAmounts)}
            </button>
          ))}
        </div>
        <div className="custom-actions">
          <input
            className="input-field amount-input"
            type="number"
            inputMode="decimal"
            min="0"
            placeholder="Custom amount"
            aria-label={`Custom amount for ${goal.name}`}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <button className="action-button add-button" type="button" onClick={() => handleCustomAction(1)}>+ Add</button>
          <button className="action-button spend-button" type="button" onClick={() => handleCustomAction(-1)}>− Spend</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}

        <details className="entity-history">
          <summary>Goal activity ({logs.length})</summary>
          {logs.length > 0 ? (
            <div className="activity-list">
              {logs.map((log) => (
                <div className="activity-row" key={log.id}>
                  <div><strong>{log.kind ?? 'Activity'}</strong><span>{log.detail ? `${log.detail} · ` : ''}{log.accountName ?? 'Account'} · {log.date}</span></div>
                  <strong className={log.amount >= 0 ? 'activity-positive' : 'activity-negative'}>
                    {log.amount >= 0 ? '+' : '−'}{money(Math.abs(log.amount), hideAmounts)}
                  </strong>
                </div>
              ))}
            </div>
          ) : <p className="helper-text">No activity for this goal yet.</p>}
        </details>
      </div>
    </article>
  );
}
