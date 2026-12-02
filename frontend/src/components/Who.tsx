import { avatarSvg, nickname } from "../identity";
import { addressLink, same, short } from "../utils";

interface Props {
  address: string;
  me?: string;
  size?: number;
  showAddress?: boolean; // also show 0x12…abcd next to the name
}

/** Avatar + friendly name for a wallet, linked to Etherscan. Hover shows the full address. */
export function Who({ address, me, size = 22, showAddress = false }: Props) {
  const link = addressLink(address);
  const content = (
    <>
      <img className="avatar" src={avatarSvg(address)} width={size} height={size} alt="" />
      <span className="who-name">
        {nickname(address)}
        {same(address, me) && <span className="you"> (you)</span>}
        {showAddress && <span className="who-addr"> {short(address)}</span>}
      </span>
    </>
  );
  return link ? (
    <a className="who" href={link} target="_blank" rel="noreferrer" title={`${address}\nOpen on Etherscan`}>
      {content}
    </a>
  ) : (
    <span className="who" title={address}>
      {content}
    </span>
  );
}
