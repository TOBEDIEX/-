"""Mix the supplied narration with quiet local ambience and story foley."""
import json
from pathlib import Path
import subprocess
import wave

import numpy as np

HERE=Path(__file__).resolve().parent
LIB=HERE.parent/'pump-toilet-hybrid-revision'/'audio'/'sfx'
RATE=48000
SAMPLES=2463*RATE//12


def decode(path):
    raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-f','f32le','-ar',str(RATE),'-ac','2','-'])
    return np.frombuffer(raw,dtype='<f4').reshape((-1,2)).copy()


def envelope(sample,fade_in,fade_out):
    sample=sample.copy()
    a=min(len(sample),int(fade_in*RATE))
    b=min(len(sample),int(fade_out*RATE))
    if a:
        sample[:a]*=np.linspace(0,1,a)[:,None]
    if b:
        sample[-b:]*=np.linspace(1,0,b)[:,None]
    return sample


def repeat(source):
    result=np.zeros((SAMPLES,2),dtype=np.float32)
    step=len(source)-int(.85*RATE)
    source=envelope(source,.85,.85)
    for start in range(0,SAMPLES,step):
        n=min(len(source),SAMPLES-start)
        result[start:start+n]+=source[:n]
    return result


timeline=json.loads((HERE/'timeline.json').read_text(encoding='utf8'))
voice=decode(HERE/'voice.wav')
mix=np.zeros((SAMPLES,2),dtype=np.float32)
mix[:len(voice)]=voice*.95
amb=repeat(decode(LIB/'outside-air.wav'))
seconds=np.arange(SAMPLES)/RATE
outside={'tower','trail','lost','arrival','stairs_first','group','solo','two','return_wait','free_step','breath','shout_back','plea','walk_away','old_departure','last_look','end'}
duck=np.full(SAMPLES,.075,dtype=np.float32)
for shot in timeline['shots']:
    a,b=shot['start_frame']/12,shot['end_frame']/12
    if shot['name'] in outside:
        duck+=.085*np.minimum(np.clip((seconds-a)/.38,0,1),np.clip((b-seconds)/.38,0,1))
mix+=amb*duck[:,None]
del seconds,amb,duck


cache={}


def cue(name,time,gain,pan=0,length=None):
    if name not in cache:
        cache[name]=decode(LIB/f'{name}.wav')
    clip=cache[name]
    if length:
        clip=clip[:int(length*RATE)]
    clip=envelope(clip,.012,.083)
    offset=max(0,int(time*RATE))
    n=min(len(clip),SAMPLES-offset)
    if n>0:
        mix[offset:offset+n]+=clip[:n]*gain*np.array([1-max(0,pan),1+min(0,pan)])


for shot in timeline['shots']:
    t=shot['start_frame']/12
    length=shot['end_frame']/12-t
    name=shot['name']
    if name=='door': cue('chair-creak',t+length*.31,.14,-.12)
    if name in {'serve_old','serve_new'}: cue('dish',t+length*.72,.17,.16)
    if name in {'reach','note'}: cue('paper-turn',t+length*.24,.20,-.15)
    if name in {'rule_three','ledger_old','sign_new'}:
        cue('pen-scratch',t+length*{'ledger_old':.62,'rule_three':.54,'sign_new':.19}[name],.19,.14,{'ledger_old':2.2,'rule_three':2.6}.get(name,length*.52))
    if name in {'stairs_first','free_step','walk_away','old_departure','arrival','new_arrival'}:
        for beat in np.arange(.18,length-.03,.49): cue('footstep',t+beat,.21, .075*(-1)**int(beat/.49))
    if name=='reset_first': cue('CH-HIT-01',t,.25,0,1.2)
    if name=='attempts':
        for beat in np.arange(.09,length*.30,.28): cue('footstep',t+beat,.20)
        cue('chair-creak',t+length*.46,.12,-.19)
        cue('chair-creak',t+length*.72,.15,.13)
    if name=='destroy':
        cue('paper-turn',t+.18,.25)
        cue('charcoal',t+length*.33,.19,0,length*.31)
    if name=='restored': cue('CH-HIT-01',t,.13,0,.94)
    if name=='shout_back': cue('CH-RISE-01',max(0,t-.54),.082,0,1.55)

peak=float(np.max(np.abs(mix)))
mix*=min(1,.67/peak)
with wave.open(str(HERE/'tower-mix.wav'),'wb') as result:
    result.setnchannels(2); result.setsampwidth(2); result.setframerate(RATE)
    result.writeframes((mix*32767).astype('<i2').tobytes())
print(f'Mixed {SAMPLES/RATE:.3f}s at 48kHz, original narration at 0.000s.')
