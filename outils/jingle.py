# Fabrique supabase/functions/podcast/jingle.ts : python3 outils/jingle.py (numpy).
# Generique original, facon grande radio : coups de cuivres, batterie, basse, et un accordeon qui double le motif. Aucun air existant.
import numpy as np, wave
R=24000; B=10650; U=2*B              # un temps = 0,444 s (135 a la minute) ; U = deux temps, l'unite du montage
rng=np.random.default_rng(11); hz=lambda n:440*2**((n-69)/12); T=lambda d:np.arange(int(R*d))/R
def filtre(x,bas=0,haut=12000,pente=.25):
    X=np.fft.rfft(x,2*len(x)); f=np.fft.rfftfreq(2*len(x),1/R); g=np.ones_like(f)
    if bas: g*=1/(1+(bas/np.maximum(f,1))**4)
    if haut<12000: g*=1/(1+(f/haut)**4)
    return np.fft.irfft(X*g)[:len(x)]
def cuivre(n,d,force=1.,chaud=.9):        # le timbre s'ouvre puis se referme, comme un pupitre de trompettes
    t=T(d+.09); f=hz(n); x=np.zeros_like(t); ouv=np.minimum(1,t/.028)*(.50+.50*np.exp(-t*4.5))*force
    for c,g,ph0 in((-7,.7,0),(0,1,1.3),(6,.7,2.1),(-13,.35,.6)):
        ff=f*2**(c/1200)*(1-.018*np.exp(-t*55)); ph=2*np.pi*np.cumsum(ff)/R+ph0
        for h in range(1,26):
            if h*f>10800: break
            x+=g*np.sin(h*ph)*np.exp(-h*(.05+.42*(1-np.clip(ouv,0,1)))*chaud)/h**.55
    e=np.minimum(1,t/.006)*(.42+.75*np.exp(-t*5.5))*np.exp(-np.maximum(0,t-.5)*.7)*np.where(t<d,1,np.exp(-(t-d)*48)); return x*e*.17*force   # l'attaque d'abord, puis la tenue s'efface
def accordeon(n,d):
    t=T(d+.05); x=np.zeros_like(t)
    for c,g in((-9,.8),(0,1),(8,.8)):
        f=hz(n)*2**(c/1200)
        for h in range(1,15):
            if h*f>10000: break
            x+=g*np.sin(2*np.pi*h*f*t+h*c)*(1/h**1.1)*(1. if h%2 else .7)
    return x*np.minimum(1,t/.014)*np.where(t<d,1,np.exp(-(t-d)*60))*.085
def cloche(n,d=.9):
    t=T(d); f=hz(n); return .16*np.sin(2*np.pi*f*t+2.2*np.exp(-t*9)*np.sin(2*np.pi*3.01*f*t))*np.exp(-t*4.2)
def basse(n,d,a=1.):
    t=T(d); f=hz(n); x=sum(np.sin(2*np.pi*h*f*t)*np.exp(-h*(.18+.9*(1-np.exp(-t*9))*.35))/h**.5 for h in range(1,13)); return np.tanh(1.5*x*a)*.42*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.02).clip(0)
def corde(n,d=.12,a=1.):                  # cordes piquees, pour l'elan sous les titres
    t=T(d); f=hz(n); x=np.zeros_like(t)
    for c in(-8,0,7):
        ff=f*2**(c/1200)
        for h in range(1,18):
            if h*ff>9000: break
            x+=np.sin(2*np.pi*h*ff*t+h*c*.7)/h*np.exp(-h*.09)
    return x*.07*a*np.minimum(1,t/.005)*np.exp(-t*17)
def caisse(a=1.): a*=1.12; t=T(.34); ph=2*np.pi*np.cumsum(47+125*np.exp(-t*34))/R; return a*(np.sin(ph)*np.exp(-t*9.5)*.95+.35*filtre(rng.normal(0,1,len(t)),2500)*np.exp(-t*260))
def claire(a=1.):
    t=T(.26); b=filtre(rng.normal(0,1,len(t)),900,8500); return 1.2*a*(.46*b*np.exp(-t*19)+.55*np.sin(2*np.pi*205*t)*np.exp(-t*28)+.22*filtre(rng.normal(0,1,len(t)),3000)*np.exp(-t*60))
