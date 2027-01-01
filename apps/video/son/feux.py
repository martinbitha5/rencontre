# Bruitages du Nouvel An, calculés : bips du compte à rebours, montée, feux
# d'artifice. Instants en secondes, calés sur src/nouvelan/PubNouvelAn.tsx.
import numpy as np, sys, wave
sr=44100;dur=float(sys.argv[1]);B=240/104;b=B/4;n=int(sr*(dur+4));rng=np.random.default_rng(7)
L=np.zeros(n);R=np.zeros(n)
def add(x,t,g=1,p=0):
    i=int(t*sr);m=min(len(x),n-i);L[i:i+m]+=x[:m]*g*(1-max(0,p));R[i:i+m]+=x[:m]*g*(1+min(0,p))
T=lambda d:np.arange(int(d*sr))/sr
def bande(x,a,c):
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/sr);return np.fft.irfft(X/(1+(f/c)**4)*(f/a)**2/(1+(f/a)**2),len(x))
def bip(h): t=T(.3);return (np.sin(2*np.pi*h*t)+.3*np.sin(4*np.pi*h*t))*np.exp(-t*14)*np.minimum(1,t/.004)
def bouche():
    t=T(1.6);return np.sin(2*np.pi*np.cumsum(42+70*np.exp(-t*14))/sr)*np.exp(-t*4.5)+bande(rng.normal(size=len(t)),60,900)*np.exp(-t*7)*.9
def crepite():
    d=1.5;x=np.zeros(int(d*sr))
    for s in rng.uniform(.25,d-.05,90):
        k=T(.012)
        i=int(s*sr);x[i:i+len(k)]+=rng.normal(size=len(k))*np.exp(-k*500)*rng.uniform(.2,1)*(1-s/d)
    return bande(x,1500,9000)
def siffle(): t=T(.4);return np.sin(2*np.pi*np.cumsum(900+2600*t)/sr)*np.minimum(1,t/.1)*np.minimum(1,(.4-t)/.08)
for k,h in ((0,440),(1,660),(2,660),(3,660)): add(bip(h),k*b,.45)
t=T(B);add(bande(rng.normal(size=len(t)),700,7000)*(t/B)**3,0,.35)
# instant, force, côté
F=[(B,1,0),(B+2*b,.5,-.5),(B+3*b,.5,.5),(2*B,.7,0),(2*B+1.5*b,.4,-.5),(2*B+2*b,.4,.5),
   (6.5*B+.1,.6,-.4),(6.5*B+.35,.6,.4),(7.9*B,.3,0),
   (8.5*B,.5,.4),(9*B,.5,-.4),(9.5*B,.6,.4),
   (10*B,.6,-.4),(10.5*B,.4,.4),(10*B+4.75,.35,-.4),(10*B+5.25,.35,.4),(10*B+6.05,.5,0)]
for s,g,p in F:
    add(bouche(),s,.62*g,p*.6);add(crepite(),s,.55*g,p)
    if s>B+.1: add(siffle(),s-.4,.035*g,p)
x=np.stack([L,R],1)[:int(sr*dur)];x=np.tanh(x)*.9
w=wave.open(sys.argv[2],'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((x*32767).astype('<i2').tobytes())
