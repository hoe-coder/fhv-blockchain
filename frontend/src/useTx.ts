import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicClient, useWriteContract } from "wagmi";
import type { Abi, Address } from "viem";
import { niceError, txLink } from "./utils";
import { useToast } from "./toast";

/** Which contract function to call, with which arguments (and ETH value for payable functions). */
export interface TxRequest {
  address: Address;
  abi: Abi | readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
  value?: bigint;
}

/**
 * Small wrapper around wagmi's writeContract:
 * sends the transaction, waits until it is mined, refreshes all contract reads,
 * and shows a toast for each step (pending → confirmed / failed).
 */
export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function send(label: string, request: TxRequest) {
    setBusy(true);
    const id = toast.show({ kind: "pending", title: label, body: "Confirm in MetaMask…" });
    try {
      const hash = await writeContractAsync(request as Parameters<typeof writeContractAsync>[0]);
      toast.update(id, { kind: "pending", title: label, body: "Sent. Waiting for the next block (~12 s)…", link: txLink(hash) });
      const receipt = await publicClient!.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("Transaction reverted");
      toast.update(id, { kind: "ok", title: `${label}: confirmed`, link: txLink(hash) });
      await queryClient.invalidateQueries();
      return true;
    } catch (e) {
      toast.update(id, { kind: "error", title: `${label} failed`, body: niceError(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { send, busy };
}
