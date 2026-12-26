#!/usr/bin/env python3
"""Render two original DIAMOND seasonal pieces in the existing procedural
music workflow. All note events are authored here; no samples, fetched music,
referenced compositions, or other recordings. Mono 24kHz PCM, gentle dynamics.
"""
import math
import argparse
import subprocess
import tempfile
import random
import struct
import wave
from pathlib import Path

RATE = 24000
# Each entry: bass, warm chord, handcrafted phrase (beat, MIDI, beats).
TRACKS = [
    ("diamond-candlelight-on-the-fir.wav", 88, 4, 1226251, [
        (48,(55,60,64,69),[(.32,76,.63),(1.15,72,.92),(2.58,79,.55)]),
        (45,(57,60,65,67),[(0,77,1.30),(1.75,70,.43),(2.62,72,.9)]),
        (50,(57,60,65,69),[(.13,74,.78),(1.3,81,.60),(2.25,76,1.08)]),
        (43,(55,59,62,64),[(.44,71,1.02),(2.03,74,.72),(3.12,76,.55)]),
        (52,(55,60,64,67),[(.2,79,.61),(1.08,76,1.23),(2.7,72,.8)]),
        (47,(55,59,62,67),[(.12,74,1.3),(1.8,71,.66),(2.91,67,.56)]),
        (45,(57,60,64,69),[(.21,76,.80),(1.44,81,.56),(2.31,77,1.05)]),
        (41,(53,57,60,67),[(.32,72,1.5),(2.1,69,.62),(3.02,67,.49)]),
        (48,(55,60,64,69),[(.11,76,.75),(1.12,84,.48),(1.92,79,1.24)]),
        (50,(57,60,65,69),[(.3,81,.8),(1.52,77,1.11),(2.93,74,.65)]),
        (52,(55,59,64,67),[(.08,71,.58),(1.01,76,.95),(2.54,79,.75)]),
        (45,(57,60,64,67),[(.38,72,1.20),(1.96,76,.69),(3.08,81,.52)]),
        (41,(53,57,60,69),[(0,77,.88),(1.2,81,.48),(2.01,72,1.42)]),
        (43,(55,59,62,67),[(.36,74,.56),(1.12,71,1.02),(2.85,79,.65)]),
        (48,(55,60,64,69),[(.23,76,1.24),(2.03,72,.53),(3.14,67,.57)]),
        (43,(55,59,62,64),[(.14,74,1.35),(1.92,71,.6),(2.89,76,.86)]),
    ]),
    ("diamond-snowglass-reverie.wav", 99, 3, 1226252, [
        (44,(55,56,60,63),[(.16,75,.57),(1.03,72,1.02),(2.41,80,.42)]),
        (47,(54,59,63,66),[(.08,78,.88),(1.43,75,.40),(2.11,71,.66)]),
        (49,(56,61,65,68),[(.2,77,.69),(1.18,80,1.1)]),
        (46,(53,56,61,65),[(.32,73,.64),(1.2,70,1.26)]),
        (44,(55,56,60,63),[(.12,79,.53),(1.06,75,.85),(2.33,72,.42)]),
        (51,(55,58,63,67),[(.31,82,.51),(1.12,75,1.08),(2.44,67,.35)]),
        (49,(56,60,65,68),[(0,72,.62),(1.03,77,.62),(1.94,84,.90)]),
        (46,(53,58,61,65),[(.21,77,1.15),(1.92,73,.66)]),
        (44,(55,56,60,63),[(.17,80,.47),(.98,75,.68),(2.01,79,.76)]),
        (47,(54,59,63,66),[(.21,78,1.31),(1.93,71,.63)]),
        (42,(54,58,61,65),[(.1,73,.78),(1.33,77,1.00)]),
        (49,(56,61,65,68),[(.35,80,.48),(1.1,77,.61),(2.15,73,.62)]),
        (44,(55,60,63,68),[(.12,75,.85),(1.36,80,.7),(2.43,79,.35)]),
        (51,(55,58,63,67),[(.12,82,.58),(1.03,79,.65),(1.9,75,.90)]),
        (47,(54,59,63,66),[(.11,71,.67),(1.21,75,.76),(2.25,78,.51)]),
        (46,(53,58,61,65),[(.16,77,.78),(1.35,73,1.0)]),
        (44,(55,56,60,63),[(.22,68,.62),(1.15,75,.81),(2.36,72,.40)]),
        (49,(56,61,65,68),[(.22,77,.69),(1.11,80,.93),(2.42,77,.36)]),
        (51,(55,58,63,67),[(0,79,1.12),(1.73,75,.63),(2.5,70,.33)]),
        (46,(53,56,61,65),[(.12,73,1.22),(1.94,77,.62)]),
    ]),
]

