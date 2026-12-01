import type { TxStatus } from "../useTx";
import { txLink } from "../utils";

export function TxNotice({ status }: { status: TxStatus }) {
  if (status.kind === "idle") return null;
  if (status.kind === "pending") return <p className="notice pending">⏳ {status.label}</p>;
  if (status.kind === "error") return <p className="notice error">✖ {status.message}</p>;
  const link = txLink(status.hash);
  return (
    <p className="notice ok">
      ✔ {status.label} done{" "}
      {link && (
        <a href={link} target="_blank" rel="noreferrer">
          view on Etherscan
        </a>
      )}
    </p>
  );
}
