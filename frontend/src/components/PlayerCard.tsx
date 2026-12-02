import { useEffect, useMemo, useRef } from "react";
import { useReadContracts } from "wagmi";
import type { Address } from "viem";
import { kudosBadgeAbi } from "../abi";
import type { ChainEvent } from "../useChainEvents";
import { avatarSvg, nickname } from "../identity";
import { levelOf, tierOf, type PlayerStats } from "../game";
import { addressLink, eth, nftLink, same, short } from "../utils";
import { decode } from "./KudosBadges";
import { play, popText } from "../fx";

interface Props {
  player?: string; // whose card to show
  stats?: PlayerStats;
  players: PlayerStats[]; // for the "view another player" menu
  me?: Address;
  events: ChainEvent[];
  badgeAddress?: Address;
  onPick: (address: string | undefined) => void;
}

/** A game-style profile: level, XP bar, stats and a trophy shelf with the player's Kudos badge NFTs. */
export function PlayerCard({ player, stats, players, me, events, badgeAddress, onPick }: Props) {
  const awards = useMemo(
    () => (player ? events.filter((e) => e.eventName === "KudosAwarded" && same(String(e.args.winner), player)) : []),
    [events, player],
  );
  const { data } = useReadContracts({
    contracts: badgeAddress
      ? awards.map((a) => ({ address: badgeAddress, abi: kudosBadgeAbi, functionName: "tokenURI", args: [a.args.tokenId as bigint] }) as const)
      : [],
  });

  // "Level up!" pop when your own level goes up while the page is open
  const myLevel = player && same(player, me) ? levelOf(stats?.xp ?? 0).level : undefined;
  const lastLevel = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (myLevel !== undefined && lastLevel.current !== undefined && myLevel > lastLevel.current) {
      setTimeout(() => popText(`⬆️ Level ${myLevel}!`, document.querySelector(".pc-avatar-wrap")), 900);
      play("join");
    }
    lastLevel.current = myLevel;
  }, [myLevel]);

  if (!player) {
    return (
      <section className="card player-card empty">
        <h2>🎮 Player card</h2>
        <p className="muted small">Connect MetaMask to get your player card, earn XP and level up. Every post, answer, vote and win counts.</p>
      </section>
    );
  }

  const xp = stats?.xp ?? 0;
  const lvl = levelOf(xp);
  const wins = stats?.wins ?? 0;
  const tier = tierOf(wins);
  const isMe = same(player, me);
  const link = addressLink(player);

  return (
    <section className={`card player-card ${isMe ? "mine" : ""}`}>
      <div className="pc-top">
        <h2>{isMe ? "🎮 Your player card" : "🎮 Player card"}</h2>
        {players.length > 1 && (
          <select
            className="pc-pick"
            aria-label="View another player"
            value={player.toLowerCase()}
            onChange={(e) => onPick(e.target.value === me?.toLowerCase() ? undefined : e.target.value)}
          >
            {players.map((p) => (
              <option key={p.address} value={p.address.toLowerCase()}>
                {same(p.address, me) ? "You" : nickname(p.address)} · Lv {levelOf(p.xp).level}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="pc-hero">
        <div className="pc-avatar-wrap">
          <img className="avatar pc-avatar" src={avatarSvg(player)} alt="" />
          <span className="pc-level" title={`Level ${lvl.level}`}>
            {lvl.level}
          </span>
        </div>
        <div className="pc-id">
          <b className="pc-name">{nickname(player)}</b>
          <span className="pc-title">
            {lvl.title}
            {wins > 0 && (
              <span className={`tier tier-${tier.name.toLowerCase()}`}>
                {tier.icon} {tier.name}
              </span>
            )}
          </span>
          {link ? (
            <a className="muted small mono" href={link} target="_blank" rel="noreferrer">
              {short(player)} ↗
            </a>
          ) : (
            <span className="muted small mono">{short(player)}</span>
          )}
        </div>
      </div>

      <div className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={lvl.need} aria-valuenow={lvl.into} aria-label="XP to next level">
        <span style={{ width: `${Math.max(3, lvl.progress * 100)}%` }} />
      </div>
      <div className="xp-text small">
        <b>{xp} XP</b>
        <span className="muted">
          {lvl.toNext} XP to level {lvl.level + 1}
        </span>
      </div>

      <div className="pc-stats">
        <span>
          <b>{stats?.answers ?? 0}</b>answers
        </span>
        <span>
          <b>{stats?.votes ?? 0}</b>votes
        </span>
        <span>
          <b>{stats?.posted ?? 0}</b>posted
        </span>
        <span>
          <b>{wins}</b>wins
        </span>
      </div>
      {(stats?.earned ?? 0n) > 0n && <p className="small pc-earned">💰 Earned {eth(stats!.earned)} from bounties</p>}

      <h4>Trophy shelf</h4>
      <div className="shelf">
        {awards.length === 0 && <span className="muted small shelf-empty">{tier.next ? `Win ${tier.next - wins} ${tier.next - wins === 1 ? "bounty" : "bounties"} to put a Kudos NFT here.` : ""}</span>}
        {awards.map((a, i) => {
          const meta = decode(data?.[i]?.result);
          return (
            <a
              key={a.key}
              className="trophy"
              href={badgeAddress ? nftLink(badgeAddress, a.args.tokenId as bigint) : undefined}
              target="_blank"
              rel="noreferrer"
              title={`${meta?.name ?? "Kudos badge"} · bounty #${a.args.bountyId}`}
            >
              {meta ? <img src={meta.image} alt={meta.name} /> : <span className="badge-placeholder" />}
            </a>
          );
        })}
      </div>
      <p className="muted small pc-note">XP: post +10 · answer +20 · vote +5 · win +100. Worked out from on-chain events.</p>
    </section>
  );
}
