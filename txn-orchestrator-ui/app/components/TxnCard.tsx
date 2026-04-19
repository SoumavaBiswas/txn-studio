import type { TransactionResponse } from "@/lib/types";
import { fmtCurrency } from "@/lib/format";

export function TxnCard({ txn }: { txn: TransactionResponse }) {
  const d = txn.data;
  return (
    <div className="txn-card">
      <div className="txn-card-header">
        <span className="txn-id">{txn.id}</span>
        <span className="status-pill">{txn.status}</span>
      </div>
      <div className="kv">
        <span className="k">Address</span>
        <span className="v">{d.address || "—"}</span>
      </div>
      <div className="kv">
        <span className="k">Gross commission</span>
        <span className="v">{fmtCurrency(d.gross_commission)}</span>
      </div>
      {d.referral && (
        <div className="kv">
          <span className="k">Referral</span>
          <span className="v">
            {d.referral.name} · {d.referral.percentage}%
          </span>
        </div>
      )}
      <div className="agents-list">
        {d.agents.length === 0 ? (
          <div className="kv">
            <span className="k">No agents</span>
          </div>
        ) : (
          d.agents.map((a, i) => (
            <div className="kv" key={`${a.name}-${i}`}>
              <span className="k">{a.name}</span>
              <span className="v">{a.split}%</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
