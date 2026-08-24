import { formatFcfa } from "@shared/collection";

export function MoneyProgress({ current, goal, compact = false }: { current: number; goal: number; compact?: boolean }) {
  const percentage = goal > 0 ? Math.min(100, Math.round((current / goal) * 100)) : 0;

  return (
    <div className={`money-progress ${compact ? "money-progress-compact" : ""}`}>
      <div className="money-progress-labels">
        <strong>{formatFcfa(current)}</strong>
        <span>sur {formatFcfa(goal)}</span>
      </div>
      <div className="progress-track" aria-label={`${percentage}% de l’objectif atteint`}>
        <span className="progress-fill" style={{ width: `${percentage}%` }} />
      </div>
      {!compact && <p>{percentage}% de l’objectif atteint</p>}
    </div>
  );
}
