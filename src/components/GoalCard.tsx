import { useState } from 'react';
import type { Account, Goal } from '../types';

interface GoalCardProps {
  goal: Goal;
  accounts: Account[];
  onUpdateBalance: (goal: Goal, accountId: string, delta: number) => boolean;
  onDeleteGoal: (id: string) => void;
}

const PRESETS = [100, 500, 1000];

export function GoalCard({ goal, accounts, onUpdateBalance, onDeleteGoal }: GoalCardProps) {
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [error, setError] = useState('');
  const activeAccountId = accounts.some((account) => account.id === accountId)
    ? accountId
    : accounts[0]?.id ?? '';
  const pct = Math.min(100, Math.round((goal.saved / goal.target) * 100));
  const numericAmount = Number(amount);

  const handleAction = (delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    const updated = onUpdateBalance(goal, activeAccountId, delta);
    setError(updated ? '' : 'Not enough in this account to spend that amount.');
    if (updated) setAmount('');
  };

  const handleCustomAction = (multiplier: 1 | -1) => {
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    handleAction(numericAmount * multiplier);
  };

  return (
    <article className="goal-card">
      <div className="goal-heading">
        <div>
          <h3>{goal.name}</h3>
          <p className="goal-total">
            ₱{goal.saved.toLocaleString()} <span>of ₱{goal.target.toLocaleString()}</span>
          </p>
        </div>
        <div className="goal-heading-actions">
          <span className="goal-percent">{pct}%</span>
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
      </div>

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

      <div className="account-balances" aria-label="Balances by account">
        {accounts.map((account) => (
          <div className="balance-chip" key={account.id}>
            <span>{account.name}</span>
            <strong>₱{(goal.balances[account.id] ?? 0).toLocaleString()}</strong>
          </div>
        ))}
      </div>

      <label className="field-label" htmlFor={`account-${goal.id}`}>Add or spend from</label>
      <select
        id={`account-${goal.id}`}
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
          <button
            className="preset-button"
            key={preset}
            type="button"
            onClick={() => handleAction(preset)}
          >
            +₱{preset.toLocaleString()}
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
        <button className="action-button add-button" type="button" onClick={() => handleCustomAction(1)}>
          + Add
        </button>
        <button className="action-button spend-button" type="button" onClick={() => handleCustomAction(-1)}>
          − Spend
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </article>
  );
}
