# Petite musique originale (synthèse), afro-pop légère, 104 bpm.
import numpy as np, wave, sys
sr=44100; dur=float(sys.argv[1]); bpm=104; b=60/bpm; n=int(sr*(dur+3)); rng=np.random.default_rng(4)
L=np.zeros(n);R=np.zeros(n)
def add(x,t,g=1,p=0):
    i=int(t*sr); m=min(len(x),n-i)
    if i<0 or m<=0:return
    L[i:i+m]+=x[:m]*g*(1-max(0,p));R[i:i+m]+=x[:m]*g*(1+min(0,p))
f=lambda m:440*2**((m-69)/12)
T=lambda d:np.arange(int(d*sr))/sr
def bandhi(x,k=1): 
    for _ in range(k): x=np.diff(x,prepend=0)
    return x
def lp(x,c):
    X=np.fft.rfft(x);fr=np.fft.rfftfreq(len(x),1/sr);return np.fft.irfft(X/(1+(fr/c)**4),len(x))
def pluck(m,d=.9):
    t=T(d);h=sum(np.sin(2*np.pi*f(m)*k*t)*np.exp(-t*(4+3*k))/k for k in range(1,7));return h*np.minimum(1,t/.004)
def pad(ms,d):
    t=T(d);x=sum(np.sin(2*np.pi*f(m)*a*t+j)*.5/(k) for j,m in enumerate(ms) for k,a in ((1,1.002),(1,.998),(3,2.0)))
    return x*np.minimum(1,t/.35)*np.minimum(1,(d-t)/.35)
def bass(m,d=.45):
    t=T(d);fr=f(m)*(1+.6*np.exp(-t*45));ph=2*np.pi*np.cumsum(fr)/sr
    return np.tanh(1.8*np.sin(ph)+.3*np.sin(2*ph))*np.exp(-t*5)*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.03)
t=T(.32);kick=np.sin(2*np.pi*np.cumsum(48+95*np.exp(-t*32))/sr)*np.exp(-t*12)
def sh(d,a): t=T(d);return bandhi(rng.normal(size=len(t)),2)*np.exp(-t*a)*.12
t=T(.16);clap=lp(bandhi(rng.normal(size=len(t))),5000)*np.exp(-t*26)*.7
t=T(.08);rim=np.sin(2*np.pi*1650*t)*np.exp(-t*70)+.5*np.sin(2*np.pi*820*t)*np.exp(-t*60)
ch=[[57,60,65],[59,62,67],[57,60,64],[55,60,64]];ro=[41,43,45,36]
mel=[(0,77),(.75,76),(1.5,72),(2.5,74),(3.25,72)],[(0,74),(.75,71),(1.5,74),(2.5,79),(3.25,76)],[(0,76),(.75,72),(1.5,69),(2.5,72),(3.25,74)],[(0,72),(1.5,76),(2.25,79),(3.25,76)]
bars=int((dur)/(4*b))+1
for k in range(bars):
    t0=k*4*b;c=ch[k%4]
    if t0>dur-1.2: break
    add(pad(c,4*b+.3),t0,.10)
    for j,o in enumerate([0,.75,1.5,2.5,3,3.5]): 
        add(pluck(c[j%3]+12),t0+o*b,.11,.35 if j%2 else -.35)
    if k>=1:
        for o,m in mel[k%4]: add(pluck(m,1.2),t0+o*b,.13,.15);add(pluck(m,1.2),t0+(o+.75)*b,.04,-.5)
        for o in (0,1,2,3): add(kick,t0+o*b,.42)
        for o in (0,.75,1.5,2.5,3.25): add(bass(ro[k%4]),t0+o*b,.26)
        for o in (1,3): add(clap,t0+o*b,.30)
    for q in range(16): add(sh(.07,60),t0+(q/4+(.035 if q%2 else 0))*b,(.9 if q%4==2 else .45)*.5,.25)
    for o in (.75,1.5,2.75,3.5): add(rim,t0+o*b,.05,-.4)
x=np.stack([L,R],1)[:int(sr*dur)]
e=np.minimum(1,np.arange(len(x))/(.25*sr))*np.minimum(1,(len(x)-np.arange(len(x)))/(1.6*sr))
x=np.tanh(x*1.1)*e[:,None];x/=abs(x).max()/.8
w=wave.open(sys.argv[2],'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((x*32767).astype('<i2').tobytes())
