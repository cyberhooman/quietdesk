"""Narration for the QuietDesk 3-minute pitch video (BNB Privacy Hackathon, Zama Track).
Every number is measured from live BSC Testnet transactions (Chain ID 97) and Foundry FhevmHCUMeter."""
import asyncio, json, os, subprocess
import edge_tts

VOICE, RATE, PITCH = "en-US-AndrewMultilingualNeural", "+0%", "-2Hz"
LINES = [
    "It is Tuesday afternoon on BNB Chain, and Nadia, a treasury lead at a DeFi team, needs to sell fifty BNB for USDC.",
    "If she sends that trade to a public DEX, MEV bots sandwich the swap. If she quotes her floor in a Telegram OTC chat, the buyer fishes her price and walks away.",
    "With QuietDesk, Nadia and a buyer settle that block trade at their hidden midpoint in one transaction, and neither side nor BscScan ever sees a reserve price.",
    "Even better, a missed bid looks bit-for-bit identical to a filled trade on chain.",
    "This is QuietDesk, a constant-time blind OTC desk built on BNB Smart Chain Testnet with Zama FHE and ERC-7984 confidential tokens.",
    "Zero-knowledge proofs let one person prove a fact about their own secret. Zama FHE lets a smart contract compute a joint clearing price over two strangers' encrypted limits at the same time, with no matching server.",
    "Here is the live flow on BSC Testnet. Nadia mints test WBNB, wraps it into confidential cWBNB, and posts a blind quote.",
    "In one browser Zama WASM proof, she encrypts four numbers: fifty cWBNB in escrow, a minimum fill of five, a maximum of thirty, and a hidden floor price of six hundred dollars.",
    "QuietDesk pulls real ERC-7984 tokens into escrow and credits only the encrypted handle that actually moved, so an underfunded maker can never fake inventory.",
    "Next, a taker wraps Zama's official BSC Testnet cUSDC mock and submits a blind RFQ with two encrypted numbers: size and max bid.",
    "First, watch what happens when the taker tries to fish Nadia's floor with a five hundred eighty dollar bid. That is below six hundred, so the trade does not cross.",
    "Instead of reverting or skipping a branch, QuietDesk runs every FHE comparison and executes two encrypted zero transfers. Zero tokens move, and Nadia's floor never leaks.",
    "Now the taker bids six hundred twenty dollars for twenty cWBNB. Inside one BSC transaction, FHE checks bounds, computes the overflow-free midpoint of six hundred ten dollars using a single bit shift, and pulls twelve thousand two hundred cUSDC directly to Nadia.",
    "Right after that transfer, QuietDesk checks whether the returned encrypted amount is greater than zero. If the taker was broke, ERC-7984 moves zero, the solvency gate catches it, and Nadia's fifty cWBNB escrow stays untouched.",
    "Look at the two real BscScan Testnet receipts side by side. The filled twelve thousand two hundred dollar trade used two million sixty-seven thousand two hundred ninety-five gas and emitted seventy-eight logs.",
    "The missed five hundred eighty dollar bid used the exact same two million sixty-seven thousand two hundred ninety-five gas and seventy-eight logs. Zero gas difference, zero bytes of event data, and identical six point five four million HCU.",
    "Only Nadia and the taker can sign a scoped EIP-712 permit to decrypt their receipt through Zama's KMS relayer, which returned both receipts in twelve point eight seconds on live testnet.",
    "When Nadia needs proof for tax or compliance, she calls grantAuditAccess for one trade ID. The auditor can read the six hundred ten dollar fill, while Nadia's six hundred dollar floor stays locked.",
    "All nine Foundry tests and one hundred twenty-eight fuzz runs pass, with zero HCU variance across twenty mixed hits and misses. What stays public is honest and clear: wallet addresses and timestamps stay on chain, and mock tokens run on testnet until Zama mainnet reaches BNB Chain.",
    "QuietDesk. Trade OTC on BNB Chain without showing prices.",
]


async def main():
    os.makedirs("vo", exist_ok=True)
    out = []
    for i, text in enumerate(LINES, 1):
        f = f"vo/L{i:02d}.mp3"
        cache = f"vo/L{i:02d}.json"
        if os.path.exists(cache) and json.load(open(cache))["text"] == text:
            out.append(json.load(open(cache)))
            print(f"L{i:02d} cached")
            continue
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
            except edge_tts.exceptions.NoAudioReceived:
                await asyncio.sleep(3 + attempt * 2)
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
        out.append(dict(id=i, file=f, text=text, dur=round(d, 3), words=words))
        json.dump(out[-1], open(cache, "w"))
        print(f"L{i:02d} {d:5.2f}s  {text[:64]}")
    json.dump(out, open("vo/vo.json", "w"), indent=1)
    open("vo/vo.js", "w").write("window.VO = " + json.dumps(out) + ";\n")
    print("total speech", round(sum(o["dur"] for o in out), 1), "s")


asyncio.run(main())
