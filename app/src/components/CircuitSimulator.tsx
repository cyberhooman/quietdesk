import { useMemo, useState } from "react";
import { Eye, EyeOff, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { VERIFIED_BENCHMARK } from "../contracts";

interface Preset {
  label: string;
  makerEscrow: number;
  makerMinSize: number;
  makerMaxSize: number;
  makerMinPrice: number;
  takerSize: number;
  takerMaxPrice: number;
  takerUsdcBal: number;
}

const PRESETS: Preset[] = [
  {
    label: "Crossing Hit (Midpoint Fill)",
    makerEscrow: 50,
    makerMinSize: 5,
    makerMaxSize: 30,
    makerMinPrice: 600,
    takerSize: 20,
    takerMaxPrice: 620,
    takerUsdcBal: 25000,
  },
  {
    label: "Price Miss (Fishing Attempt)",
    makerEscrow: 50,
    makerMinSize: 5,
    makerMaxSize: 30,
    makerMinPrice: 600,
    takerSize: 20,
    takerMaxPrice: 595,
    takerUsdcBal: 25000,
  },
  {
    label: "Underfunded Taker Grief",
    makerEscrow: 50,
    makerMinSize: 5,
    makerMaxSize: 30,
    makerMinPrice: 600,
    takerSize: 20,
    takerMaxPrice: 620,
    takerUsdcBal: 100,
  },
  {
    label: "Size Out of Bounds",
    makerEscrow: 50,
    makerMinSize: 5,
    makerMaxSize: 30,
    makerMinPrice: 600,
    takerSize: 40,
    takerMaxPrice: 640,
    takerUsdcBal: 50000,
  },
];

function pseudoHandle(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  const a = h1.toString(16).padStart(8, "0");
  const b = h2.toString(16).padStart(8, "0");
  return `0x${a}${b}...${b.slice(0, 4)}0500`;
}

export function CircuitSimulator() {
  const [makerEscrow, setMakerEscrow] = useState(50);
  const [makerMinSize, setMakerMinSize] = useState(5);
  const [makerMaxSize, setMakerMaxSize] = useState(30);
  const [makerMinPrice, setMakerMinPrice] = useState(600);
  const [takerSize, setTakerSize] = useState(20);
  const [takerMaxPrice, setTakerMaxPrice] = useState(620);
  const [takerUsdcBal, setTakerUsdcBal] = useState(25000);

  const applyPreset = (p: Preset) => {
    setMakerEscrow(p.makerEscrow);
    setMakerMinSize(p.makerMinSize);
    setMakerMaxSize(p.makerMaxSize);
    setMakerMinPrice(p.makerMinPrice);
    setTakerSize(p.takerSize);
    setTakerMaxPrice(p.takerMaxPrice);
    setTakerUsdcBal(p.takerUsdcBal);
  };

  const sim = useMemo(() => {
    const priceOk = takerMaxPrice >= makerMinPrice;
    const sizeOk = takerSize >= makerMinSize && takerSize <= makerMaxSize;
    const escrowOk = takerSize > 0 && takerSize <= makerEscrow;
    const safeSpread = priceOk ? takerMaxPrice - makerMinPrice : 0;
    const clearPrice = makerMinPrice + Math.floor(safeSpread / 2);
    const requiredQuote = takerSize * clearPrice;
    const crosses = priceOk && sizeOk && escrowOk && requiredQuote > 0;
    const targetQuote = crosses ? requiredQuote : 0;
    // ERC-7984 confidentialTransferFrom moves targetQuote if balance >= targetQuote, else encrypted 0
    const paidQuote = takerUsdcBal >= targetQuote ? targetQuote : 0;
    const settled = paidQuote > 0;
    const fillBase = settled ? takerSize : 0;
    const fillQuote = settled ? paidQuote : 0;
    const settledPrice = settled ? clearPrice : 0;
    const remainingEscrow = makerEscrow - fillBase;

    const reason = settled
      ? "Matched and settled atomically at hidden midpoint."
      : !priceOk
        ? "Bid below maker floor. Zero tokens moved, floor stays hidden."
        : !sizeOk
          ? "Size outside encrypted [min, max]. Zero tokens moved."
          : !escrowOk
            ? "Size exceeds remaining encrypted escrow. Zero tokens moved."
            : "Taker cUSDC balance insufficient. ERC-7984 moved 0; escrow untouched.";

    const seed = `${makerEscrow}-${makerMinSize}-${makerMaxSize}-${makerMinPrice}-${takerSize}-${takerMaxPrice}-${takerUsdcBal}`;
    return {
      priceOk,
      sizeOk,
      escrowOk,
      clearPrice,
      requiredQuote,
      crosses,
      paidQuote,
      settled,
      fillBase,
      fillQuote,
      settledPrice,
      remainingEscrow,
      reason,
      handles: {
        settled: pseudoHandle(seed + "s"),
        fillBase: pseudoHandle(seed + "b"),
        fillQuote: pseudoHandle(seed + "q"),
        clearPrice: pseudoHandle(seed + "p"),
      },
    };
  }, [makerEscrow, makerMinSize, makerMaxSize, makerMinPrice, takerSize, takerMaxPrice, takerUsdcBal]);

  return (
    <div className="stack">
      <div className="status-box warn">
        <strong>Local interactive preview of QuietDesk.sol.</strong> Every step below mirrors the exact Solidity FHE circuit in{" "}
        <span className="mono">src/QuietDesk.sol</span> (no wallet needed). Switch to the{" "}
        <strong>Live BSC Testnet Desk</strong> tab to execute real Zama FHEVM transactions on Chain ID 97.
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="btn btn-sm" onClick={() => applyPreset(p)}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Lock size={15} /> Maker Hidden Quote (Encrypted Inputs)
            </span>
            <span className="badge badge-amber">euint64 x 4</span>
          </div>
          <div className="stack">
            <div className="field">
              <label>
                <span>Escrowed Base Inventory (cWBNB)</span>
                <span className="mono">{makerEscrow} cWBNB</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={makerEscrow}
                  onChange={(e) => setMakerEscrow(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label>
                  <span>Min Trade Size</span>
                  <span className="mono">{makerMinSize} cWBNB</span>
                </label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={100}
                  value={makerMinSize}
                  onChange={(e) => setMakerMinSize(Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
              <div className="field">
                <label>
                  <span>Max Trade Size</span>
                  <span className="mono">{makerMaxSize} cWBNB</span>
                </label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={100}
                  value={makerMaxSize}
                  onChange={(e) => setMakerMaxSize(Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
            </div>
            <div className="field">
              <label>
                <span>Hidden Reserve Floor Price (cUSDC / cWBNB)</span>
                <span className="mono">${makerMinPrice}.00</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={500}
                  max={700}
                  step={2}
                  value={makerMinPrice}
                  onChange={(e) => setMakerMinPrice(Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Lock size={15} /> Taker Blind RFQ (Encrypted Inputs)
            </span>
            <span className="badge badge-amber">euint64 x 2</span>
          </div>
          <div className="stack">
            <div className="field">
              <label>
                <span>Requested Size (cWBNB)</span>
                <span className="mono">{takerSize} cWBNB</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={takerSize}
                  onChange={(e) => setTakerSize(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="field">
              <label>
                <span>Hidden Max Bid Price (cUSDC / cWBNB)</span>
                <span className="mono">${takerMaxPrice}.00</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={500}
                  max={700}
                  step={2}
                  value={takerMaxPrice}
                  onChange={(e) => setTakerMaxPrice(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="field">
              <label>
                <span>Taker Shielded cUSDC Balance</span>
                <span className="mono">${takerUsdcBal.toLocaleString()} cUSDC</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={0}
                  max={50000}
                  step={100}
                  value={takerUsdcBal}
                  onChange={(e) => setTakerUsdcBal(Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel panel-dark">
          <div className="panel-header">
            <span className="panel-title">
              <EyeOff size={15} /> Public BscScan Observer View
            </span>
            <span className="badge badge-dark">Identical on Hit &amp; Miss</span>
          </div>
          <table className="kv-table">
            <tbody>
              <tr>
                <th>Event Emitted</th>
                <td className="mono">RfqEvaluated(rfqId, quoteId, taker)</td>
              </tr>
              <tr>
                <th>Unindexed Data Bytes</th>
                <td className="mono">0 bytes</td>
              </tr>
              <tr>
                <th>ERC-7984 Transfers</th>
                <td className="mono">2 ConfidentialTransfer logs (always)</td>
              </tr>
              <tr>
                <th>FHE Transaction HCU</th>
                <td className="mono">
                  {VERIFIED_BENCHMARK.hcuTxHit.toLocaleString()} HCU (constant)
                </td>
              </tr>
              <tr>
                <th>FHE Critical Depth</th>
                <td className="mono">
                  {VERIFIED_BENCHMARK.hcuDepthHit.toLocaleString()} HCU (constant)
                </td>
              </tr>
              <tr>
                <th>Stored Handles</th>
                <td>
                  <span className="handle-chip">{sim.handles.settled}</span>{" "}
                  <span className="handle-chip">{sim.handles.clearPrice}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p className="panel-note">
            An outside observer cannot distinguish a filled $12,200 trade from a missed $595 fishing attempt or an
            underfunded grief call. Both execute the exact same FHE circuit and emit two encrypted ERC-7984 transfer
            events.
          </p>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Eye size={15} /> Counterparty Decrypted Receipt
            </span>
            {sim.settled ? (
              <span className="badge badge-emerald">
                <ShieldCheck size={13} /> SETTLED
              </span>
            ) : (
              <span className="badge badge-red">
                <ShieldAlert size={13} /> NO FILL (0 MOVED)
              </span>
            )}
          </div>
          <div className="circuit-list">
            <div className="circuit-row">
              <span className="mono">FHE.ge / FHE.le</span>
              <span>Price crosses ({sim.priceOk ? "yes" : "no"}), size in bounds ({sim.sizeOk ? "yes" : "no"}), escrow covers ({sim.escrowOk ? "yes" : "no"})</span>
              <span className="mono">{sim.crosses ? "TRUE" : "FALSE"}</span>
            </div>
            <div className="circuit-row">
              <span className="mono">FHE.shr(spread, 1)</span>
              <span>Overflow-free midpoint clearing price</span>
              <span className="mono">{sim.settled ? `$${sim.settledPrice}.00` : "$0.00"}</span>
            </div>
            <div className="circuit-row">
              <span className="mono">ERC-7984 Pull</span>
              <span>cUSDC moved from Taker to Maker (needed ${sim.requiredQuote.toLocaleString()})</span>
              <span className="mono">${sim.fillQuote.toLocaleString()}</span>
            </div>
            <div className="circuit-row">
              <span className="mono">FHE.gt(paid, 0)</span>
              <span>Anti-grief solvency gate + cWBNB release from Desk</span>
              <span className="mono">{sim.fillBase} cWBNB</span>
            </div>
            <div className="circuit-row">
              <span className="mono">q.escrowed</span>
              <span>Maker remaining encrypted escrow balance</span>
              <span className="mono">{sim.remainingEscrow} cWBNB</span>
            </div>
          </div>
          <p className="panel-note">{sim.reason}</p>
        </div>
      </div>
    </div>
  );
}
