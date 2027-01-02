# Fabrique supabase/functions/podcast/jingle.ts : python3 outils/jingle.py (numpy).
# Habillage original d'un flash info, en do mineur, a 120 a la minute : trotteuse, basse obstinee, cordes graves piquees, caisse claire militaire, cors graves,
# et une alerte en notes repetees que seul un demi-ton fait grincer. Aucun air existant, aucun extrait.
import numpy as np
R=24000; B=12000; S=B//4             # un temps = 0,5 s ; S = une double croche
rng=np.random.default_rng(23); hz=lambda n:440*2**((n-69)/12); T=lambda d:np.arange(int(R*d))/R
def filtre(x,bas=0,haut=12000,creux=None):
    X=np.fft.rfft(x,2*len(x)); f=np.fft.rfftfreq(2*len(x),1/R); g=np.ones_like(f)
    if bas: g*=1/(1+(bas/np.maximum(f,1))**4)
    if haut<12000: g*=1/(1+(f/haut)**4)
    if creux: c,q,db=creux; g*=10**(db/20*np.exp(-(np.log2(np.maximum(f,1)/c)/q)**2))   # place pour la voix
    return np.fft.irfft(X*g)[:len(x)]
bruit=lambda n:rng.normal(0,1,n)
bord=lambda t,d,a=.003,f=.012:np.minimum(1,t/a)*np.clip((d-t)/f,0,1)
def scie(f,t,haut,phase=0.,top=10500):    # dents de scie dont la brillance (haut, en Hz) suit une courbe
    x=np.zeros_like(t)
    for h in range(1,60):
        if h*f>top: break
        x+=np.sin(2*np.pi*h*f*t+phase*h)/h/np.sqrt(1+(h*f/haut)**4)
    return x
def coupure(n,d,a=1.,ouvert=3800):       # coup de synthe grave, octaves et quinte, qui se referme aussitot
    t=T(d); x=sum(scie(hz(m)*2**(c/1200),t,160+ouvert*np.exp(-t*13),c*.9+m)*g for m,g in((n,1.),(n+7,.55),(n+12,.9),(n+15,.42),(n+19,.3)) for c in(-9,0,8)); return a*.20*np.tanh(x*.6)*bord(t,d,.002,.04)*np.exp(-t*5.5)
def alerte(n,d=.5,a=1.):                  # l'alerte : note claire et dure, comme un signal de salle de redaction, avec son echo
    t=T(d); f=hz(n); x=np.sin(2*np.pi*f*t+2.6*np.exp(-t*24)*np.sin(2*np.pi*2*f*t))*np.exp(-t*9)+.45*np.sin(4*np.pi*f*t)*np.exp(-t*14)+.5*scie(f,t,5200)*np.exp(-t*20)
    return a*.19*x*np.minimum(1,t/.0015)*np.clip((d-t)/.03,0,1)
def cloche(n,d=1.1,a=1.): t=T(d); f=hz(n); return a*.15*np.sin(2*np.pi*f*t+2.4*np.exp(-t*8)*np.sin(2*np.pi*3.01*f*t))*np.exp(-t*4)
def basse(n,d,a=1.):                      # synthe grave, pince
    t=T(d); return np.tanh(1.7*a*(scie(hz(n),t,180+1500*np.exp(-t*22))+.35*np.sin(2*np.pi*hz(n)*t)))*.40*bord(t,d)
def corde(n,d=.14,a=1.):                  # violoncelles et altos, archet pique : sombre, avec le grain de l'attaque
    t=T(d); f=hz(n); x=sum(scie(f*2**(c/1200),t,1500+2600*np.exp(-t*30),c*.7,8000) for c in(-11,-3,5,12)); return (x*.055+.06*filtre(bruit(len(t)),900,4200)*np.exp(-t*80))*a*np.minimum(1,t/.004)*np.exp(-t*13)*np.clip((d-t)/.02,0,1)
