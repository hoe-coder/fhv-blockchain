// The two functions that look different in the FIRST deployed version (v1) of the contract.
// The app detects the version with `version()` and uses these when talking to a v1 contract,
// so the website keeps working before and after the redeploy.
export const legacyAbi = [
  {
    type: "function",
    name: "submit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "bountyId", type: "uint256" },
      { name: "content", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getSubmissions",
    stateMutability: "view",
    inputs: [{ name: "bountyId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple[]",
        components: [
          { name: "submitter", type: "address" },
          { name: "content", type: "string" },
          { name: "votes", type: "uint256" },
        ],
      },
    ],
  },
] as const;
