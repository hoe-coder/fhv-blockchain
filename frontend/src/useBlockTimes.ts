import { useQueries } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";

/**
 * Looks up when blocks were mined (unix seconds). Used for the countdown rings (when was a bounty posted?)
 * and for the daily quests (did this happen today?). Block times never change, so each one is fetched once.
 */
export function useBlockTimes(blocks: bigint[]) {
  const client = usePublicClient();
  const unique = [...new Set(blocks.map(String))];
  const results = useQueries({
    queries: unique.map((b) => ({
      queryKey: ["blockTime", client?.chain?.id, b],
      queryFn: async () => Number((await client!.getBlock({ blockNumber: BigInt(b) })).timestamp),
      enabled: !!client,
      staleTime: Infinity,
      refetchInterval: false as const,
    })),
  });
  const times = new Map<string, number>();
  unique.forEach((b, i) => {
    const t = results[i]?.data;
    if (t !== undefined) times.set(b, t);
  });
  return (block: bigint) => times.get(String(block));
}