def cors(n,d=.42,a=1.):                   # cors et trombones graves, attaque nette puis tenue sombre
    t=T(d); x=sum(scie(hz(m)*2**(c/1200),t,220+1900*np.exp(-((t-.05)/.13)**2),c*.9+m,7000)*g for m,g in((n,1.),(n+7,.5),(n+12,.85)) for c in(-8,0,7)); return a*.27*np.tanh(x*.6)*np.minimum(1,t/.012)*np.exp(-t*1.6)*np.clip((d-t)/.07,0,1)
def trembl(notes,d,a=1.,monte=True):      # cordes en tremolo, qui enflent
    t=T(d); x=sum(scie(hz(n)*2**(c/1200),t,2300,c+n,8500) for n in notes for c in(-9,0,8)); return a*.03*x*(.62+.38*np.sin(2*np.pi*13.3*t))*((t/d)**1.7 if monte else 1)*np.minimum(1,t/.02)*np.clip((d-t)/.02,0,1)
def militaire(a=1.): t=T(.16); return a*.8*(.5*filtre(bruit(len(t)),1500,7800)*np.exp(-t*32)+.45*np.sin(2*np.pi*190*t)*np.exp(-t*42))
def nappe(notes,d,a=1.):
    t=T(d); x=sum(scie(hz(n)*2**(c/1200),t,900+500*np.sin(2*np.pi*t/d-1.2),c+n) for n in notes for c in(-8,7)); return a*.022*x*np.minimum(1,t/.25)*np.clip((d-t)/.25,0,1)
def caisse(a=1.): t=T(.34); ph=2*np.pi*np.cumsum(46+135*np.exp(-t*36))/R; return a*1.1*(np.sin(ph)*np.exp(-t*9)*.95+.35*filtre(bruit(len(t)),2500)*np.exp(-t*260))
def claire(a=1.): t=T(.24); return 1.15*a*(.46*filtre(bruit(len(t)),1000,8800)*np.exp(-t*20)+.5*np.sin(2*np.pi*205*t)*np.exp(-t*30)+.25*filtre(bruit(len(t)),3000)*np.exp(-t*60))
def claque(a=1.): t=T(.2); return a*.5*filtre(bruit(len(t)),1100,5200)*(np.exp(-t*26)+.6*np.exp(-np.maximum(0,t-.012)*60)*(t>.012))
def charley(a=1.,o=False): t=T(.2 if o else .05); return a*.2*filtre(bruit(len(t)),6800)*np.exp(-t*(18 if o else 95))
def tic(a=1.,f=3100): t=T(.03); return a*.16*(np.sin(2*np.pi*f*t)*np.exp(-t*230)+.6*filtre(bruit(len(t)),4500)*np.exp(-t*320))   # trotteuse
def crash(a=1.,d=2.): t=T(d); return a*.30*filtre(bruit(len(t)),3200)*(np.exp(-t*2.6)+.8*np.exp(-t*16))*np.minimum(1,t/.002)
def taiko(a=1.,n=33): t=T(.7); f=hz(n); return a*(.95*np.sin(2*np.pi*np.cumsum(f*(1+.7*np.exp(-t*28)))/R)*np.exp(-t*6)+.3*filtre(bruit(len(t)),150,1600)*np.exp(-t*40))
def souffle(d,a=1.): t=T(d); x=bruit(len(t)); k=t/d; return a*.25*(filtre(x,600,2500)*(1-k)+filtre(x,2500,9500)*k)*k**2.6   # montee avant un coup
def sirene(d,a=1.,n=60): t=T(d); k=t/d; f=hz(n)*2**(k*1.0); ph=2*np.pi*np.cumsum(f)/R; return a*.05*sum(np.sin(h*ph)/h for h in range(1,12))*k**1.6*np.clip((d-t)/.01,0,1)
def grave(a=1.,d=1.5,n=36):               # le coup : cors graves, percussion, souffle
    t=T(d); x=sum(scie(hz(m)*2**(c/1200),t,250+2600*np.exp(-t*5),c*.9+m) for m in(n,n+7,n+12) for c in(-7,6)); y=np.tanh(x*.55)*.5*np.minimum(1,t/.008)*np.exp(-t*2.5)
    y+=.8*np.sin(2*np.pi*np.cumsum(36+80*np.exp(-t*14))/R)*np.exp(-t*4); return a*.8*y*np.clip((d-t)/.1,0,1)
