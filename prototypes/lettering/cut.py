# Cuts a hand-lettered paragraph into words, using the known words of each line to check every cut.
import sys,json
from PIL import Image
import numpy as np
P='C:/Users/work/Documents/GitHub/LizWoodSite/lizwood-client/public/about/'
TEXT={
'my-name-is-liz-wood-paragraph.PNG':["MY NAME IS LIZ WOOD; I AM AN ARTIST OF MANY MEDIUMS.","MY PRACTICE EXISTS AS AN EXPLORATION OF ART, MUSIC, & FASHION AS","WHAT I CONSIDER TO BE THE PILLARS OF EXPRESSION & MY WORK","REVOLVES AROUND THEMES OF YOUTH, SUBCULTURE, & INTROSPECTION."],
'after-a-childhood-spent-moving-around-the-us-paragraph.PNG':["AFTER A CHILDHOOD SPENT MOVING AROUND THE U.S., I BEGAN MY CAREER IN","SAN DIEGO'S D.I.Y. SCENE. DISPLAYING FINE ART, SELLING WEARABLES, AND","COORDINATING CREATIVE EVENTS IS WHERE I BECAME OBSESSED WITH THE IDEA","OF CREATIVITY AS A SHARED LANGUAGE. I THRIVED IN A SPACE WHERE MUSICIANS,","ARTISTS, PHOTOGRAPHERS, DESIGNERS, & WRITERS JOINED FORCES TO FORM SPACES &","PROJECTS THAT TRANSCENDED NORMS & NURTURED A SENSE OF COMMUNITY."],
'after-this-i-spent-2-years-studying-intermedia-art-paragraph.PNG':["AFTER THIS I SPENT 2 YEARS STUDYING INTERMEDIA ART AT","PACIFIC NORTHWEST COLLEGE OF ART WHERE I REFINED MY","SKILLS & TECHNIQUES WHILE ASPIRING TO CREATE INVENTIVE","WORKS THAT FUSED DIFFERENT MEDIA & METHODOLOGIES. OVER","THE LAST 4 YEARS I HAVE CONTINUED MY INTERDISCIPLINARY","PRACTICE AT THE FASHION INSTITUTE OF TECHNOLOGY WHERE","I HAVE EMBRACED MY LOVE FOR CONCEPTUALIZING & LEARNED","TO USE OUTLETS LIKE ART DIRECTION & STYLING TO BRING","THOROUGHLY RESEARCHED IDEAS TO LIFE."],
'operating-from-the-belief-that-paragraph.PNG':["OPERATING FROM THE BELIEF THAT ALL ARTISTS CAN LEARN","FROM EACH OTHER'S MEDIUMS, I ASPIRE TO BE A","VESSEL FOR THIS FUSION OF EXPRESSION."],
}
def components(a):
    # run-based union-find, 8-connected
    H,W=a.shape; par=[]; runs=[]; prev=[]
    def find(i):
        while par[i]!=i: par[i]=par[par[i]]; i=par[i]
        return i
    for y in range(H):
        d=np.diff(np.concatenate(([0],a[y].astype(np.int8),[0]))); s=np.where(d==1)[0]; e=np.where(d==-1)[0]; cur=[]
        for x0,x1 in zip(s,e):
            i=len(par); par.append(i); runs.append((y,x0,x1)); cur.append(i)
            for j in prev:
                _,p0,p1=runs[j]
                if p0<=x1 and p1>=x0: par[find(j)]=find(i)
        prev=cur
    groups={}
    for i,r in enumerate(runs): groups.setdefault(find(i),[]).append(r)
    return list(groups.values())
