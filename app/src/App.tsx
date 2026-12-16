import { useState } from "react";
import { Eye, EyeOff, Lock, Shield, SlidersHorizontal, Terminal } from "lucide-react";
import { BSCSCAN_BASE, ADDRESSES, IS_LIVE_DEPLOYED, VERIFIED_BENCHMARK } from "./contracts";
import { CircuitSimulator } from "./components/CircuitSimulator";
import { LiveDesk } from "./components/LiveDesk";
import { ProofAndThreatModel } from "./components/ProofAndThreatModel";

type TabId = "live" | "simulator" | "proof";

export function App() {
  const [tab, setTab] = useState<TabId>("simulator");

  return (
    <div>
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-mark">QD</div>
            <div>
              <span className="brand-name">QuietDesk</span>
            </div>
            <span className="brand-tag">BNB Chain x Zama FHEVM</span>
          </div>

          <div className="nav-actions">
            <a
              className="btn btn-sm"
              href={`${BSCSCAN_BASE}/address/${IS_LIVE_DEPLOYED ? ADDRESSES.quietDesk : ADDRESSES.cUsdcMock}`}
              target="_blank"
              rel="noreferrer"
            >
              BscScan Testnet
            </a>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setTab("live");
                document.querySelector(".tabs-bar")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              Open Live Desk
            </button>
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="container">
          <div className="hero-eyebrow">
            <Lock size={12} /> Constant-Time Blind Midpoint OTC · ERC-7984 cUSDC on BSC Testnet
          </div>

          <div className="hero-grid">
            <div>
              <h1>Trade OTC without showing prices.</h1>
              <p className="hero-sub">
                A maker escrows confidential cWBNB under a hidden floor price. A taker bids with Zama&apos;s cUSDC. In
                one atomic transaction, FHE checks crossing, settles at the exact midpoint, and makes a missed RFQ look
                identical to a filled trade on BscScan.
              </p>
            </div>

            <div className="metrics-strip">
              <div className="metric-card">
                <div className="metric-value emerald">0 gas</div>
                <div className="metric-label">Live BSC hit vs miss diff (2,067,295 == 2,067,295)</div>
              </div>
              <div className="metric-card">
                <div className="metric-value">
                  {(VERIFIED_BENCHMARK.hcuTxHit / 1_000_000).toFixed(2)}M
                </div>
                <div className="metric-label">Tx HCU (32.7% of Zama 20M cap)</div>
              </div>
              <div className="metric-card">
                <div className="metric-value">1 tx</div>
                <div className="metric-label">Atomic cUSDC fill (5.1s confirm)</div>
              </div>
            </div>
          </div>

          {/* Before / After Hero Showcase (visible on Screen 1 without wallet) */}
          <div className="split-showcase">
            <div className="panel panel-dark">
              <div className="panel-header">
                <span className="panel-title">
                  <EyeOff size={15} /> Public Chain View (Live on BSC Testnet)
                </span>
                <span className="badge badge-dark">Hit == Miss</span>
              </div>
              <table className="kv-table">
                <thead>
                  <tr>
                    <th>Observed Field</th>
                    <th>
                      <a
                        href={`${BSCSCAN_BASE}/tx/0x77923c3a7d8fa20cbed07e7039b6fb74f8339f85e4fae31941f85eb5b592ca0b`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ textDecoration: "underline" }}
                      >
                        RFQ #2 (Filled $12,200)
                      </a>
                    </th>
                    <th>
                      <a
                        href={`${BSCSCAN_BASE}/tx/0xa83871585921d9eda149bd094d1b961fb4b4fc7c125a6b0cc2af9f3894cb8a5f`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ textDecoration: "underline" }}
                      >
                        RFQ #3 (Missed $580)
                      </a>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Live BSC Gas Used</td>
                    <td className="mono">2,067,295 gas</td>
                    <td className="mono">2,067,295 gas</td>
                  </tr>
                  <tr>
                    <td>On-Chain Log Count</td>
                    <td className="mono">78 logs (0 B data)</td>
                    <td className="mono">78 logs (0 B data)</td>
                  </tr>
                  <tr>
                    <td>FHE Complexity</td>
                    <td className="mono">6,544,224 HCU</td>
                    <td className="mono">6,544,224 HCU</td>
                  </tr>
                  <tr>
                    <td>Depth HCU</td>
                    <td className="mono">4,419,000 HCU</td>
                    <td className="mono">4,419,000 HCU</td>
                  </tr>
                </tbody>
              </table>
              <p className="panel-note">
                Click either live BscScan transaction hash above. MEV bots cannot front-run a block trade and
                counterparties cannot fish your floor price because both outcomes execute the exact same constant-time
                FHE circuit.
              </p>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">
                  <Eye size={15} /> Private Counterparty View (Zama KMS Decrypt)
                </span>
                <span className="badge badge-emerald">ACL Enforced</span>
              </div>
              <table className="kv-table">
                <thead>
                  <tr>
                    <th>Receipt Field</th>
                    <th>RFQ #2 (Crossed)</th>
                    <th>RFQ #3 (Missed)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Settled</td>
                    <td>
                      <span className="badge badge-emerald">YES</span>
                    </td>
                    <td>
                      <span className="badge badge-red">NO</span>
                    </td>
                  </tr>
                  <tr>
                    <td>Clearing Midpoint</td>
                    <td className="mono">$610.00 cUSDC</td>
                    <td className="mono">$0.00</td>
                  </tr>
                  <tr>
                    <td>Base Delivered</td>
                    <td className="mono">20.00 cWBNB</td>
                    <td className="mono">0.00 cWBNB</td>
                  </tr>
                  <tr>
                    <td>Maker Reserve Floor</td>
                    <td className="mono">Hidden ($600, Maker ACL only)</td>
                    <td className="mono">Hidden (never leaked)</td>
                  </tr>
                </tbody>
              </table>
              <p className="panel-note">
                Need tax or compliance proof? Either party calls{" "}
                <span className="mono">grantAuditAccess(rfqId, auditor)</span> to disclose one settled receipt while
                keeping the reserve floor unreadable.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="container">
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${tab === "simulator" ? "active" : ""}`}
            onClick={() => setTab("simulator")}
          >
            <SlidersHorizontal size={15} /> Interactive FHE Circuit (No Wallet)
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "live" ? "active" : ""}`}
            onClick={() => setTab("live")}
          >
            <Terminal size={15} /> Live BSC Testnet Desk
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "proof" ? "active" : ""}`}
            onClick={() => setTab("proof")}
          >
            <Shield size={15} /> Threat Model &amp; Proof
          </button>
        </div>

        <main className="section">
          {tab === "simulator" && <CircuitSimulator />}
          {tab === "live" && <LiveDesk />}
          {tab === "proof" && <ProofAndThreatModel />}
        </main>

        <footer className="footer">
          <span>QuietDesk · Built for BNB Privacy Hackathon (Zama Confidential Onchain Finance Track)</span>
          <span className="mono">Zama FHEVM v0.14.9 · @zama-fhe/sdk v3.9.2 · BSC Testnet (97)</span>
        </footer>
      </div>
    </div>
  );
}

export default App;
