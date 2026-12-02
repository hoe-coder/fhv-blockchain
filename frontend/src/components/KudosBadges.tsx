import { useMemo } from "react";
import { useReadContracts } from "wagmi";
import type { Address } from "viem";
import { kudosBadgeAbi } from "../abi";
import type { ChainEvent } from "../useChainEvents";
import { nftLink, same } from "../utils";
import { nickname } from "../identity";

interface Props {
  badgeAddress: Address;
  events: ChainEvent[];
  me?: Address;
}

/** Decodes the on-chain metadata (base64 JSON with an SVG picture) that tokenURI() returns. */
export function decode(uri: unknown): { name: string; image: string } | undefined {
  try {
    const json = atob(String(uri).replace("data:application/json;base64,", ""));
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

/** Gallery of the newest Kudos badge NFTs. The pictures come straight from the contract. */
export function KudosBadges({ badgeAddress, events, me }: Props) {
  const awards = useMemo(
    () => events.filter((e) => e.eventName === "KudosAwarded").slice(0, 6), // newest first
    [events],
  );
  const { data } = useReadContracts({
    contracts: awards.map((a) => ({ address: badgeAddress, abi: kudosBadgeAbi, functionName: "tokenURI", args: [a.args.tokenId as bigint] }) as const),
  });

  return (
    <section className="card">
      <h2>🎖 Kudos badges</h2>
      <p className="muted small">
        Every winner gets a soulbound NFT badge (it can't be sold or transferred). 3 wins = Silver, 5 wins = Gold.
      </p>
      {awards.length === 0 ? (
        <p className="muted small">No badges yet. Win a bounty to mint the first one!</p>
      ) : (
        <div className="badges">
          {awards.map((a, i) => {
            const meta = decode(data?.[i]?.result);
            const winner = String(a.args.winner);
            return (
              <a
                key={a.key}
                className={`badge-nft ${same(winner, me) ? "mine" : ""}`}
                href={nftLink(badgeAddress, a.args.tokenId as bigint)}
                target="_blank"
                rel="noreferrer"
                title={`${meta?.name ?? "Kudos"} for ${winner}`}
              >
                {meta ? <img src={meta.image} alt={meta.name} /> : <div className="badge-placeholder" />}
                <span className="small">{same(winner, me) ? "You" : nickname(winner)}</span>
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}