UNSURE=[]; AMP=[]
def cut(name):
    im=Image.open(P+name).convert('RGBA'); A=np.array(im)[...,3]; a=A>40; lines=TEXT[name]; n=len(lines)
    comps=[]
    for g in components(a):
        area=sum(x1-x0 for _,x0,x1 in g); 
        if area<6: continue
        ys=[r[0] for r in g]; comps.append(dict(g=g,area=area,x0=min(r[1] for r in g),x1=max(r[2] for r in g),y0=min(ys),y1=max(ys)+1,cx=sum((r[1]+r[2])/2*(r[2]-r[1]) for r in g)/area,cy=sum(r[0]*(r[2]-r[1]) for r in g)/area))
    # lines: y = a_k + b_k x, fitted by k-means on the big components
    big=[c for c in comps if c['area']>120]; H=a.shape[0]; ys=np.array([c['cy'] for c in big]); xs=np.array([c['cx'] for c in big]); w=np.array([c['area'] for c in big],float)
    top,bot=np.where(a.any(1))[0][[0,-1]]; lh=(bot-top)/n; k=np.array([[top+lh*(i+.5),0.] for i in range(n)])
    for _ in range(40):
        d=np.abs(ys[:,None]-(k[:,0]+np.outer(xs-xs.mean(),k[:,1]))); lab=d.argmin(1)
        for i in range(n):
            m=lab==i
            if m.sum()>3:
                X=np.c_[np.ones(m.sum()),xs[m]-xs.mean()]; W=w[m]; sol=np.linalg.lstsq(X*W[:,None]**.5,ys[m]*W**.5,rcond=None)[0]; k[i]=[sol[0],np.clip(sol[1],-.02,.02)]
    base=lambda i,x:k[i,0]+k[i,1]*(x-xs.mean())
    import cv2
    tall=[c for c in comps if c['y1']-c['y0']>=lh*.42]; loose=[c for c in comps if c['y1']-c['y0']<lh*.42]; H,W=a.shape; near=[]
    for c in tall: c['line']=int(np.argmin([abs(c['cy']-base(i,c['cx'])) for i in range(n)]))
    for i in range(n):
        m=np.ones((H,W),np.uint8)
        for c in tall:
            if c['line']==i:
                for y,p,q in c['g']: m[y,p:q]=0
        near.append(cv2.distanceTransform(m,cv2.DIST_L2,5))
    for c in loose:
        gap=[min(float(near[i][y,p:q].min()) for y,p,q in c['g']) for i in range(n)]; pos=[c['cy']-base(i,c['cx']) for i in range(n)]
        # a loose stroke belongs to the nearest letter, as long as it is not far outside that line's band
        cost=[gap[i]+max(0,abs(pos[i])-lh*.62)*1.5 for i in range(n)]; c['line']=int(np.argmin(cost)); srt=sorted(cost)
        if srt[1]-srt[0]<4 and c['line']>0 and abs(srt[1]-cost[c['line']-1])<1e-6: c['line']-=1  # a comma hangs below its word
        if srt[1]-srt[0]<4: c['unsure']=(round(c['cx']),round(c['cy']),[round(v,1) for v in srt[:2]]); UNSURE.append((name[:14],)+c['unsure'])
    # loose ticks of an "&" that sit nearer to a letter of the line above or below it: x, y, the line of their "&"
    for (x,y,l) in {'my-name-is-liz-wood-paragraph.PNG':[(1756,90,1),(1765,139,1)],'after-a-childhood-spent-moving-around-the-us-paragraph.PNG':[(1137,322,5)]}.get(name,[]):
        hit=[c for c in comps if (c['x0'],c['y0'])==(x,y)]; assert len(hit)==1; hit[0]['line']=l
    words=[]; rep=[]
    for i,t in enumerate(lines):
        cs=sorted([c for c in comps if c['line']==i],key=lambda c:c['x0']); want=t.split(); groups=[]; gaps=[]; r=None
        spans=[]
        for c in cs:
            if spans and c['x0']<=spans[-1][1]: spans[-1][1]=max(spans[-1][1],c['x1']); spans[-1][2].append(c)
            else: spans.append([c['x0'],c['x1'],[c]])
        g=[(spans[j+1][0]-spans[j][1],j) for j in range(len(spans)-1)]; cuts=sorted(j for _,j in sorted(g,reverse=True)[:len(want)-1]); srt=sorted((v for v,_ in g),reverse=True)
        m=len(want)-1; rep.append((round(k[i,0]),m+1,srt[m-1],srt[m] if len(srt)>m else 0))
        s=0
        for wi,e in enumerate(cuts+[len(spans)-1]):
            grp=[c for sp in spans[s:e+1] for c in sp[2]]; words.append(dict(t=want[wi],line=i,comps=grp,x0=spans[s][0],x1=spans[e][1],base=base(i,(spans[s][0]+spans[e][1])/2))); s=e+1
    return im,words,rep,lh
if __name__=='__main__':
    for n in TEXT:
        im,words,rep,lh=cut(n); print(n,'line height',round(lh)); print('   line centre, words, smallest word gap, largest letter gap:',rep)