class Piste:
    def __init__(s,temps,queue=0): s.n=int(temps*B+queue*R); s.sec=np.zeros(s.n); s.mou=np.zeros(s.n); s.k=[]
    def pose(s,x,t,mou=True):
        i=int(round(t*B)); x=x[max(0,-i):]; i=max(0,i); e=min(s.n,i+len(x))
        if e>i:(s.mou if mou else s.sec)[i:e]+=x[:e-i]
    def kick(s,t,a=1.): s.k.append(t); s.pose(caisse(a),t,False)
    def rendu(s,gain,salle=.18,pompe=.5,creux=None):
        g=np.ones(s.n); t=np.arange(s.n)/R
        for k in s.k: dt=t-k*B/R; g=np.minimum(g,np.where(dt>=0,1-pompe*np.exp(-np.maximum(dt,0)*12),1))
        x=s.mou*g+s.sec; L=int(.8*R); ir=filtre(bruit(L),250,6500)*np.exp(-np.arange(L)/R*7); ir/=np.sqrt((ir**2).sum())
        N=1<<int(np.ceil(np.log2(s.n+L))); w=np.fft.irfft(np.fft.rfft(filtre(s.mou*g+.35*s.sec,220),N)*np.fft.rfft(ir,N),N)[:s.n]
        return np.tanh(filtre(x+salle*w,32,10500,creux)*gain)*.62
def boum(a=1.,d=1.8): t=T(d); return a*(1.05*np.sin(2*np.pi*np.cumsum(33+95*np.exp(-t*17))/R)*np.exp(-t*3.2)+.35*filtre(bruit(len(t)),60,700)*np.exp(-t*16)+.14*filtre(bruit(len(t)),2500)*np.exp(-t*60))*np.clip((d-t)/.1,0,1)
# La basse ne quitte pas le do (pedale) ; au-dessus, l'accord se tend et revient. Une mesure = 16 doubles croches.
MOTIFS=[[0,0,-5,0,3,0,-5,0,0,0,-5,0,3,2,0,-5],[0,0,-5,0,3,0,-5,0,8,7,3,7,5,3,2,-1],[0,0,-6,0,3,0,-6,0,6,0,3,0,1,0,-6,0],[-1,-1,2,-1,5,-1,2,-1,8,7,5,2,5,2,-1,-5]]
NAPPES=[[48,51,55],[48,51,56],[48,51,54],[47,53,56]]   # do mineur, puis des accords qui frottent et appellent le retour
ORDRE=[0,0,2,3,0,1,2,3]
ROULE=[1.,0,0,.55,0,.45,.9,0,.5,0,1.,0,.45,.5,.8,.6]   # caisse claire de marche, sans contretemps dansant
def pouls(p,t0):                          # BASE : trotteuse, basse en croches, cordes graves, battement sourd
    for m,q in enumerate(ORDRE):
        o=t0+4*m
        for k in range(16):
            p.pose(tic(1.9 if k%4==0 else 1. if k%2==0 else .6,3300 if k%4==0 else 2500),o+k/4,False); p.pose(charley(.62 if k%4==0 else .34),o+k/4,False)
            p.pose(corde(60+MOTIFS[q][k],.14,1.05 if k%4==0 else .62 if k%2==0 else .5),o+k/4)
        for k in range(8): p.pose(.85*basse(36,.2,1.05 if k%4==0 else .8 if k%2==0 else .62),o+k/2)
        p.pose(nappe(NAPPES[q],2.,1.5),o)
        for t,a in((0,.8),(2.5,.55)): p.k.append(o+t); p.pose(filtre(caisse(a),0,170),o+t,False)
