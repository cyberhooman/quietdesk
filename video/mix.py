"""Mix QuietDesk 3-minute pitch video: narration + sidechain-ducked ambient music + subtle UI SFX,
normalized to -14 LUFS for YouTube, muxed into out/quietdesk-demo.mp4."""
import json, subprocess

SND = "D:/code/alphalabs terminal vps/alphalabs-demo-blender/assets/sound"
MUSIC = f"{SND}/music_1_inspiring-corporate-tech-ambient.mp3"
SFX = {
    "swipe": "pro/swipe_a.mp3",
    "confirm": "pro/confirm.mp3",
    "sting": "pro/logo_sting.mp3",
}
TRIM = {"swipe": 0.6, "sting": 1.6}

cues = json.load(open("out/index_cues.json"))
dur = cues["duration"]

inputs = ["-i", MUSIC]
for v in cues["vo"]:
    inputs += ["-i", v["file"]]
for c in cues["sfx"]:
    inputs += ["-i", f"{SND}/{SFX[c['kind']]}"]

f = []
n_vo = len(cues["vo"])
for i, v in enumerate(cues["vo"]):
    ms = int(v["at"] * 1000)
    f.append(f"[{i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]")
f.append("".join(f"[v{i}]" for i in range(n_vo)) + f"amix=inputs={n_vo}:normalize=0,volume=1.0[vo]")

for j, c in enumerate(cues["sfx"]):
    k = 1 + n_vo + j
    ms = int(c["at"] * 1000)
    tr = TRIM.get(c["kind"])
    trim = f",atrim=0:{tr},afade=t=out:st={tr - 0.35}:d=0.35" if tr else ""
    f.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo{trim},volume={0.28 * c['gain']:.3f},adelay={ms}|{ms}[s{j}]")
ns = len(cues["sfx"])
f.append("".join(f"[s{j}]" for j in range(ns)) + f"amix=inputs={ns}:normalize=0[sfx]")
f.append(f"[vo]apad=whole_dur={dur:.2f},asplit=2[vo1][vokey]")

mdur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", MUSIC], capture_output=True, text=True).stdout)
stretch = f"atempo={mdur / (dur + 0.3):.4f}," if 0.85 < mdur / dur < 1.0 else ""
f.append(f"[0:a]{stretch}aresample=48000,aformat=channel_layouts=stereo,atrim=0:{dur:.2f},volume=0.16,afade=t=in:st=0:d=2.0,afade=t=out:st={dur - 3.0:.2f}:d=3.0[mus]")
f.append("[mus][vokey]sidechaincompress=threshold=0.02:ratio=8:attack=25:release=700:makeup=1[duck]")
f.append(f"[duck][vo1][sfx]amix=inputs=3:normalize=0,atrim=0:{dur:.2f},loudnorm=I=-14:TP=-1.5:LRA=9[out]")

subprocess.run(["ffmpeg", "-y", "-v", "error"] + inputs + ["-filter_complex", ";".join(f), "-map", "[out]", "-c:a", "pcm_s16le", "out/mix.wav"], check=True)
subprocess.run([
    "ffmpeg", "-y", "-v", "error", "-i", "out/index_silent.mp4", "-i", "out/mix.wav",
    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
    "-shortest", "-map_metadata", "-1", "-fflags", "+bitexact", "-metadata", "title=QuietDesk",
    "-movflags", "+faststart", "out/quietdesk-demo.mp4"
], check=True)
print("-> out/quietdesk-demo.mp4")
