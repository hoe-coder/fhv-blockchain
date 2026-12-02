import { keccak256, type Address } from "viem";

// Every wallet gets a friendly name and a little picture, worked out from its address.
// Same address => always the same name and avatar, on every computer. No server needed.

const ADJECTIVES = [
  "Brave", "Clever", "Swift", "Calm", "Bright", "Lucky", "Bold", "Witty",
  "Sunny", "Quiet", "Happy", "Curious", "Mighty", "Gentle", "Rapid", "Noble",
  "Cosmic", "Fuzzy", "Jolly", "Silver", "Golden", "Crimson", "Cobalt", "Mint",
  "Electric", "Stormy", "Frosty", "Sparkly", "Sneaky", "Wise", "Zesty", "Chill",
];
const ANIMALS = [
  "Otter", "Falcon", "Panda", "Fox", "Koala", "Tiger", "Dolphin", "Owl",
  "Lynx", "Badger", "Raven", "Gecko", "Bison", "Heron", "Moose", "Puffin",
  "Llama", "Wolf", "Hedgehog", "Penguin", "Lemur", "Orca", "Yak", "Beaver",
  "Cheetah", "Hamster", "Narwhal", "Parrot", "Seal", "Sloth", "Turtle", "Zebra",
];

const hashBytes = (address: string) => {
  const h = keccak256(address.toLowerCase() as Address).slice(2);
  return Array.from({ length: 32 }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16));
};

export function nickname(address: string): string {
  const b = hashBytes(address);
  return `${ADJECTIVES[b[0] % 32]} ${ANIMALS[b[1] % 32]}`;
}

/** A 5x5 mirrored pixel avatar (like GitHub's identicons) as an SVG data URL. */
export function avatarSvg(address: string): string {
  const b = hashBytes(address);
  const hue = (b[2] * 360) / 256;
  const fg = `hsl(${hue.toFixed(0)} 65% 52%)`;
  const bg = `hsl(${hue.toFixed(0)} 60% 92%)`;
  let rects = "";
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      if (b[3 + y * 3 + x] % 2 === 0) continue;
      rects += `<rect x='${x}' y='${y}' width='1' height='1'/>`;
      if (x < 2) rects += `<rect x='${4 - x}' y='${y}' width='1' height='1'/>`;
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-0.5 -0.5 6 6'><rect x='-0.5' y='-0.5' width='6' height='6' fill='${bg}'/><g fill='${fg}'>${rects}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
