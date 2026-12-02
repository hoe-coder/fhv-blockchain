# 🎮 Game mode (frontend only)

The website turns the class's on-chain activity into a game. **Nothing new is stored on the blockchain**:
the contract stayed exactly the same (no redeploy). Everything below is worked out in the browser
from the contract's events and `getBounty` reads, so anybody can check it on Etherscan.

| Feature | Where | How it works |
|---|---|---|
| Game look | whole site | Animated color background, glowing cards per phase, chunky buttons, light + dark theme |
| XP and levels | Player card, leaderboard, class list | post +10 XP, answer +20, vote +5, win +100. Level 2 at 50 XP, 3 at 150, 4 at 300, 5 at 500 … Titles: Rookie → Apprentice → Scholar → Problem Solver → Expert → Mastermind → Legend |
| Player card | right column | Avatar with level badge, XP bar, stats, and a **trophy shelf** with the player's Kudos badge NFTs (pictures read from `tokenURI`). The menu (or a tap on the leaderboard) shows any other player |
| Quests | right column | Daily quests (answer 2, vote 3, post 1 – reset at midnight, using each event's block time) and long-term achievements. Display only: they give no extra on-chain reward |
| Countdown ring | each open/voting bounty | Empties as the phase runs out, turns yellow then red and "beats" in the last minute |
| Battle view | bounties in voting / closed | Answers side by side with vote bars, "VS" badge for two answers, 🔥 leading answer, 👑 winner |
| Podium | leaderboard | Top 3 on a 🥇🥈🥉 podium, ranked by kudos (= on-chain wins), then XP |
| Celebrations | live, for everyone watching | New win → confetti + "🏆 X wins!" banner. ETH locked/claimed → flying coins. Vote → "+1 👍" pop on that answer. Your own actions → "+XP" pop, level up → "⬆️ Level N!" |
| Sound | 🔇 / 🔊 button in the header | Off by default. Short tones made with the Web Audio API (no sound files) |

Only events that arrive **after** the page was opened are celebrated, so reloading the page doesn't replay old confetti.
People who turned on "reduce motion" in their operating system get no animations.

**Design decision:** XP and quests live in the frontend on purpose. Putting them in the contract would cost gas for
every action and need a redeploy, while the events already prove everything that happened. The real, valuable
reward (ETH + soulbound Kudos NFT) stays on-chain.

Code: `frontend/src/game.ts` (XP, levels, quests), `fx.ts` (confetti, coins, sounds), `useCelebrations.ts`,
`useBlockTimes.ts`, `components/PlayerCard.tsx`, `components/Quests.tsx`, `components/Leaderboard.tsx`, `components/BountyCard.tsx`.

![Desktop, light](screenshots/game-desktop-light.png)
![Win celebration](screenshots/game-win-celebration.png)
![Phone, dark](screenshots/game-phone-dark.png)
