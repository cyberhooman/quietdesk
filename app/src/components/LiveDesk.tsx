import { useCallback, useEffect, useState } from "react";
import {
  useAccount,
  useChainId,
  useConnect,
  usePublicClient,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { parseUnits, type Address, type Hex } from "viem";
import { useEncrypt, useGrantPermit, useHasPermit, useZamaSDK } from "@zama-fhe/react-sdk";
import {
  ArrowRightLeft,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Wallet,
} from "lucide-react";
import {
  ADDRESSES,
  BSCSCAN_BASE,
  BSC_TESTNET_CHAIN_ID,
  ERC7984_WRAPPER_ABI,
  IS_LIVE_DEPLOYED,
  MOCK_ERC20_ABI,
  QUIET_DESK_ABI,
  SCALE,
} from "../contracts";

interface QuoteSummary {
  id: bigint;
  maker: Address;
  baseToken: Address;
  quoteToken: Address;
  expiry: bigint;
  active: boolean;
}

interface DecryptedReceipt {
  rfqId: string;
  quoteId: string;
  maker: Address;
  taker: Address;
  settled: boolean;
  fillBase: string;
  fillQuote: string;
  clearPrice: string;
  handles: {
    settled: Hex;
    fillBase: Hex;
    fillQuote: Hex;
    clearPrice: Hex;
  };
}

function fmt6(v: bigint): string {
  const whole = v / SCALE;
  const frac = (v % SCALE).toString().padStart(6, "0").slice(0, 2);
  return `${whole.toLocaleString()}.${frac}`;
}

function shortAddr(a: string): string {
  return `${a.slice(0, 6)}...${a.slice(-4)}`;
}

function toUnits6(input: string): bigint {
  const cleaned = input.trim();
  if (!cleaned || Number.isNaN(Number(cleaned))) return 0n;
  return parseUnits(cleaned, 6);
}

export function LiveDesk() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { connect, connectors } = useConnect();
  const { switchChain } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: BSC_TESTNET_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const sdk = useZamaSDK();
  const encrypt = useEncrypt();
  const { mutateAsync: grantPermit, isPending: grantingPermit } = useGrantPermit();

  const scopedContracts: Address[] = IS_LIVE_DEPLOYED
    ? [ADDRESSES.quietDesk, ADDRESSES.cUsdcMock, ADDRESSES.cWbnb]
    : [ADDRESSES.cUsdcMock];

  const { data: hasPermit, refetch: refetchPermit } = useHasPermit({ contractAddresses: scopedContracts });

  const [status, setStatus] = useState<{ kind: "idle" | "ok" | "err" | "warn"; msg: string; tx?: string }>({
    kind: "idle",
    msg: "",
  });
  const [busy, setBusy] = useState<string | null>(null);

  // Public + decrypted balances
  const [pubUsdc, setPubUsdc] = useState<string>("—");
  const [pubWbnb, setPubWbnb] = useState<string>("—");
  const [cUsdcBal, setCUsdcBal] = useState<string>("Locked");
  const [cWbnbBal, setCWbnbBal] = useState<string>("Locked");
  const [cUsdcOp, setCUsdcOp] = useState<boolean>(false);
  const [cWbnbOp, setCWbnbOp] = useState<boolean>(false);

  // On-chain quotes
  const [quotes, setQuotes] = useState<QuoteSummary[]>([]);
  const [nextRfq, setNextRfq] = useState<bigint>(1n);

  // Maker form
  const [makerEscrow, setMakerEscrow] = useState("25");
  const [makerMinSize, setMakerMinSize] = useState("5");
  const [makerMaxSize, setMakerMaxSize] = useState("25");
  const [makerMinPrice, setMakerMinPrice] = useState("600");

  // Taker form
  const [selectedQuoteId, setSelectedQuoteId] = useState("1");
  const [takerSize, setTakerSize] = useState("10");
  const [takerMaxPrice, setTakerMaxPrice] = useState("620");

  // Receipt & Audit
  const [inspectRfqId, setInspectRfqId] = useState("1");
  const [receipt, setReceipt] = useState<DecryptedReceipt | null>(null);
  const [auditorAddr, setAuditorAddr] = useState("");

  // Reset decrypted private state when wallet or chain changes
  useEffect(() => {
    setCUsdcBal("Locked");
    setCWbnbBal("Locked");
    setReceipt(null);
  }, [address, chainId]);

  const refreshOnChain = useCallback(async () => {
    if (!publicClient) return;
    try {
      if (address) {
        const uBal = await publicClient.readContract({
          address: ADDRESSES.usdcMock,
          abi: MOCK_ERC20_ABI,
          functionName: "balanceOf",
          args: [address],
        });
        setPubUsdc(fmt6(uBal));

        if (IS_LIVE_DEPLOYED) {
          const [wBal, opUsdc, opWbnb] = await Promise.all([
            publicClient.readContract({
              address: ADDRESSES.wbnbMock,
              abi: MOCK_ERC20_ABI,
              functionName: "balanceOf",
              args: [address],
            }),
            publicClient.readContract({
              address: ADDRESSES.cUsdcMock,
              abi: ERC7984_WRAPPER_ABI,
              functionName: "isOperator",
              args: [address, ADDRESSES.quietDesk],
            }),
            publicClient.readContract({
              address: ADDRESSES.cWbnb,
              abi: ERC7984_WRAPPER_ABI,
              functionName: "isOperator",
              args: [address, ADDRESSES.quietDesk],
            }),
          ]);
          setPubWbnb((Number(wBal) / 1e18).toFixed(2));
          setCUsdcOp(opUsdc);
          setCWbnbOp(opWbnb);
        }
      }

      if (IS_LIVE_DEPLOYED) {
        const [nq, nr] = await Promise.all([
          publicClient.readContract({
            address: ADDRESSES.quietDesk,
            abi: QUIET_DESK_ABI,
            functionName: "nextQuoteId",
          }),
          publicClient.readContract({
            address: ADDRESSES.quietDesk,
            abi: QUIET_DESK_ABI,
            functionName: "nextRfqId",
          }),
        ]);
        setNextRfq(nr);
        const ids: bigint[] = [];
        const start = nq > 10n ? nq - 10n : 1n;
        for (let id = nq - 1n; id >= start && id >= 1n; id--) {
          ids.push(id);
        }
        const list = await Promise.all(
          ids.map(async (id) => {
            const [maker, baseToken, quoteToken, expiry, active] = await publicClient.readContract({
              address: ADDRESSES.quietDesk,
              abi: QUIET_DESK_ABI,
              functionName: "getQuoteMeta",
              args: [id],
            });
            return { id, maker, baseToken, quoteToken, expiry, active };
          }),
        );
        setQuotes(list);
        if (list.length > 0 && selectedQuoteId === "1") {
          setSelectedQuoteId(list[0].id.toString());
        }
        if (nr > 1n) {
          setInspectRfqId((nr - 1n).toString());
        }
      }
    } catch {
      // ignore transient RPC errors
    }
  }, [address, publicClient, selectedQuoteId]);

  useEffect(() => {
    refreshOnChain();
  }, [refreshOnChain]);

  const wrongChain = isConnected && chainId !== BSC_TESTNET_CHAIN_ID;

  async function runTx(label: string, fn: () => Promise<Hex>) {
    setBusy(label);
    setStatus({ kind: "warn", msg: `${label}: confirm in wallet...` });
    try {
      const hash = await fn();
      setStatus({ kind: "warn", msg: `${label}: waiting for BSC Testnet confirmation...`, tx: hash });
      if (publicClient) {
        await publicClient.waitForTransactionReceipt({ hash });
      }
      setStatus({ kind: "ok", msg: `${label} confirmed on BSC Testnet.`, tx: hash });
      await refreshOnChain();
      return hash;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus({ kind: "err", msg: `${label} failed: ${msg.slice(0, 220)}` });
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function handleUnlockBalances() {
    if (!address || !publicClient) return;
    setBusy("Unlocking");
    try {
      if (!hasPermit) {
        setStatus({ kind: "warn", msg: "Sign scoped EIP-712 permit for QuietDesk, cUSDCMock, and cWBNB..." });
        await grantPermit(scopedContracts);
        await refetchPermit();
      }
      setStatus({ kind: "warn", msg: "Decrypting ERC-7984 balances via Zama testnet relayer..." });
      const items: { encryptedValue: Hex; contractAddress: Address }[] = [];
      const hUsdc = await publicClient.readContract({
        address: ADDRESSES.cUsdcMock,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "confidentialBalanceOf",
        args: [address],
      });
      if (hUsdc !== "0x0000000000000000000000000000000000000000000000000000000000000000") {
        items.push({ encryptedValue: hUsdc, contractAddress: ADDRESSES.cUsdcMock });
      } else {
        setCUsdcBal("0.00");
      }

      let hWbnb: Hex = "0x0000000000000000000000000000000000000000000000000000000000000000";
      if (IS_LIVE_DEPLOYED) {
        hWbnb = await publicClient.readContract({
          address: ADDRESSES.cWbnb,
          abi: ERC7984_WRAPPER_ABI,
          functionName: "confidentialBalanceOf",
          args: [address],
        });
        if (hWbnb !== "0x0000000000000000000000000000000000000000000000000000000000000000") {
          items.push({ encryptedValue: hWbnb, contractAddress: ADDRESSES.cWbnb });
        } else {
          setCWbnbBal("0.00");
        }
      }

      if (items.length > 0) {
        const res = await sdk.decryption.decryptValues(items);
        if (res[hUsdc] !== undefined) setCUsdcBal(fmt6(BigInt(res[hUsdc] as bigint)));
        if (IS_LIVE_DEPLOYED && res[hWbnb] !== undefined) setCWbnbBal(fmt6(BigInt(res[hWbnb] as bigint)));
      }
      setStatus({ kind: "ok", msg: "Confidential balances decrypted with your scoped EIP-712 permit." });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus({ kind: "err", msg: `Decrypt failed: ${msg.slice(0, 220)}` });
    } finally {
      setBusy(null);
    }
  }

  async function handleMintAndWrapUsdc() {
    if (!address) return;
    const amt = parseUnits("50000", 6);
    const h1 = await runTx("Mint 50,000 USDCMock", () =>
      writeContractAsync({
        address: ADDRESSES.usdcMock,
        abi: MOCK_ERC20_ABI,
        functionName: "mint",
        args: [address, amt],
      }),
    );
    if (!h1) return;
    const h2 = await runTx("Approve USDCMock", () =>
      writeContractAsync({
        address: ADDRESSES.usdcMock,
        abi: MOCK_ERC20_ABI,
        functionName: "approve",
        args: [ADDRESSES.cUsdcMock, amt],
      }),
    );
    if (!h2) return;
    await runTx("Wrap into Zama cUSDCMock", () =>
      writeContractAsync({
        address: ADDRESSES.cUsdcMock,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "wrap",
        args: [address, amt],
      }),
    );
  }

  async function handleMintAndWrapWbnb() {
    if (!address || !IS_LIVE_DEPLOYED) return;
    const amt = parseUnits("50", 18);
    const h1 = await runTx("Mint 50 WBNBMock", () =>
      writeContractAsync({
        address: ADDRESSES.wbnbMock,
        abi: MOCK_ERC20_ABI,
        functionName: "mint",
        args: [address, amt],
      }),
    );
    if (!h1) return;
    const h2 = await runTx("Approve WBNBMock", () =>
      writeContractAsync({
        address: ADDRESSES.wbnbMock,
        abi: MOCK_ERC20_ABI,
        functionName: "approve",
        args: [ADDRESSES.cWbnb, amt],
      }),
    );
    if (!h2) return;
    await runTx("Wrap into cWBNB", () =>
      writeContractAsync({
        address: ADDRESSES.cWbnb,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "wrap",
        args: [address, amt],
      }),
    );
  }

  async function handleApproveOperator(tokenAddr: Address, label: string) {
    if (!IS_LIVE_DEPLOYED) return;
    const until = Math.floor(Date.now() / 1000) + 7 * 86400;
    await runTx(`Set QuietDesk Operator (${label})`, () =>
      writeContractAsync({
        address: tokenAddr,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "setOperator",
        args: [ADDRESSES.quietDesk, until],
      }),
    );
  }

  async function handleCreateQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!address || !IS_LIVE_DEPLOYED) return;
    setBusy("Encrypting quote");
    setStatus({ kind: "warn", msg: "Encrypting 4 quote bounds in browser via Zama FHE WASM..." });
    try {
      const enc = await encrypt.mutateAsync({
        values: [
          { value: toUnits6(makerEscrow), type: "euint64" },
          { value: toUnits6(makerMinSize), type: "euint64" },
          { value: toUnits6(makerMaxSize), type: "euint64" },
          { value: toUnits6(makerMinPrice), type: "euint64" },
        ],
        contractAddress: ADDRESSES.quietDesk,
        userAddress: address,
      });
      const expiry = BigInt(Math.floor(Date.now() / 1000) + 7 * 86400);
      await runTx("Post Blind Quote", () =>
        writeContractAsync({
          address: ADDRESSES.quietDesk,
          abi: QUIET_DESK_ABI,
          functionName: "createQuote",
          args: [
            ADDRESSES.cWbnb,
            ADDRESSES.cUsdcMock,
            expiry,
            enc.encryptedValues[0] as Hex,
            enc.encryptedValues[1] as Hex,
            enc.encryptedValues[2] as Hex,
            enc.encryptedValues[3] as Hex,
            enc.inputProof as Hex,
          ],
        }),
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ kind: "err", msg: `Quote encryption failed: ${msg.slice(0, 220)}` });
      setBusy(null);
    }
  }

  async function handleSubmitRfq(e: React.FormEvent) {
    e.preventDefault();
    if (!address || !IS_LIVE_DEPLOYED) return;
    setBusy("Encrypting RFQ");
    setStatus({ kind: "warn", msg: "Encrypting RFQ size and max bid via Zama FHE WASM..." });
    try {
      const enc = await encrypt.mutateAsync({
        values: [
          { value: toUnits6(takerSize), type: "euint64" },
          { value: toUnits6(takerMaxPrice), type: "euint64" },
        ],
        contractAddress: ADDRESSES.quietDesk,
        userAddress: address,
      });
      await runTx("Submit Blind RFQ (1-tx FHE settlement)", () =>
        writeContractAsync({
          address: ADDRESSES.quietDesk,
          abi: QUIET_DESK_ABI,
          functionName: "submitRfq",
          args: [
            BigInt(selectedQuoteId),
            enc.encryptedValues[0] as Hex,
            enc.encryptedValues[1] as Hex,
            enc.inputProof as Hex,
          ],
        }),
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ kind: "err", msg: `RFQ encryption failed: ${msg.slice(0, 220)}` });
      setBusy(null);
    }
  }

  async function handleDecryptReceipt() {
    if (!address || !publicClient || !IS_LIVE_DEPLOYED) return;
    setBusy("Decrypting receipt");
    try {
      if (!hasPermit) {
        await grantPermit(scopedContracts);
        await refetchPermit();
      }
      const id = BigInt(inspectRfqId);
      const [meta, handles] = await Promise.all([
        publicClient.readContract({
          address: ADDRESSES.quietDesk,
          abi: QUIET_DESK_ABI,
          functionName: "getReceiptMeta",
          args: [id],
        }),
        publicClient.readContract({
          address: ADDRESSES.quietDesk,
          abi: QUIET_DESK_ABI,
          functionName: "getReceiptHandles",
          args: [id],
        }),
      ]);
      const [settledH, fillBaseH, fillQuoteH, clearPriceH] = handles;
      const clear = await sdk.decryption.decryptValues([
        { encryptedValue: settledH, contractAddress: ADDRESSES.quietDesk },
        { encryptedValue: fillBaseH, contractAddress: ADDRESSES.quietDesk },
        { encryptedValue: fillQuoteH, contractAddress: ADDRESSES.quietDesk },
        { encryptedValue: clearPriceH, contractAddress: ADDRESSES.quietDesk },
      ]);
      setReceipt({
        rfqId: id.toString(),
        quoteId: meta[0].toString(),
        maker: meta[1],
        taker: meta[2],
        settled: Boolean(clear[settledH]),
        fillBase: fmt6(BigInt(clear[fillBaseH] as bigint)),
        fillQuote: fmt6(BigInt(clear[fillQuoteH] as bigint)),
        clearPrice: fmt6(BigInt(clear[clearPriceH] as bigint)),
        handles: {
          settled: settledH,
          fillBase: fillBaseH,
          fillQuote: fillQuoteH,
          clearPrice: clearPriceH,
        },
      });
      setStatus({ kind: "ok", msg: `Receipt #${id} decrypted via Zama KMS relayer.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ kind: "err", msg: `Cannot decrypt Receipt #${inspectRfqId}: ${msg.slice(0, 220)}` });
    } finally {
      setBusy(null);
    }
  }

  async function handleGrantAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!IS_LIVE_DEPLOYED || !auditorAddr.startsWith("0x")) return;
    await runTx(`Grant Audit Access (RFQ #${inspectRfqId})`, () =>
      writeContractAsync({
        address: ADDRESSES.quietDesk,
        abi: QUIET_DESK_ABI,
        functionName: "grantAuditAccess",
        args: [BigInt(inspectRfqId), auditorAddr as Address],
      }),
    );
  }

  return (
    <div className="stack">
      {!IS_LIVE_DEPLOYED && (
        <div className="status-box warn">
          <strong>Contracts compiled &amp; verified locally (9/9 tests, 128 fuzz runs).</strong> Set{" "}
          <span className="mono">VITE_QUIET_DESK</span>, <span className="mono">VITE_CWBNB</span>, and{" "}
          <span className="mono">VITE_WBNB_MOCK</span> after running <span className="mono">Deploy.s.sol</span> on BSC
          Testnet (Chain ID 97) to activate live transactions. Zama&apos;s official{" "}
          <span className="mono">cUSDCMock</span> is already pre-wired.
        </div>
      )}

      {status.msg && (
        <div className={`status-box ${status.kind === "ok" ? "ok" : status.kind === "err" ? "err" : "warn"}`}>
          <div>{status.msg}</div>
          {status.tx && (
            <div style={{ marginTop: 6 }}>
              <a
                className="mono"
                href={`${BSCSCAN_BASE}/tx/${status.tx}`}
                target="_blank"
                rel="noreferrer"
                style={{ textDecoration: "underline" }}
              >
                Inspect on BscScan Testnet: {shortAddr(status.tx)} <ExternalLink size={12} />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Step 1: Wallet & Testnet Token Setup */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">
            <Wallet size={15} /> 1. BSC Testnet Wallet &amp; Shielded Inventory
          </span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {!isConnected ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => connectors[0] && connect({ connector: connectors[0] })}
              >
                Connect Wallet
              </button>
            ) : wrongChain ? (
              <button
                type="button"
                className="btn btn-emerald btn-sm"
                onClick={() => switchChain({ chainId: BSC_TESTNET_CHAIN_ID })}
              >
                Switch to BSC Testnet (97)
              </button>
            ) : (
              <span className="badge badge-emerald">
                <CheckCircle2 size={12} /> {shortAddr(address!)} on Chain 97
              </span>
            )}
            <button type="button" className="btn btn-sm" onClick={refreshOnChain} disabled={Boolean(busy)}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </div>

        <div className="grid-3">
          <div className="metric-card">
            <div className="metric-label">Zama cUSDCMock (Quote)</div>
            <div className="metric-value emerald">{cUsdcBal}</div>
            <div className="metric-label mono">Public USDCMock: {pubUsdc}</div>
            <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!isConnected || wrongChain || Boolean(busy)}
                onClick={handleMintAndWrapUsdc}
              >
                Mint &amp; Shield 50k
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy) || cUsdcOp}
                onClick={() => handleApproveOperator(ADDRESSES.cUsdcMock, "cUSDC")}
              >
                {cUsdcOp ? "Operator OK" : "Approve Desk"}
              </button>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-label">QuietDesk cWBNB (Base)</div>
            <div className="metric-value">{cWbnbBal}</div>
            <div className="metric-label mono">Public WBNBMock: {pubWbnb}</div>
            <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy)}
                onClick={handleMintAndWrapWbnb}
              >
                Mint &amp; Shield 50
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy) || cWbnbOp}
                onClick={() => handleApproveOperator(ADDRESSES.cWbnb, "cWBNB")}
              >
                {cWbnbOp ? "Operator OK" : "Approve Desk"}
              </button>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-label">Zama EIP-712 Decryption Permit</div>
            <div className="metric-value">{hasPermit ? "Active" : "Locked"}</div>
            <div className="metric-label">Scoped to QuietDesk + 2 tokens (1-day TTL)</div>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!isConnected || wrongChain || Boolean(busy) || grantingPermit}
                onClick={handleUnlockBalances}
              >
                <Unlock size={13} /> {hasPermit ? "Decrypt Balances" : "Sign Permit & Decrypt"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Step 2 & 3: Maker Quote + Taker Blind RFQ */}
      <div className="grid-2">
        <form className="panel" onSubmit={handleCreateQuote}>
          <div className="panel-header">
            <span className="panel-title">
              <Lock size={15} /> 2. Maker: Post Blind OTC Quote
            </span>
            <span className="badge badge-amber">4 Encrypted Inputs</span>
          </div>
          <div className="stack">
            <div className="form-row">
              <div className="field">
                <label>Escrow Inventory (cWBNB)</label>
                <input className="input" value={makerEscrow} onChange={(e) => setMakerEscrow(e.target.value)} />
              </div>
              <div className="field">
                <label>Hidden Reserve Floor ($ cUSDC)</label>
                <input className="input" value={makerMinPrice} onChange={(e) => setMakerMinPrice(e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label>Min Fill Size (cWBNB)</label>
                <input className="input" value={makerMinSize} onChange={(e) => setMakerMinSize(e.target.value)} />
              </div>
              <div className="field">
                <label>Max Fill Size (cWBNB)</label>
                <input className="input" value={makerMaxSize} onChange={(e) => setMakerMaxSize(e.target.value)} />
              </div>
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy)}
            >
              Encrypt Bounds &amp; Escrow cWBNB
            </button>
          </div>
        </form>

        <form className="panel" onSubmit={handleSubmitRfq}>
          <div className="panel-header">
            <span className="panel-title">
              <ArrowRightLeft size={15} /> 3. Taker: Submit Blind RFQ
            </span>
            <span className="badge badge-emerald">1-Tx Constant-Time Settle</span>
          </div>
          <div className="stack">
            <div className="field">
              <label>
                <span>Target Quote ID</span>
                <span className="mono">{quotes.length} live quotes</span>
              </label>
              <input
                className="input"
                value={selectedQuoteId}
                onChange={(e) => setSelectedQuoteId(e.target.value)}
              />
            </div>
            <div className="form-row">
              <div className="field">
                <label>Requested Size (cWBNB)</label>
                <input className="input" value={takerSize} onChange={(e) => setTakerSize(e.target.value)} />
              </div>
              <div className="field">
                <label>Hidden Max Bid ($ cUSDC)</label>
                <input className="input" value={takerMaxPrice} onChange={(e) => setTakerMaxPrice(e.target.value)} />
              </div>
            </div>
            <button
              type="submit"
              className="btn btn-emerald"
              disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy)}
            >
              Encrypt RFQ &amp; Evaluate Atomically
            </button>
          </div>
        </form>
      </div>

      {/* Live Desk Quotes + Private Receipt & Auditor */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">On-Chain Blind Quotes</span>
            <span className="badge badge-amber">Prices &amp; Sizes Hidden</span>
          </div>
          {quotes.length === 0 ? (
            <p className="panel-note">No live quotes loaded yet. Connect to BSC Testnet and post a quote above.</p>
          ) : (
            <table className="kv-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Maker</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((q) => (
                  <tr key={q.id.toString()}>
                    <td className="mono">#{q.id.toString()}</td>
                    <td className="mono">{shortAddr(q.maker)}</td>
                    <td>
                      <span className={`badge ${q.active ? "badge-emerald" : "badge-amber"}`}>
                        {q.active ? "Active" : "Cancelled"}
                      </span>
                    </td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setSelectedQuoteId(q.id.toString())}
                      >
                        Select
                      </button>
                      {q.active && address && q.maker.toLowerCase() === address.toLowerCase() && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            runTx(`Cancel Quote #${q.id}`, () =>
                              writeContractAsync({
                                address: ADDRESSES.quietDesk,
                                abi: QUIET_DESK_ABI,
                                functionName: "cancelQuote",
                                args: [q.id],
                              }),
                            )
                          }
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">
              <KeyRound size={15} /> 4. Private Receipt &amp; Selective Audit
            </span>
            <span className="mono" style={{ fontSize: 12 }}>
              Total RFQs: {(nextRfq > 0n ? nextRfq - 1n : 0n).toString()}
            </span>
          </div>
          <div className="stack">
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                placeholder="RFQ ID"
                value={inspectRfqId}
                onChange={(e) => setInspectRfqId(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy)}
                onClick={handleDecryptReceipt}
              >
                <ShieldCheck size={14} /> Decrypt Receipt
              </button>
            </div>

            {receipt && (
              <table className="kv-table">
                <tbody>
                  <tr>
                    <th>Status</th>
                    <td>
                      <span className={`badge ${receipt.settled ? "badge-emerald" : "badge-red"}`}>
                        {receipt.settled ? "SETTLED AT MIDPOINT" : "MISS (0 MOVED)"}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <th>Clearing Midpoint</th>
                    <td className="mono">${receipt.clearPrice} cUSDC / cWBNB</td>
                  </tr>
                  <tr>
                    <th>Base Delivered</th>
                    <td className="mono">{receipt.fillBase} cWBNB</td>
                  </tr>
                  <tr>
                    <th>Quote Paid</th>
                    <td className="mono">${receipt.fillQuote} cUSDC</td>
                  </tr>
                  <tr>
                    <th>Counterparties</th>
                    <td className="mono">
                      {shortAddr(receipt.maker)} → {shortAddr(receipt.taker)}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}

            <form onSubmit={handleGrantAudit} style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                placeholder="Auditor 0x address (grants read on this RFQ only)"
                value={auditorAddr}
                onChange={(e) => setAuditorAddr(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-sm"
                disabled={!isConnected || wrongChain || !IS_LIVE_DEPLOYED || Boolean(busy)}
              >
                Grant Audit
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
