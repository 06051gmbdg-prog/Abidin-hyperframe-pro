#!/usr/bin/env python3
"""Ganti suara video: tiap kalimat naskah disintesis (Edge TTS) lalu dipasang ke slot waktunya.
Pakai: revoice.py <folder> (berisi in.mp4, naskah_narasi.txt 'nXX kalimat', slots.json [[start,end],...])"""
import asyncio, json, re, subprocess, sys, os
import edge_tts
d = sys.argv[1]
slots = json.load(open(f"{d}/slots.json"))
lines = [re.sub(r"^n\d+\s+", "", l).strip() for l in open(f"{d}/naskah_narasi.txt", encoding="utf8") if re.match(r"^n\d+\s", l)]
assert len(lines) == len(slots), (len(lines), len(slots))
dur = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"{d}/in.mp4"]))
async def tts(i, t):
    await edge_tts.Communicate(t, "id-ID-ArdiNeural", rate="+12%").save(f"{d}/s{i}.mp3")
async def main():
    for i, t in enumerate(lines): await tts(i, t)
asyncio.run(main())
# Tiap segmen video (dari awal slot ke awal slot berikut) diregangkan bila kalimat baru lebih panjang.
starts = [a for a, _ in slots] + [dur]
starts[0] = 0.0
inputs, vf, af, segs = [], [], [], []
total = 0.0
for i in range(len(slots)):
    f = f"{d}/s{i}.mp3"
    L = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
    orig = starts[i+1] - starts[i]
    new = max(orig, L + 0.3)
    factor = new / orig
    print(f"n{i+1:02d} tts={L:.2f}s segmen={orig:.2f}s -> {new:.2f}s (video x{factor:.2f})")
    inputs += ["-i", f]
    vf.append(f"[0:v]trim={starts[i]:.3f}:{starts[i+1]:.3f},setpts=(PTS-STARTPTS)*{factor:.4f}[v{i}]")
    af.append(f"[{i+1}:a]apad=whole_dur={new:.3f},atrim=0:{new:.3f}[a{i}]")
    segs.append(f"[v{i}][a{i}]")
    total += new
print(f"durasi baru {total:.1f}s (asli {dur:.1f}s)")
fc = ";".join(vf + af) + ";" + "".join(segs) + f"concat=n={len(slots)}:v=1:a=1[v][ao];[ao]loudnorm=I=-16:TP=-1.5[out]"
subprocess.check_call(["ffmpeg","-y","-v","error","-i",f"{d}/in.mp4",*inputs,"-filter_complex",fc,"-map","[v]","-map","[out]","-c:v","libx264","-crf","20","-preset","veryfast","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k",f"{d}/out.mp4"])
for i in range(len(slots)): os.remove(f"{d}/s{i}.mp3")
