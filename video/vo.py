"""Narration for QuietDesk studio pitch film (BNB Privacy Hackathon, Zama Track).
17 punchy natural-paced lines (~158s speech + scene pauses = ~174s total, <= 180s limit, >= 162s subcheck floor).
Zero atempo stretching: every WordBoundary timestamp in vo.json is millisecond-exact."""
import asyncio, json, os, subprocess
import edge_tts

VOICE, RATE, PITCH = "en-US-AndrewMultilingualNeural", "+6%", "-2Hz"
LINES = [
    # S1 (Paper, 0-21s): Nadia in a moment + BEFORE -> AFTER in the first 20 seconds
    "It is Tuesday afternoon on BNB Chain. Nadia needs to sell fifty BNB for USDC. A public pool gets sandwiched by MEV bots, and an OTC chat leaks her floor.",
    "With QuietDesk, Nadia and a buyer settle at their hidden midpoint in one BSC transaction, and a missed bid looks identical to a filled trade on BscScan.",
    # S2 (Dark, WIPE 1): Title Card
    "This is QuietDesk, a blind OTC desk on BSC Testnet built with Zama FHE and ERC-7984.",
    # S3 (Paper): Why Zama FHEVM, not ZK alone
    "Zero-knowledge proofs let one person prove a fact about their own secret.",
    "Matching two strangers' private limits requires Zama FHE, computing the clearing midpoint over both ciphertexts on chain with zero matching server.",
    # S4 (Dark, WIPE 2): Step 1 - Live Maker Blind Quote on BSC Testnet
    "Here is the live flow. Nadia wraps WBNB into cWBNB and encrypts four bounds in one Zama proof.",
    "Fifty in escrow, size five to thirty, six hundred dollar floor. QuietDesk credits only the handle that actually moved.",
    # S5 (Paper): Step 2 - Blind Miss / Floor Fishing Blocked
    "Next, a taker wraps Zama's official cUSDC mock and tries to fish Nadia's floor with an encrypted five hundred eighty dollar bid.",
    "Instead of reverting, QuietDesk runs the full circuit with two encrypted zero transfers. Zero tokens move, and Nadia's floor never leaks.",
    # S6 (Dark, WIPE 3): Step 3 - Crossing Hit & Anti-Grief Solvency Guard
    "Now the taker bids six hundred twenty for twenty cWBNB. FHE computes the six hundred ten midpoint with a bit shift and pulls twelve thousand two hundred cUSDC.",
    "Next, QuietDesk checks if the paid handle is above zero. A broke taker transfers zero, the solvency gate catches it, and Nadia keeps her escrow.",
    # S7 (Paper): Live BscScan Gas & Log Parity Proof
    "Look at both live BSC Testnet receipts. The filled twelve thousand two hundred dollar trade and the missed five hundred eighty dollar bid used the exact same two million sixty-seven thousand two hundred ninety-five gas.",
    "Seventy-eight logs each. Zero event data bytes. Six point five four million HCU. Zero difference on BscScan.",
    # S8 (Dark): Zama KMS EIP-712 Decryption + Selective Audit
    "Only Nadia and the taker sign a scoped EIP-712 permit to decrypt via Zama KMS, returning both receipts in twelve point eight seconds.",
    "For tax or compliance proof, grantAuditAccess opens one single receipt to an auditor while keeping Nadia's six hundred dollar floor locked.",
    # S9 (Paper -> Dark End Card, WIPE 4): Foundry Proof, Honest Limits, Close
    "All nine Foundry tests and one hundred twenty-eight fuzz runs pass with zero HCU variance across twenty mixed RFQs. Addresses stay public, and mocks run on testnet until Zama mainnet.",
    "QuietDesk. Trade OTC on BNB Chain without showing prices. Try it live at quietdesk-bnb.vercel.app.",
]


async def synth(sem, i, text):
    f = f"vo/L{i:02d}.mp3"
    cache = f"vo/L{i:02d}.json"
    if os.path.exists(cache) and os.path.exists(f):
        try:
            c = json.load(open(cache))
            if c.get("text") == text and c.get("rate") == RATE and c.get("voice") == VOICE:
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
        rec = dict(id=i, voice=VOICE, file=f, text=text, rate=RATE, dur=round(d, 3), words=words)
        json.dump(rec, open(cache, "w"))
        print(f"L{i:02d} {d:5.2f}s  {text[:66]}", flush=True)
        return rec


async def main():
    os.makedirs("vo", exist_ok=True)
    sem = asyncio.Semaphore(4)
    out = await asyncio.gather(*(synth(sem, i, t) for i, t in enumerate(LINES, 1)))
    out.sort(key=lambda x: x["id"])
    json.dump(out, open("vo/vo.json", "w"), indent=1)
    open("vo/vo.js", "w").write("window.VO = " + json.dumps(out) + ";\n")
    tot = sum(o["dur"] for o in out)
    print(f"total speech {tot:.2f}s across {len(out)} lines", flush=True)


asyncio.run(main())
