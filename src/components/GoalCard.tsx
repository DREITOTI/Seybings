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
  const [expanded, setExpanded] = useState(false);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [error, setError] = useState('');
  const activeAccountId = accounts.some((account) => account.id === accountId)
    ? accountId
    : accounts[0]?.id ?? '';
  const pct = Math.min(100, Math.round((goal.saved / goal.target) * 100));
  const numericAmount = Number(amount);
  const detailsId = `goal-details-${goal.id}`;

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
              ₱{goal.saved.toLocaleString()} <span>of ₱{goal.target.toLocaleString()}</span>
            </span>
          </span>
          <span className="goal-toggle-meta">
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
            <strong>₱{(goal.balances[account.id] ?? 0).toLocaleString()}</strong>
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
      </div>
    </article>
  );
}
