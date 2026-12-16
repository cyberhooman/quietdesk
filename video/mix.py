"""Score the QuietDesk studio pitch film: millisecond-exact narration + looped ambient bed sidechain-ducked
under voice + rich word-synced SFX palette, normalized to -14 LUFS / -1.5 dBTP, muxed into out/quietdesk-demo.mp4."""
import json, subprocess, sys

PAGE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "index"
SND = "D:/code/alphalabs terminal vps/alphalabs-demo-blender/assets/sound"
MUSIC = f"{SND}/music_1_inspiring-corporate-tech-ambient.mp3"
SFX = {
    "typing": "sfx_typing.mp3",
    "pop2": "sfx_pop.mp3",
    "impact": "pro/impact_soft.mp3",
    "swipe": "pro/swipe_a.mp3",
    "text": "pro/text_appear.mp3",
    "type": "sfx_typing.mp3",
    "click": "sfx_click.mp3",
    "blip": "pro/blip_a.mp3",
    "blip2": "pro/blip_b.mp3",
    "process": "pro/data_process.mp3",
    "confirm": "pro/confirm.mp3",
    "shimmer": "pro/shimmer.mp3",
    "whoosh": "pro/whoosh_short_a.mp3",
    "pop": "pro/message_pop.mp3",
    "swell": "pro/swell_reverse.mp3",
    "sting": "pro/logo_sting.mp3",
}
TRIM = {
    "type": 2.6,
    "process": 1.0,
    "typing": 0.9,
    "impact": 1.4,
    "swipe": 0.6,
    "pop": 0.55,
    "blip": 0.45,
    "blip2": 0.45,
    "sting": 1.6,
    "shimmer": 1.2,
}

def arg(k, d=None):
    return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d

MUSIC = arg("--music", MUSIC)
MGAIN = float(arg("--gain", "0.17"))
SUFFIX = arg("--suffix", "")
OUTF = f"out/quietdesk-demo{SUFFIX}.mp4"
cues = json.load(open(f"out/{PAGE}_cues.json"))
dur = cues["duration"]

inputs = ["-stream_loop", "-1", "-i", MUSIC]
for v in cues["vo"]:
    inputs += ["-i", v["file"]]
for c in cues["sfx"]:
    inputs += ["-i", f"{SND}/{SFX[c['kind']]}"]

f, n_vo = [], len(cues["vo"])
for i, v in enumerate(cues["vo"]):
    ms = int(v["at"] * 1000)
    f.append(f"[{i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]")
f.append("".join(f"[v{i}]" for i in range(n_vo)) + f"amix=inputs={n_vo}:normalize=0,volume=1.0[vo]")

for j, c in enumerate(cues["sfx"]):
    k = 1 + n_vo + j
    ms = int(c["at"] * 1000)
    tr = TRIM.get(c["kind"])
    trim = f",atrim=0:{tr},afade=t=out:st={max(0.05, tr - 0.35):.2f}:d=0.35" if tr else ""
    f.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo{trim},volume={0.30 * c['gain']:.3f},adelay={ms}|{ms}[s{j}]")

ns = len(cues["sfx"])
if ns:
    f.append("".join(f"[s{j}]" for j in range(ns)) + f"amix=inputs={ns}:normalize=0[sfx]")
else:
    f.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{dur:.2f}[sfx]")

f.append(f"[vo]apad=whole_dur={dur:.2f},asplit=2[vo1][vokey]")
f.append(
    f"[0:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{dur:.2f},volume={MGAIN},"
    f"afade=t=in:st=0:d=1.8,afade=t=out:st={dur - 3.2:.2f}:d=3.2[mus]"
)
f.append("[mus][vokey]sidechaincompress=threshold=0.02:ratio=8:attack=25:release=650:makeup=1[duck]")
f.append(f"[duck][vo1][sfx]amix=inputs=3:normalize=0,atrim=0:{dur:.2f},loudnorm=I=-14:TP=-1.5:LRA=9[out]")

subprocess.run(["ffmpeg", "-y", "-v", "error"] + inputs + ["-filter_complex", ";".join(f), "-map", "[out]", "-c:a", "pcm_s16le", f"out/{PAGE}{SUFFIX}_mix.wav"], check=True)
subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error", "-i", f"out/{PAGE}_silent.mp4", "-i", f"out/{PAGE}{SUFFIX}_mix.wav",
        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
        "-shortest", "-map_metadata", "-1", "-fflags", "+bitexact",
        "-metadata", "title=QuietDesk", "-movflags", "+faststart", OUTF,
    ],
    check=True,
)
print("->", OUTF)
