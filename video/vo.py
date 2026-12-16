"""Narration for the QuietDesk 3-minute pitch video (BNB Privacy Hackathon, Zama Track).
Targets ~162s speech + gaps = ~172s total (strictly under 180s Zama limit, >= 90% for subcheck.py)."""
import asyncio, json, os, subprocess
import edge_tts

VOICE, RATE, PITCH = "en-US-AndrewMultilingualNeural", "+8%", "-2Hz"
LINES = [
    # Scene 0 (0-22s): Nadia in a moment + the one change
    "It is Tuesday afternoon on BNB Chain and Nadia, a DeFi treasury lead, needs to sell fifty BNB for USDC. A public pool gets sandwiched by MEV bots, and an OTC chat leaks her floor price.",
    "With QuietDesk, Nadia and a buyer settle at their hidden midpoint in one BSC transaction, and a missed bid looks bit-for-bit identical to a filled trade on BscScan.",
    # Scene 1 (22-46s): Why Zama FHEVM, not ZK alone
    "This is QuietDesk, a constant-time blind OTC desk built on BNB Smart Chain Testnet with Zama FHE and ERC-7984 confidential tokens.",
    "Zero-knowledge proofs let one person prove a fact about their own secret. Zama FHE lets our contract compute a joint clearing price over two strangers' encrypted limits at once, with no matching server.",
    # Scene 2 (46-70s): Live Maker Quote on Chain 97
    "Here is the live flow on BSC Testnet. Nadia wraps test WBNB into confidential cWBNB and encrypts four bounds in one Zama WASM proof: fifty in escrow, size five to thirty, and a hidden six hundred dollar floor.",
    "QuietDesk pulls real ERC-7984 tokens into escrow and credits only the encrypted handle that actually moved, so an underfunded maker can never fake inventory.",
    # Scene 3 (70-94s): Blind Miss / Floor Fishing Blocked
    "Next, a taker wraps Zama's official cUSDC mock and tries to fish Nadia's floor with an encrypted five hundred eighty dollar bid.",
    "Instead of reverting, QuietDesk runs the full FHE circuit and executes two encrypted zero transfers. Zero tokens move, and Nadia's six hundred dollar floor never leaks.",
    # Scene 4 (94-122s): Crossing Hit & Anti-Grief Solvency Gate
    "Now the taker bids six hundred twenty dollars for twenty cWBNB. In one transaction, FHE checks bounds, computes the overflow-free midpoint of six hundred ten dollars with a one-bit shift, and pulls twelve thousand two hundred cUSDC directly to Nadia.",
    "Right after that transfer, QuietDesk checks whether the returned encrypted amount is greater than zero. If the taker was broke, ERC-7984 moves zero, the solvency gate catches it, and Nadia's escrow stays untouched.",
    # Scene 5 (122-154s): Live BscScan Proof + Zama KMS + Selective Audit
    "Look at the two real BscScan Testnet receipts side by side. Both the filled twelve thousand two hundred dollar trade and the missed five hundred eighty dollar bid used the exact same two million sixty-seven thousand two hundred ninety-five gas, seventy-eight logs, zero event bytes, and six point five four million HCU.",
    "Only Nadia and the taker can sign a scoped EIP-712 permit to decrypt their receipt through Zama KMS, which returned both receipts in twelve point eight seconds on live testnet. When Nadia needs compliance proof, grantAuditAccess opens one receipt to an auditor while keeping her floor locked.",
    # Scene 6 (154-174s): Tests, Honest Limits, Close
    "All nine Foundry tests and one hundred twenty-eight fuzz runs pass, with zero HCU variance across twenty mixed hits and misses. Wallet addresses and timestamps stay public on chain, and mock tokens run on testnet until Zama reaches BNB mainnet.",
    "QuietDesk. Trade OTC on BNB Chain without showing prices. Try it live at quietdesk-bnb.vercel.app.",
]


async def synth(sem, i, text):
    f = f"vo/L{i:02d}.mp3"
    cache = f"vo/L{i:02d}.json"
    if os.path.exists(cache):
        try:
            c = json.load(open(cache))
            if c.get("text") == text and c.get("rate") == RATE:
                return c
        except Exception:
            pass
    async with sem:
        for attempt in range(12):
            words, audio = [], bytearray()
            try:
                async for ch in edge_tts.Communicate(
                    text, VOICE, rate=RATE, pitch=PITCH, boundary="WordBoundary"
                ).stream():
                    if ch["type"] == "audio":
                        audio += ch["data"]
                    elif ch["type"] == "WordBoundary":
                        words.append([
                            ch["text"],
                            round(ch["offset"] / 1e7, 3),
                            round((ch["offset"] + ch["duration"]) / 1e7, 3),
                        ])
                break
            except Exception:
                await asyncio.sleep(2 + attempt)
        else:
            raise SystemExit(f"no audio for line {i}")
        open(f, "wb").write(audio)
        d = float(
            subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f],
                capture_output=True,
                text=True,
            ).stdout
        )
        rec = dict(id=i, file=f, text=text, rate=RATE, dur=round(d, 3), words=words)
        json.dump(rec, open(cache, "w"))
        print(f"L{i:02d} {d:5.2f}s  {text[:64]}", flush=True)
        return rec


async def main():
    os.makedirs("vo", exist_ok=True)
    sem = asyncio.Semaphore(4)
    out = await asyncio.gather(*(synth(sem, i, t) for i, t in enumerate(LINES, 1)))
    out.sort(key=lambda x: x["id"])
    json.dump(out, open("vo/vo.json", "w"), indent=1)
    open("vo/vo.js", "w").write("window.VO = " + json.dumps(out) + ";\n")
    print("total speech", round(sum(o["dur"] for o in out), 1), "s", flush=True)


asyncio.run(main())
