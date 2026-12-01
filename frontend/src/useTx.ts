import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicClient, useWriteContract } from "wagmi";
import type { Abi, Address } from "viem";
import { niceError } from "./utils";

export type TxStatus = { kind: "idle" } | { kind: "pending"; label: string } | { kind: "ok"; label: string; hash: string } | { kind: "error"; message: string };

/** Which contract function to call, with which arguments (and ETH value for payable functions). */
export interface TxRequest {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
  value?: bigint;
}

/**
 * Small wrapper around wagmi's writeContract:
 * sends the transaction, waits until it is mined, then refreshes all contract reads.
 */
export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<TxStatus>({ kind: "idle" });

  async function send(label: string, request: TxRequest) {
    try {
      setStatus({ kind: "pending", label: `${label}: confirm in MetaMask…` });
      const hash = await writeContractAsync(request as Parameters<typeof writeContractAsync>[0]);
      setStatus({ kind: "pending", label: `${label}: waiting for the block…` });
      const receipt = await publicClient!.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("Transaction reverted");
      setStatus({ kind: "ok", label, hash });
      await queryClient.invalidateQueries();
      return true;
    } catch (e) {
      setStatus({ kind: "error", message: niceError(e) });
      return false;
    }
  }

  return { send, status, clear: () => setStatus({ kind: "idle" }) };
}
