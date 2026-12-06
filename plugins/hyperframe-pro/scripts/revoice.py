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
    await edge_tts.Communicate(t, "id-ID-ArdiNeural", rate="+5%").save(f"{d}/s{i}.mp3")
async def main():
    for i, t in enumerate(lines): await tts(i, t)
asyncio.run(main())
inputs, filt, mix = [], [], []
for i, (a, b) in enumerate(slots):
    f = f"{d}/s{i}.mp3"
    L = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
    slot = b - a
    tempo = min(1.3, max(1.0, L / slot)) if L > slot else 1.0
    print(f"n{i+1:02d} tts={L:.2f}s slot={slot:.2f}s tempo={tempo:.2f}")
    inputs += ["-i", f]
    filt.append(f"[{i+1}:a]atempo={tempo:.3f},adelay={int(a*1000)}|{int(a*1000)}[a{i}]")
    mix.append(f"[a{i}]")
fc = ";".join(filt) + ";" + "".join(mix) + f"amix=inputs={len(slots)}:normalize=0,apad,atrim=0:{dur:.2f},loudnorm=I=-16:TP=-1.5[out]"
subprocess.check_call(["ffmpeg","-y","-v","error","-i",f"{d}/in.mp4",*inputs,"-filter_complex",fc,"-map","0:v","-map","[out]","-c:v","copy","-c:a","aac","-b:a","160k",f"{d}/out.mp4"])
for i in range(len(slots)): os.remove(f"{d}/s{i}.mp3")
