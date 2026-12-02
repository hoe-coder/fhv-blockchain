import type { Quest } from "../game";

/** Daily quests and long-term achievements. Progress only: completing them gives no extra on-chain reward. */
export function Quests({ quests }: { quests?: Quest[] }) {
  if (!quests) {
    return (
      <section className="card quests">
        <h2>🗺️ Quests</h2>
        <p className="muted small">Connect your wallet to see your daily quests.</p>
      </section>
    );
  }
  const daily = quests.filter((q) => q.daily);
  const achievements = quests.filter((q) => !q.daily);
  const doneToday = daily.filter((q) => q.done >= q.goal).length;

  const row = (q: Quest) => {
    const done = q.done >= q.goal;
    return (
      <li key={q.id} className={done ? "done" : ""}>
        <span className="q-icon">{done ? "✅" : q.icon}</span>
        <span className="q-main">
          <span className="q-title">{q.title}</span>
          <span className="q-bar">
            <span style={{ width: `${Math.min(1, q.done / q.goal) * 100}%` }} />
          </span>
        </span>
        <span className="q-count small">
          {Math.min(q.done, q.goal)}/{q.goal}
        </span>
      </li>
    );
  };

  return (
    <section className="card quests">
      <h2>
        🗺️ Daily quests <span className="class-count">{doneToday}/{daily.length}</span>
      </h2>
      <ul className="quest-list">{daily.map(row)}</ul>
      <h4>Achievements</h4>
      <ul className="quest-list">{achievements.map(row)}</ul>
      <p className="muted small">Daily quests reset at midnight. Progress comes from your transactions on the blockchain.</p>
    </section>
  );
}
