"""Render original Forest Postcard loops. Run from project root with numpy and ffmpeg."""
from pathlib import Path
import subprocess, tempfile, wave
import numpy as np

# Chords and syncopated marimba phrases in MIDI pitch numbers.
A = [
    (48,[64,67,69,72],[76,81,79,74]), (43,[62,65,69,71],[0,71,74,79]),
    (45,[60,64,67,72],[76,0,72,69]), (41,[60,64,69,72],[72,74,0,76]),
    (50,[62,65,69,72],[81,84,79,76]), (43,[62,65,69,71],[74,0,71,67]),
    (41,[60,64,67,69],[69,72,74,0]), (48,[60,64,67,72],[72,0,67,74]),
]
B = [
    (45,[60,64,67,71],[76,81,79,74]), (40,[59,62,67,71],[71,0,67,71]),
    (41,[60,64,67,69],[72,76,0,79]), (48,[60,64,67,72],[74,72,0,0]),
    (50,[60,65,69,74],[69,74,76,81]), (43,[59,62,65,69],[79,0,74,71]),
    (41,[60,64,67,69],[72,69,67,64]), (48,[60,64,67,72],[67,72,0,0]),
]
SR = 48000

def render(scene, bpm):
    soft, busy = scene == 'cottage', scene == 'play'
    beat = 60 / bpm
    audio = np.zeros(round(SR * beat * 64))
    rng = np.random.default_rng(71)

    def note(at, midi, level, duration, kind='pluck'):
        t = np.arange(int(SR*duration))/SR
        phase = t*440*2**((midi-69)/12)*np.pi*2
        if kind == 'brush':
            y = np.diff(rng.normal(size=len(t)+1))
        else:
            partial = 4.01 if kind == 'wood' else 2.001
            y = np.sin(phase) + .31*np.sin(phase*partial)*np.exp(-13*t) + .16*np.sin(phase*3)*np.exp(-9*t)
            if kind == 'pluck':
                y += .09*rng.normal(size=len(t))*np.exp(-95*t)
        y *= level*(1-np.exp(-600*t))*np.exp(-6*t/duration)*np.minimum(1,(duration-t)*90)
        # Wrap tails into the start of the same bar cycle, without a master fade.
        audio[(round(SR*beat*at)+np.arange(len(t))) % len(audio)] += y

    for j,(bass,chord,melody) in enumerate(A+B):
        bar = j*4
        for off in (0,2.53):
            note(bar+off,bass if not off else bass+7,.15,1.2 if soft else .85)
        for off in ((0,2.5) if soft else (.53,1.5,2.04,3.52)):
            for k,m in enumerate(chord):
                note(bar+off+(.18 if soft else .016)*k,m,.044 if off!=2.04 else .024,
                     1.8 if soft else .46,'felt' if soft else 'pluck')
        for off,m in zip([0,.72,1.5,2.54],melody):
            if m:
                note(bar+off,m,.12 if busy else .15,1.3 if soft else .85,'wood')
        if not soft:
            for off in (1,3):
                note(bar+off,60,.014,.22,'brush')
        if busy:
            for off in (.5,2,3.5):
                note(bar+off,chord[0]-12,.068,.28,'wood')
        if j in (3,11,15):
            note(bar+3,chord[0]+12,.032,1.4,'wood')
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder)/'source.wav'
        with wave.open(str(wav),'wb') as w:
            w.setparams((1,2,SR,0,'NONE',''))
            w.writeframes((np.tanh(audio*2.0/np.max(abs(audio)))*28200).astype('<i2').tobytes())
        for ext,codec in [('ogg','libvorbis'),('mp3','libmp3lame')]:
            subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-af',('volume=-1dB' if scene == 'menu' else 'volume=-1.7dB'),
                            '-c:a',codec,'-b:a','96k',f'public/audio/{scene}.{ext}'],check=True)

for name,tempo in [('menu',96),('cottage',80),('play',108)]:
    render(name,tempo)
