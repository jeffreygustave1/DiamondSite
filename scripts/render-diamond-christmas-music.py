#!/usr/bin/env python3
"""Render a wholly original DiamondSite seasonal instrumental, 'Winter Lanterns'.
No samples, recordings, external melodies, or data: only hand-composed notes and
synthesized felt piano, celeste, string-like harmonics, and sleigh-like chimes.
Reproducible mono WAV, wrapped decays provide a seamless repeating arrangement.
"""
import math
import random
import struct
import wave
from pathlib import Path

RATE = 24000
BEAT = 60 / 91
BARS = [
    # Bass, four chord tones, original celeste phrase (beat, MIDI, beats)
    (39,(55,58,63,65),[(.25,75,.65),(1.2,79,.55),(2.05,77,.7)]),
    (43,(55,58,62,65),[(0,74,1.2),(1.65,70,.55),(2.28,77,.5)]),
    (44,(56,60,63,67),[(0,72,.65),(.83,75,.55),(1.7,80,1.05)]),
    (48,(55,58,63,67),[(.15,79,.85),(1.25,72,.55),(2.0,74,.6)]),
    (41,(56,60,63,67),[(0,77,.72),(.85,75,.6),(1.75,68,.9)]),
    (46,(53,56,62,67),[(.3,70,.65),(1.35,74,.72),(2.3,72,.48)]),
    (43,(55,58,63,65),[(0,67,.62),(.8,75,1.05),(2.15,77,.56)]),
    (44,(56,60,63,67),[(.12,80,1.25),(1.6,79,.55),(2.32,75,.48)]),
    (48,(55,58,62,63),[(0,74,.85),(1.22,79,.75),(2.12,82,.52)]),
    (43,(55,58,62,65),[(0,77,1.3),(1.65,74,.74)]),
    (41,(56,60,63,67),[(0,72,.58),(.7,68,.65),(1.55,75,1.05)]),
    (46,(53,58,62,63),[(.15,77,.7),(1.2,74,.5),(1.9,70,1)]),
    (39,(55,58,63,67),[(0,75,1.4),(1.8,79,.85)]),
    (36,(55,58,63,65),[(.1,77,.67),(.95,72,.72),(1.95,67,.9)]),
    (44,(56,60,63,67),[(0,68,.7),(.8,72,.5),(1.55,80,1.2)]),
    (46,(53,58,62,65),[(0,77,.65),(.8,74,.7),(1.78,70,.82)]),
    (39,(55,58,63,65),[(0,79,.68),(.86,75,.58),(1.67,70,1)]),
    (43,(55,58,62,65),[(0,72,1.15),(1.4,74,.6),(2.2,77,.6)]),
    (44,(56,60,63,67),[(0,80,.74),(1,75,.52),(1.78,72,.88)]),
    (48,(55,58,63,67),[(.12,79,1.4),(1.9,75,.8)]),
    (41,(56,60,63,67),[(0,68,.55),(.65,72,.64),(1.5,77,1.14)]),
    (46,(53,58,62,67),[(.07,74,.74),(1.1,70,.56),(1.85,72,.85)]),
    (44,(56,60,63,67),[(0,75,.64),(.78,80,.78),(1.7,79,.97)]),
    (46,(53,58,62,65),[(0,77,1.4),(1.7,74,.6),(2.55,70,.2)]),
]
DURATION = len(BARS) * 3 * BEAT
LENGTH = round(DURATION * RATE)
track = [0.] * LENGTH
rng = random.Random(20261225)

def freq(midi): return 440 * 2**((midi-69)/12)

def add(start,midi,length,amp,kind):
    offset = round(start*RATE)
    f=freq(midi); w=2*math.pi*f
    duration=length + (0.32 if kind=="pad" else 0.6 if kind=="bell" else 0.28)
    n=round(duration*RATE)
    for i in range(n):
        t=i/RATE
        if kind=="pad":
            env=min(1,t/.28)*max(0,min(1,(duration-t)/.48))
            value=(math.sin(w*t+.22*math.sin(2*math.pi*.8*t))+.23*math.sin(w*2*t)+.11*math.sin(w*3*t))*.62
        elif kind=="bell":
            env=min(1,t/.012)*math.exp(-t*2.8)*max(0,min(1,(duration-t)/.18))
            value=.64*math.sin(w*t)+.21*math.exp(-t*2)*math.sin(w*2.01*t)+.12*math.exp(-t*4)*math.sin(w*3.97*t)+.05*math.exp(-t*6)*math.sin(w*6.1*t)
        else:
            env=min(1,t/.009)*math.exp(-t*2.9)*max(0,min(1,(duration-t)/.12))
            value=.7*math.sin(w*t)+.2*math.exp(-t*3)*math.sin(w*2*t)+.1*math.exp(-t*4)*math.sin(w*3*t)
        track[(offset+i)%LENGTH]+=value*env*amp

for idx,(bass,tones,melody) in enumerate(BARS):
    start=idx*3*BEAT
    add(start,bass,1.5*BEAT,.14,"piano")
    add(start+1.8*BEAT,bass+12,.72*BEAT,.065,"piano")
    for tone in tones:
        add(start,tone,2.8*BEAT,.028,"pad")
    for beat,tone in zip((.32,.91,1.53,2.12,2.56),(tones[0]+12,tones[2],tones[1]+12,tones[3],tones[2]+12)):
        add(start+beat*BEAT,tone,.55*BEAT,.033,"piano")
    for beat,midi,length in melody:
        add(start+beat*BEAT,midi,length*BEAT,.19,"bell")
        add(start+beat*BEAT+.155,midi,length*BEAT,.024,"bell")
    # Very gentle synthesized sleigh shimmer, with different seed phases.
    for beat in (.08,1.08,2.08):
        o=round((start+beat*BEAT)*RATE)
        phase=rng.random()*2*math.pi
        for j in range(round(.115*RATE)):
            t=j/RATE; env=min(1,t/.006)*math.exp(-t*34)
            v=math.sin(2*math.pi*1922*t+phase)*.3+math.sin(2*math.pi*3061*t)*.16+(rng.random()-.5)*.2
            track[(o+j)%LENGTH]+=env*v*.023
# Normalize moderate peak, leaving generous headroom for user volume and audio.
peak=max(abs(x) for x in track)
factor=.72/max(peak,.01)
out=Path(__file__).resolve().parents[1]/"assets"/"diamond-winter-lanterns.wav"
with wave.open(str(out),"wb") as audio:
    audio.setparams((1,2,RATE,LENGTH,"NONE","not compressed"))
    audio.writeframes(struct.pack("<%dh"%LENGTH,*(round(x*factor*32767) for x in track)))
print(f"Original instrumental: {out.name}, {DURATION:.2f}s, peak {max(abs(x*factor) for x in track):.3f}, {out.stat().st_size} bytes")