def elan(p,t0):                           # DRIVE : ce qui s'ajoute sous les titres, tambours en 3-3-2 et cordes a l'octave
    for m,q in enumerate(ORDRE):
        o=t0+4*m
        for t,a in((0,1.),(.75,.7),(1.5,.8),(2,.95),(2.75,.7),(3.5,.8)): p.pose(taiko(.62*a,34 if t in(0,2) else 40),o+t,False)
        for t in(0,2): p.kick(o+t,.95)
        for k,a in enumerate(ROULE):
            if a: p.pose(militaire(.62*a),o+k/4,False)
        for k in range(16): p.pose(charley(.8 if k%4==0 else .5),o+k/4,False); p.pose(corde(72+MOTIFS[q][k],.13,1.1 if k%4==0 else .75),o+k/4)
        for t,n in((0,36),(1.5,36),(3,37 if q!=3 else 35)): p.pose(cors(n,.4,.62),o+t)
def boucle(fait,gain,**k): p=Piste(96); [fait(p,32*i) for i in range(3)]; return p.rendu(gain,**k)[32*B:64*B]
base=boucle(pouls,1.1,salle=.10,pompe=.3,creux=(1900,1.2,-6)); drive=boucle(elan,.72,salle=.15,pompe=.35,creux=(2000,1.0,-3))
# L'alerte : la meme note martelee comme un telex, un demi-ton qui grince, et les cors en dessous : do, do, re bemol, si. Le do revient avec le coup suivant.
TELEX=[1,0,1,1, 0,1,1,0, 1,0,1,1, 1,1,1,0]; DEMI=[0,0,0,1, 0,0,1,0, 0,0,0,1, 1,1,1,0]; CORS=[(0,36),(1.5,36),(2.5,37),(3.25,35)]
def signal(p,t0,a=1.,haut=84):
    for k,x in enumerate(TELEX):
        if x: p.pose(alerte(haut+DEMI[k],.3,(1.05 if k%4==0 else .8)*a),t0+k/4); p.pose(corde(haut-12+DEMI[k],.14,1.5*a),t0+k/4); p.pose(militaire(.42*a),t0+k/4,False)
    for t,n in CORS: p.pose(cors(n,.62 if t<2.5 else .36,1.35*a),t0+t); p.pose(taiko(.95*a,34),t0+t,False); p.pose(boum(.35*a,.6),t0+t,False)
def course(p,t0,n,a=1.):
    for k in range(n): p.pose(corde([48,60,55,60,51,60,55,60][k%8]+(12 if k%16>7 else 0),.14,1.35*a),t0+k/4); p.pose(tic(1.5*a),t0+k/4,False); p.pose(charley(.9*a if k%2==0 else .5*a),t0+k/4,False)
def choc(p,t,a=1.,long=1.9):              # le coup : tambour, basse qui tombe, souffle, note aigue tenue par l'echo
    p.pose(boum(1.05*a,long),t,False); p.pose(grave(.95*a,long),t); p.pose(crash(.75*a,long),t,False); p.pose(cors(36,1.3,1.5*a),t); p.pose(cors(24,1.3,.9*a),t); p.pose(alerte(84,.9,.6*a),t); p.pose(.3*a*alerte(84,.6),t+.75); p.k.append(t)
# OPEN : une mesure d'alerte, la voix entre sur le coup de la deuxieme ; le pouls est deja la dessous.
p=Piste(4,2.8); p.pose(boum(.9,1.2),0,False); p.pose(crash(.5,1.2),0,False); signal(p,0); course(p,0,15,.8); p.pose(trembl([72,75,79],1.85,1.5),0)
for k in range(7): p.pose(militaire(.35+.1*k),3+k/8,False)
p.pose(souffle(1.,1.3),2); p.pose(sirene(1.,1.1,55),2); choc(p,4,1.1,2.4)
ouvre=p.rendu(.98,.15,.4)
# STING, STING2 : entre deux sujets. Un temps d'elan, le coup, et Francis lance le titre. Deux versions, en alternance.
def passage(notes):
    p=Piste(1,2.); p.pose(souffle(.5,1.5),0); p.pose(taiko(.9,34),0,False); p.pose(boum(.4,.5),0,False)
    for k,n in enumerate(notes):
        if n: p.pose(alerte(n,.3,.95),k/4); p.pose(corde(n-12,.14,1.5),k/4); p.pose(militaire(.5+.12*k),k/4,False)
    p.pose(cors(35,.45,1.1),0)
    for k in range(4): p.pose(corde([60,67,71,74][k],.13,1.4),k/4)
    choc(p,1,1.1,1.9); return p.rendu(.95,.15,.4)