def charley(a=1.,o=False): t=T(.22 if o else .07); return a*.22*filtre(rng.normal(0,1,len(t)),6500)*np.exp(-t*(16 if o else 75))
def crash(a=1.,d=2.): t=T(d); return a*.30*filtre(rng.normal(0,1,len(t)),3200)*(np.exp(-t*2.6)+.8*np.exp(-t*16))*np.minimum(1,t/.002)
def tom(n,a=1.): t=T(.5); f=hz(n); return a*.9*np.sin(2*np.pi*np.cumsum(f*(1+.5*np.exp(-t*30)))/R)*np.exp(-t*7)
def souffle(d,a=1.):                       # montee avant un coup
    t=T(d); x=rng.normal(0,1,len(t)); k=t/d; return a*.25*(filtre(x,600,2500)*(1-k)+filtre(x,2500,9500)*k)*k**2.6
class Piste:
    def __init__(s,temps,queue=0): s.n=int(temps*B+queue*R); s.sec=np.zeros(s.n); s.mou=np.zeros(s.n); s.k=[]
    def pose(s,x,t,mou=True):
        i=int(round(t*B)); x=x[max(0,-i):]; i=max(0,i); e=min(s.n,i+len(x))
        if e>i:(s.mou if mou else s.sec)[i:e]+=x[:e-i]
    def kick(s,t,a=1.): s.k.append(t); s.pose(caisse(a),t,False)
    def rendu(s,gain,salle=.20,pompe=.55):
        g=np.ones(s.n); t=np.arange(s.n)/R
        for k in s.k: dt=t-k*B/R; g=np.minimum(g,np.where(dt>=0,1-pompe*np.exp(-np.maximum(dt,0)*11),1))
        x=s.mou*g+s.sec; L=int(.85*R); ir=filtre(rng.normal(0,1,L),250,6500)*np.exp(-np.arange(L)/R*6.5); ir/=np.sqrt((ir**2).sum())
        N=1<<int(np.ceil(np.log2(s.n+L))); w=np.fft.irfft(np.fft.rfft(filtre(s.mou*g+.35*s.sec,200),N)*np.fft.rfft(ir,N),N)[:s.n]
        x=filtre(x+salle*w,32,9800); return np.tanh(x*gain)*.62
# Accords : (basse, cuivres)
G=(43,[62,67,71]); Gh=(43,[67,71,74]); C=(48,[64,67,72]); D=(50,[66,69,74]); Em=(52,[64,67,71])
def coup(p,acc,t,d,f=1.,bas=True):
    for n in acc[1]: p.pose(cuivre(n,d*B/R,f),t)
    for n in acc[1][:2]: p.pose(.55*cuivre(n-12,d*B/R,f*.9),t)
    p.pose(.62*cuivre(acc[1][-1]+12,d*B/R,f),t)
    t_=T(.5); p.pose(.55*f*np.sin(2*np.pi*np.cumsum(38+70*np.exp(-t_*13))/R)*np.exp(-t_*6),t,False)
    if bas: p.pose(basse(acc[0]-12,max(.12,d*B/R),1.1),t); p.pose(.5*basse(acc[0],max(.12,d*B/R)),t)
def motif(p,t0,notes,cloches=True):
    for t,n,d in notes:
        p.pose(1.3*cuivre(n,d*B/R*.92,1.),t0+t); p.pose(.7*cuivre(n-12,d*B/R*.92,1.),t0+t); p.pose(accordeon(n,d*B/R*.92),t0+t); p.pose(.6*accordeon(n+12,d*B/R*.92),t0+t)
        if cloches: p.pose(cloche(n+12),t0+t)
def rythme(p,t0,mesures,force=1.):         # quatre temps par mesure
    for b in range(mesures*4):
        p.kick(t0+b,.95*force)
        if b%2: p.pose(claire(.75*force),t0+b,False)
        for k in range(4): p.pose(charley((.9 if k==2 else .45)*force,k==2),t0+b+k/4,False)
def tapis(p,t0,suite,force=1.):            # deux temps par accord : basse en croches, cordes en doubles croches
    for i,(ba,ch) in enumerate(suite):
        for k in range(8): p.pose((1. if k%2==0 else .62)*basse(ba-12 if k not in(3,6) else ba,.105,1.15*force),t0+2*i+k/4)
        if i%2==0:                          # relances de cuivres, a contretemps
            for t,d in((.75,.18),(1.5,.3)):
                for n in ch: p.pose(.62*cuivre(n+(12 if n<66 else 0),d*B/R,1.),t0+2*i+t)
        for k in range(8): p.pose(corde([ch[0],ch[1],ch[2],ch[1]][k%4]+12,.13,(1.3 if k%4==0 else .9)*force),t0+2*i+k/4)