def render(name, tempo, beats, seed, bars, encoder):
    beat = 60.0 / tempo
    length = round(len(bars)*beats*beat*RATE)
    mix = [0.0] * length
    rng = random.Random(seed)
    def add(start,midi,span,amp,kind):
        f=440.0*2**((midi-69)/12); w=math.tau*f
        duration=span+(.50 if kind=="pad" else .55 if kind=="chime" else .25)
        offset=round(start*RATE)
        for i in range(round(duration*RATE)):
            t=i/RATE
            if kind=="pad":
                env=min(1.,t/.36)*max(0.,min(1.,(duration-t)/.55))
                value=.78*math.sin(w*t+.10*math.sin(math.tau*.65*t))+.17*math.sin(w*2*t)+.05*math.sin(w*3*t)
            elif kind=="chime":
                env=min(1.,t/.018)*math.exp(-t*2.6)*max(0.,min(1.,(duration-t)/.21))
                value=.73*math.sin(w*t)+.17*math.exp(-t*2.6)*math.sin(w*2.04*t)+.08*math.exp(-t*4.9)*math.sin(w*3.96*t)+.02*math.exp(-t*6)*math.sin(w*5.14*t)
            else:
                env=min(1.,t/.013)*math.exp(-t*2.7)*max(0.,min(1.,(duration-t)/.15))
                value=.74*math.sin(w*t)+.19*math.exp(-t*2.6)*math.sin(w*2*t)+.07*math.exp(-t*3.7)*math.sin(w*3*t)
            mix[(offset+i)%length]+=value*env*amp
    for i,(bass,tones,phrase) in enumerate(bars):
        start=i*beats*beat
        add(start,bass,1.6*beat,.135,"keys")
        add(start+(beats-1.1)*beat,bass+12,.72*beat,.056,"keys")
        for tone in tones: add(start,tone,(beats-.19)*beat,.025,"pad")
        for step,tone in enumerate((tones[1]+12,tones[2],tones[0]+12,tones[3])):
            when=(.47+step*(beats-.74)/4)*beat
            add(start+when,tone,.55*beat,.031,"keys")
        for when,midi,span in phrase:
            add(start+when*beat,midi,span*beat,.15,"chime")
            add(start+when*beat+.18,midi,span*beat,.022,"chime")
        # Quiet, synthesized winter shimmer, not a percussive melody.
        for n in range(beats):
            offset=round((start+(n+.32)*beat)*RATE)
            phase=rng.uniform(0,math.tau)
            for j in range(round(.09*RATE)):
                t=j/RATE; env=min(1,t/.008)*math.exp(-t*43)
                value=.27*math.sin(math.tau*2123*t+phase)+.13*math.sin(math.tau*2969*t)+(rng.random()-.5)*.12
                mix[(offset+j)%length]+=env*value*.018
    # All source decays wrap smoothly. At track transitions, an 80ms
    # endpoint fade prevents abrupt playback discontinuities.
    peak=max(abs(x) for x in mix); factor=.70/max(peak,.001)
    fade=round(.08*RATE); pcm=[]
    for i,x in enumerate(mix):
        a=min(1.,i/max(1,fade),(length-1-i)/max(1,fade))
        a=.5-.5*math.cos(math.pi*a)
        pcm.append(round(x*factor*a*32767))
    out=(Path(__file__).resolve().parents[1]/"assets"/name).with_suffix(".mp3")
    with tempfile.TemporaryDirectory(prefix="diamond-seasonal-original-") as private:
        wav=Path(private)/name
        with wave.open(str(wav),"wb") as f:
            f.setparams((1,2,RATE,length,"NONE","not compressed"))
            f.writeframes(struct.pack("<%dh"%length,*pcm))
        # Standard MP3 for broad browser/mobile compatibility. The original
        # PCM is generated privately and never included in the site artifact.
        subprocess.run([encoder,"--silent","-q","2","-m","m","-b","96","--cbr",str(wav),str(out)],check=True)
    rms=math.sqrt(sum((v/32767)**2 for v in pcm)/length)
    print(out.name,f"{length/RATE:.2f}s",f"peak {max(abs(v) for v in pcm)/32767:.3f}",f"RMS {rms:.3f}",out.stat().st_size,"bytes")
if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lame",default="lame",help="Path to installed LAME 3.100 encoder")
    args=parser.parse_args()
    for track in TRACKS: render(*track,args.lame)