virg=passage([84,84,85,83]); virg2=passage([91,0,92,91])
# HIT : le titre est dit, a Pauline. Un seul coup, sourd et sec.
p=Piste(0,1.1); p.pose(boum(.8,.9),0,False); p.pose(cors(36,.5,1.3),0); p.pose(militaire(.9),0,False); p.pose(taiko(.7,38),0,False)
frappe=p.rendu(.85,.15,.3)
# OUTRO : l'alerte deux fois, tambours doubles a la seconde, puis le dernier coup.
p=Piste(8,3.8)
for r in(0,1):
    signal(p,4*r,1.); course(p,4*r,15,.9)
    for t,a in((0,1.),(.75,.7),(1.5,.8),(2,.95),(2.75,.7),(3.5,.8)): p.pose(taiko(.6*a,34),4*r+t,False)
    for k,a in enumerate(ROULE):
        if a: p.pose(militaire(.6*a),4*r+k/4,False)
    for k in range(8): p.pose(basse(36,.2,1.),4*r+k/2)
p.pose(boum(.7,1.2),0,False); p.pose(trembl([72,75,79],3.8,1.6),0); p.pose(souffle(1.,1.4),6); p.pose(sirene(1.,1.,55),6)
for k in range(7): p.pose(militaire(.4+.1*k),7+k/8,False)
choc(p,8,1.25,3.6); p.pose(nappe([48,51,55],3.4,3.),8)
fin=p.rendu(.98,.15,.4)
def fondu(x,s,d): i=int(s*R); k=min(len(x)-i,int(d*R)); x=x.copy(); x[i:i+k]*=np.linspace(1,0,k)**1.6; return x[:i+k]
ouvre=fondu(ouvre,3.,1.7); virg=fondu(virg,1.3,1.15); virg2=fondu(virg2,1.3,1.15); frappe=fondu(frappe,.45,.6); fin=fondu(fin,5.4,2.3)
SONS=dict(OPEN=ouvre,BASE=base,DRIVE=drive,STING=virg,STING2=virg2,HIT=frappe,OUTRO=fin)
if __name__=='__main__':
    import base64, pathlib
    def mulaw(x): x=np.clip(x,-1,1); return np.round((np.sign(x)*np.log1p(255*np.abs(x))/np.log(256)*.5+.5)*255).astype(np.uint8)   # un octet par echantillon : moitie moins lourd, aucun souffle audible sous la voix
    b=lambda x: base64.b64encode(mulaw(x).tobytes()).decode()
    pathlib.Path(__file__).parent.parent.joinpath('supabase/functions/podcast/jingle.ts').write_text("""// Habillage original d'un flash info, 120 a la minute, do mineur, entierement de synthese : aucun air existant. 24 kHz, mono, un octet par echantillon (loi mu). Fichier fabrique par outils/jingle.py.
// OPEN : une mesure d'alerte puis le coup ou la voix entre ; BASE : le pouls, huit mesures en boucle, sous toute l'info ; DRIVE : ce qui s'y ajoute sous les titres ;
// STING et STING2 : entre deux sujets, en alternance, le coup est au deuxieme temps ; HIT : apres un titre ; OUTRO : la fin. BEAT = un temps.
export const BEAT = 12000
"""+"\n".join(f"export const {k} = '{b(x)}'" for k,x in SONS.items())+"\n")
    for k,x in SONS.items(): print(k,round(len(x)/R,2),'s  rms',round(20*np.log10(np.sqrt((x**2).mean())),1),' pointe',round(float(np.abs(x).max()),2))
