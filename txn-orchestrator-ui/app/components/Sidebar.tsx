import type { TransactionResponse } from "@/lib/types";
import { fmtCurrency } from "@/lib/format";

type Props = {
  draft: TransactionResponse | null;
  sessionId: string | null;
  onNewChat: () => void;
};

export function Sidebar({ draft, sessionId, onNewChat }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">T</div>
        <div>
          <div className="brand-title">Txn Orchestrator</div>
          <div className="brand-sub">Real estate txn builder</div>
        </div>
      </div>

      <button className="new-chat-btn" type="button" onClick={onNewChat}>
        + New conversation
      </button>

      <div className="panel">
        <div className="panel-title">Current draft</div>
        {draft ? <DraftDetails txn={draft} /> : (
          <div className="draft-empty">
            No transaction yet. Describe one to get started.
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-title">Session</div>
        <div className="session-info">{sessionId || "Not started"}</div>
      </div>

      <div className="panel tips">
        <div className="panel-title">Try saying</div>
        <ul>
          <li>&quot;Commission is $12,000 at 123 Main St. Split 60/40 between Alice and Bob.&quot;</li>
          <li>&quot;Add a 10% referral to Carol&quot;</li>
          <li>&quot;Change the gross commission to $15,000&quot;</li>
        </ul>
      </div>
    </aside>
  );
}

function DraftDetails({ txn }: { txn: TransactionResponse }) {
  const d = txn.data;
  return (
    <div className="draft-card">
      <div className="draft-row">
        <span className="k">ID</span>
        <span className="v">{txn.id}</span>
      </div>
      <div className="draft-row">
        <span className="k">Status</span>
        <span className="v">{txn.status}</span>
      </div>
      <div className="draft-row">
        <span className="k">Address</span>
        <span className="v">{d.address || "—"}</span>
      </div>
      <div className="draft-row">
        <span className="k">Gross</span>
        <span className="v">{fmtCurrency(d.gross_commission)}</span>
      </div>
      {d.referral && (
        <div className="draft-row">
          <span className="k">Referral</span>
          <span className="v">
            {d.referral.name} ({d.referral.percentage}%)
          </span>
        </div>
      )}
      <div className="draft-agents">
        {d.agents.map((a, i) => (
          <div className="draft-row" key={`${a.name}-${i}`}>
            <span className="k">{a.name}</span>
            <span className="v">{a.split}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
