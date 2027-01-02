# Fabrique les trois sonneries du reveil (app/src/main/assets/sons) : python3 outils/sonneries.py (numpy, ffmpeg).
# Tout est de synthese. « alerte » reprend l'habillage original des podcasts (outils/jingle.py, a la racine du depot).
import os, subprocess, sys
import numpy as np
ICI=os.path.dirname(os.path.abspath(__file__)); SONS=os.path.join(ICI,'../app/src/main/assets/sons'); R=24000
rng=np.random.default_rng(5); T=lambda d:np.arange(int(R*d))/R
def ecrire(nom,x,pic=.9):
    os.makedirs(SONS,exist_ok=True); x=x/np.abs(x).max()*pic
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(R),'-ac','1','-i','-','-b:a','72k',os.path.join(SONS,nom+'.mp3')],input=x.astype('<f4').tobytes(),check=True)
    print(nom,round(len(x)/R,1),'s',os.path.getsize(os.path.join(SONS,nom+'.mp3'))>>10,'Ko')
# Cocorico : la voix de Francis (voix IA, outils/cocorico.mp3), deux fois, puis une petite fanfare a nous, clairon et tambour.
def cocorico():
    v=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',os.path.join(ICI,'cocorico.mp3'),'-f','f32le','-ar',str(R),'-ac','1','-'],capture_output=True,check=True).stdout,'<f4').astype(float); v/=np.abs(v).max()
    hz=lambda n:440*2**((n-69)/12); y=np.zeros(int(9.2*R)); d0=len(v)/R+.12
    def clairon(n,d,a=1.):
        t=T(d); f=hz(n)*(1-.02*np.exp(-t*60))*(1+.004*np.sin(2*np.pi*5.5*t)*np.clip((t-.25)/.2,0,1)); ph=2*np.pi*np.cumsum(f)/R; b=np.minimum(1,t/.03)
        return a*sum(np.sin(h*ph)/h**(1.9-.8*b) for h in range(1,14))*np.minimum(1,t/.012)*np.clip((d-t)/.04,0,1)*(.75+.25*np.exp(-t*5))
    def tambour(a=1.): t=T(.15); return a*(rng.normal(0,1,len(t))*np.exp(-t*34)*.7+np.sin(2*np.pi*185*t)*np.exp(-t*30))
    pas=.155; air=[(0,67,1),(1,67,1),(2,72,2),(4,67,1),(5,72,1),(6,76,2),(8,72,1),(9,76,1),(10,79,3),(13,76,1),(14,79,4),(20,76,1),(21,79,1),(22,84,7)]
    for k,n,l in air:
        for m,a in((n,.5),(n-12,.18),(n-5,.14)): i=int((d0+k*pas)*R); s=clairon(m,l*pas*.94,a); y[i:i+len(s)]+=s[:len(y)-i]
    for k in range(30):
        a=(1. if k%4==0 else .35 if k%2 else .6)*(1 if k<22 else .7); i=int((d0+k*pas)*R); s=tambour(.5*a); y[i:i+len(s)]+=s[:len(y)-i]
    y=y/np.abs(y).max()*.62; y[:len(v)]+=v*.95; e=int(.11*R); z=y.copy(); z[e:]+=.16*y[:-e]; z[2*e:]+=.08*y[:-2*e]; return np.tanh(z*1.15)
# Douce : une boite a musique lente sur une nappe chaude. Une petite melodie a nous, en sol.
def douce():
    hz=lambda n:440*2**((n-69)/12); d=19.2; n=int(R*d); y=np.zeros(n+R*4)
    for k,m in enumerate([67,74,79,78,74,71,74,0, 64,71,76,74,71,67,71,0, 60,67,72,74,76,74,72,0, 62,69,74,78,81,78,74,0]):
        if m: t=T(3.2); i=int(k*.6*R); s=(np.sin(2*np.pi*hz(m)*t)+.5*np.sin(4*np.pi*hz(m)*t)*np.exp(-t*3)+.18*np.sin(2*np.pi*5.4*hz(m)*t)*np.exp(-t*9))*np.exp(-t*1.9)*np.minimum(1,t/.004); y[i:i+len(s)]+=.5*s
    for k,acc in enumerate([(43,55,62,71),(40,52,59,67),(36,52,60,67),(38,54,62,69)]):
        t=T(5.6); i=int(k*4.8*R); s=sum(np.sin(2*np.pi*hz(m)*t+j)+.3*np.sin(4*np.pi*hz(m)*t) for j,m in enumerate(acc))*np.clip(t/1.4,0,1)*np.clip((5.6-t)/1.2,0,1); y[i:i+len(s)]+=.09*s
    y[:len(y)-n]+=y[n:]; return y[:n]   # la fin se pose sur le debut : la boucle ne s'entend pas
def alerte():
    sys.path.insert(0,os.path.join(ICI,'../../outils')); import jingle as j
    p=j.Piste(32,0); [j.signal(p,4*m,.9) for m in(0,1,4,5)]; n=len(j.base); s=p.rendu(.8,.15,.4)[:n]; return j.base*.8+j.drive*.8+s*.75
if __name__=='__main__':
    ecrire('cocorico',cocorico()); ecrire('douce',douce(),.7); ecrire('alerte',alerte(),.85)