SUITE=[G,G,Em,Em,C,C,D,D]
SIGNAL=[(0,74,.5),(.5,79,.5),(1,81,1),(2,83,.5),(2.5,81,.5),(3,86,2.4)]   # la signature : six notes qui montent
# 1. Ouverture et tapis, joues d'un seul tenant : trois coups, puis l'elan. Le tapis est pris apres une premiere boucle, il tourne sans couture.
p=Piste(8+16+16)
for t,d in((0,.42),(.5,.42)): coup(p,C if t==0 else D,t,d,1.); p.kick(t); p.pose(claire(.9),t,False)
coup(p,Gh,1,.9,1.1); p.kick(1,1.1); p.pose(crash(.8),1,False); motif(p,0,[(0,74,.5),(.5,79,.5),(1,86,.9)])
for k in range(4): p.pose(tom([50,47,43,40][k],.7),1.5+k/8*1.0,False)
rythme(p,2,1); rythme(p,6,8+1); tapis(p,2,[G,C,D],1.); tapis(p,8,SUITE+SUITE)
for k in range(2): p.pose(.5*cloche(86),8+k*16); p.pose(.4*cloche(81),16+k*16)
y=p.rendu(.98,.15,.6); ouvre=y[:4*U]; lit=y[12*U:20*U].copy()
# 2. La virgule : le signal en entier, roulement, et l'accord final ou la voix reprend.
p=Piste(3,2.3); coup(p,C,0,.9); coup(p,C,1,.9,.9); coup(p,D,2,.45); coup(p,D,2.5,.45)
motif(p,0,SIGNAL); coup(p,Gh,3,2.0,1.15)
for t in(0,.75,1,2,2.5,3,3.75): p.kick(t,1.1)
p.pose(crash(.7),0,False); p.pose(crash(1.),3,False); p.pose(souffle(3*B/R,.9),0)
for k in range(8): p.pose(claire(.25+.08*k),2+k/8,False)
p.pose(claire(1.),1,False); p.pose(claire(1.1),3,False); p.pose(tom(31,1.1),3,False)
virg=p.rendu(.92,.17,.6)
# 3. La fin : un appel, le signal, le dernier coup.
p=Piste(7,1.9); p.pose(souffle(B/R,1.),0)
for k in range(4): p.pose(claire(.35+.15*k),k/4,False)
for t0,a in((1,Em),(2,C),(3,D)): coup(p,a,t0,.85 if t0<3 else .45)
coup(p,D,3.5,.45); motif(p,1,SIGNAL); coup(p,Gh,4,1.7,1.1); coup(p,Gh,6,.28,1.2); motif(p,6,[(0,91,.25)])
for t in(1,2,3,4,5,6): p.kick(t,1.1)
for t in(2,4,6): p.pose(claire(1.),t,False)
for t in(1,4,6): p.pose(crash(.9,1.8),t,False)
p.pose(tom(31,1.1),4,False); p.pose(tom(31,1.2),6,False)
fin=p.rendu(.92,.17,.6)
def fondu(x,s,d): i=int(s*R); k=min(len(x)-i,int(d*R)); x=x.copy(); x[i:i+k]*=np.linspace(1,0,k)**1.6; return x[:i+k]
virg=fondu(virg,3*B/R+.9,1.5); fin=fondu(fin,6*B/R+.15,1.5)
import base64, pathlib
b=lambda x: base64.b64encode((np.clip(x,-1,1)*32767).astype('<i2').tobytes()).decode()
pathlib.Path(__file__).parent.parent.joinpath('supabase/functions/podcast/jingle.ts').write_text("""// Generique original, facon grande radio : cuivres, batterie, basse et cordes piquees de synthese, avec un accordeon sur le motif. Aucun air existant. PCM 16 bits, 24 kHz, mono. Fichier fabrique par outils/jingle.py.
// OPEN : trois coups puis l'elan ; BED : quatre mesures en boucle, sous les titres ; TAG : la signature de six notes, avant le premier sujet ; OUTRO : la fin. BAR = deux temps, 21300 echantillons (135 temps par minute).
export const BAR = 21300
"""+"\n".join(f"export const {k} = '{b(x)}'" for k,x in(('OPEN',ouvre),('BED',lit),('TAG',virg),('OUTRO',fin)))+"\n")
