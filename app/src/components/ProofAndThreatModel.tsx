import { ExternalLink, Shield, Terminal } from "lucide-react";
import { ADDRESSES, BSCSCAN_BASE, IS_LIVE_DEPLOYED, VERIFIED_BENCHMARK, VERIFIED_TESTNET_TXS } from "../contracts";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function ProofAndThreatModel() {
  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">
            <Shield size={15} /> Confidentiality Design &amp; Threat Model
          </span>
          <span className="badge badge-emerald">Honest Disclosure</span>
        </div>
        <table className="kv-table">
          <thead>
            <tr>
              <th>Data Field</th>
              <th>On-Chain State</th>
              <th>Who Can Decrypt (Zama ACL)</th>
              <th>What BscScan Sees</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Maker reserve floor (minPrice)</td>
              <td className="mono">euint64</td>
              <td>Maker only (never Taker, never Auditor)</td>
              <td className="mono">bytes32 ciphertext handle</td>
            </tr>
            <tr>
              <td>Maker size bounds &amp; escrow balance</td>
              <td className="mono">euint64 x 3</td>
              <td>Maker only</td>
              <td className="mono">bytes32 ciphertext handles</td>
            </tr>
            <tr>
              <td>Taker RFQ size &amp; max bid</td>
              <td className="mono">euint64 x 2</td>
              <td>Ephemeral input (never stored in clear)</td>
              <td className="mono">Encrypted input + Zama proof</td>
            </tr>
            <tr>
              <td>Did the RFQ match? (settled)</td>
              <td className="mono">ebool</td>
              <td>Maker, Taker, optional per-RFQ Auditor</td>
              <td className="mono">Hidden (same tx path &amp; HCU)</td>
            </tr>
            <tr>
              <td>Clearing midpoint, base &amp; cUSDC fill</td>
              <td className="mono">euint64 x 3</td>
              <td>Maker, Taker, optional per-RFQ Auditor</td>
              <td className="mono">ERC-7984 encrypted transfer handles</td>
            </tr>
            <tr>
              <td>Public metadata (explicitly public)</td>
              <td className="mono">plaintext</td>
              <td>Everyone</td>
              <td>Maker address, Taker address, token pair, quote expiry, timestamp</td>
            </tr>
          </tbody>
        </table>
        <p className="panel-note">
          Limits stated plainly: Wallet addresses (maker and taker) and transaction timing are public on BNB Smart
          Chain. QuietDesk hides reserve prices, trade sizes, fill status, and settlement amounts, and stops
          counterparty price-fishing and underfunded taker griefing.
        </p>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <Terminal size={15} /> Measured FHEVM HCU Benchmark
            </span>
            <span className="badge badge-emerald">0 HCU Variance</span>
          </div>
          <table className="kv-table">
            <thead>
              <tr>
                <th>Metric (20 mixed RFQs: 10 hits, 10 misses)</th>
                <th>Hit</th>
                <th>Miss</th>
                <th>Zama Cap</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Transaction HCU</td>
                <td className="mono">{VERIFIED_BENCHMARK.hcuTxHit.toLocaleString()}</td>
                <td className="mono">{VERIFIED_BENCHMARK.hcuTxMiss.toLocaleString()}</td>
                <td className="mono">{VERIFIED_BENCHMARK.hcuTxLimit.toLocaleString()} (32.7%)</td>
              </tr>
              <tr>
                <td>Critical Path Depth HCU</td>
                <td className="mono">{VERIFIED_BENCHMARK.hcuDepthHit.toLocaleString()}</td>
                <td className="mono">{VERIFIED_BENCHMARK.hcuDepthMiss.toLocaleString()}</td>
                <td className="mono">{VERIFIED_BENCHMARK.hcuDepthLimit.toLocaleString()} (88.4%)</td>
              </tr>
              <tr>
                <td>RfqEvaluated Event Data</td>
                <td className="mono">0 bytes</td>
                <td className="mono">0 bytes</td>
                <td className="mono">Constant</td>
              </tr>
              <tr>
                <td>Foundry Unit + Fuzz Suite</td>
                <td className="mono" colSpan={3}>
                  {VERIFIED_BENCHMARK.unitTestsPassed}/{VERIFIED_BENCHMARK.unitTestsTotal} tests passed,{" "}
                  {VERIFIED_BENCHMARK.fuzzRuns}/{VERIFIED_BENCHMARK.fuzzRuns} fuzz runs passed
                </td>
              </tr>
            </tbody>
          </table>
          <p className="panel-note">
            Reproduce locally in 10 seconds: <span className="mono">cd contracts &amp;&amp; forge test -vv</span> using{" "}
            <span className="mono">@fhevm/forge@0.14.2</span> and <span className="mono">@fhevm/solidity@0.14.9</span>.
          </p>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">BSC Testnet Contracts (Chain ID 97)</span>
            <span className={`badge ${IS_LIVE_DEPLOYED ? "badge-emerald" : "badge-amber"}`}>
              {IS_LIVE_DEPLOYED ? "Live on Chain 97" : "Ready to Deploy"}
            </span>
          </div>
          <table className="kv-table">
            <tbody>
              <tr>
                <th>QuietDesk Core</th>
                <td className="mono">
                  {IS_LIVE_DEPLOYED ? (
                    <a href={`${BSCSCAN_BASE}/address/${ADDRESSES.quietDesk}`} target="_blank" rel="noreferrer">
                      {shortAddr(ADDRESSES.quietDesk)} <ExternalLink size={11} />
                    </a>
                  ) : (
                    "Pending testnet deploy"
                  )}
                </td>
              </tr>
              <tr>
                <th>Zama cUSDCMock (Official)</th>
                <td className="mono">
                  <a href={`${BSCSCAN_BASE}/address/${ADDRESSES.cUsdcMock}`} target="_blank" rel="noreferrer">
                    {shortAddr(ADDRESSES.cUsdcMock)} <ExternalLink size={11} />
                  </a>
                </td>
              </tr>
              <tr>
                <th>Zama USDCMock (Official)</th>
                <td className="mono">
                  <a href={`${BSCSCAN_BASE}/address/${ADDRESSES.usdcMock}`} target="_blank" rel="noreferrer">
                    {shortAddr(ADDRESSES.usdcMock)} <ExternalLink size={11} />
                  </a>
                </td>
              </tr>
              <tr>
                <th>QuietDesk cWBNB (ERC-7984)</th>
                <td className="mono">
                  {IS_LIVE_DEPLOYED ? (
                    <a href={`${BSCSCAN_BASE}/address/${ADDRESSES.cWbnb}`} target="_blank" rel="noreferrer">
                      {shortAddr(ADDRESSES.cWbnb)} <ExternalLink size={11} />
                    </a>
                  ) : (
                    "Pending testnet deploy"
                  )}
                </td>
              </tr>
              <tr>
                <th>Zama BNB_ACL_HOST</th>
                <td className="mono">
                  <a href={`${BSCSCAN_BASE}/address/${ADDRESSES.zamaAcl}`} target="_blank" rel="noreferrer">
                    {shortAddr(ADDRESSES.zamaAcl)} <ExternalLink size={11} />
                  </a>
                </td>
              </tr>
              <tr>
                <th>Zama BNB_FHEVM_EXECUTOR</th>
                <td className="mono">
                  <a href={`${BSCSCAN_BASE}/address/${ADDRESSES.zamaExecutor}`} target="_blank" rel="noreferrer">
                    {shortAddr(ADDRESSES.zamaExecutor)} <ExternalLink size={11} />
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {VERIFIED_TESTNET_TXS.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Live BSC Testnet Verified Transactions</span>
            <span className="badge badge-emerald">On-Chain Proof</span>
          </div>
          <table className="kv-table">
            <thead>
              <tr>
                <th>Run</th>
                <th>Type</th>
                <th>Gas Used</th>
                <th>Public Event Data</th>
                <th>BscScan Tx</th>
              </tr>
            </thead>
            <tbody>
              {VERIFIED_TESTNET_TXS.map((tx) => (
                <tr key={tx.txHash}>
                  <td>{tx.label}</td>
                  <td>
                    <span className={`badge ${tx.kind === "HIT" ? "badge-emerald" : "badge-amber"}`}>{tx.kind}</span>
                  </td>
                  <td className="mono">{tx.gasUsed}</td>
                  <td className="mono">{tx.publicEventDataBytes} bytes</td>
                  <td className="mono">
                    <a href={`${BSCSCAN_BASE}/tx/${tx.txHash}`} target="_blank" rel="noreferrer">
                      {shortAddr(tx.txHash)} <ExternalLink size={11} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
