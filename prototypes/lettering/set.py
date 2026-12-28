import sys,json
import numpy as np, cv2
from PIL import Image
from cut import cut,TEXT,P
PITCH=float(sys.argv[1]) if len(sys.argv)>1 else 19.0   # units from line to line on the phone
WIDTH=366; OUT=3                                           # Board units wide; pixels per unit in the finished picture
def setwords(name):
    im,words,rep,lh=cut(name); src=np.array(im); s=PITCH/lh; maxw=WIDTH/s
    crops=[]
    for w in words:
        y0=min(c['y0'] for c in w['comps'])-4; y1=max(c['y1'] for c in w['comps'])+4; x0=w['x0']-4; x1=w['x1']+4
        y0,x0=max(y0,0),max(x0,0); m=np.zeros((y1-y0,x1-x0),np.uint8)
        for c in w['comps']:
            for y,a,b in c['g']: m[y-y0,a-x0:b-x0]=1
        m=cv2.dilate(m,np.ones((5,5),np.uint8)); y1=min(y1,src.shape[0]); x1=min(x1,src.shape[1]); m=m[:y1-y0,:x1-x0]
        crop=src[y0:y1,x0:x1].copy(); crop[...,3]=crop[...,3]*m; crops.append(dict(t=w['t'],img=crop,w=w['x1']-w['x0'],pad=w['x0']-x0,dy=y0-w['base'],line=w['line']))
    # the space Liz left after each word, or her usual one where her line ended
    gaps=[words[i+1]['x0']-words[i]['x1'] if i+1<len(words) and words[i+1]['line']==words[i]['line'] else None for i in range(len(words))]
    usual=float(np.median([g for g in gaps if g])); gaps=[min(max(g or usual,usual*.7),usual*1.25) for g in gaps]
    n=len(crops); best=[(0,None)]+[(1e18,None)]*n
    for j in range(1,n+1):
        for i in range(j):
            w=sum(c['w'] for c in crops[i:j])+sum(gaps[i:j-1])
            if w>maxw: continue
            cost=best[i][0]+(0 if j==n else (maxw-w)**2)
            if cost<best[j][0]: best[j]=(cost,i)
    br=[]; j=n
    while j: br.append((best[j][1],j)); j=best[j][1]
    br=br[::-1]; pitch=lh*1.04; H=int(pitch*len(br)+lh*.7); canvas=np.zeros((H,int(maxw)+12,4),np.uint8)
    left=[0,7,2,10,4,1,8,3,6]                                   # her lines don't start flush either
    for k,(i,j) in enumerate(br):
        x=4+left[k%9]*.6; cy=lh*.85+k*pitch
        for q in range(i,j):
            c=crops[q]; h,w=c['img'].shape[:2]; X=int(round(x-c['pad'])); Y=int(round(cy+c['dy'])); X=max(X,0); Y=max(Y,0)
            hh=min(h,H-Y); ww=min(w,canvas.shape[1]-X); t=canvas[Y:Y+hh,X:X+ww]; g=c['img'][:hh,:ww]; use=g[...,3]>t[...,3]; t[use]=g[use]; x+=c['w']+gaps[q]
    im=Image.fromarray(canvas); bb=im.getchannel('A').getbbox(); im=im.crop(bb); units=im.size[0]*s; im=im.resize((round(units*OUT),round(im.size[1]*s*OUT)),Image.LANCZOS)
    return im,units,[' '.join(c['t'] for c in crops[i:j]) for i,j in br],s
if __name__=='__main__':
    info={}
    for n in ['my-name-is-liz-wood-paragraph.PNG','after-a-childhood-spent-moving-around-the-us-paragraph.PNG','after-this-i-spent-2-years-studying-intermedia-art-paragraph.PNG','operating-from-the-belief-that-paragraph.PNG']:
        im,u,lines,s=setwords(n); o=n.replace('.PNG','-phone.png'); im.save(o); info[o]=dict(units=round(u,1),h=round(im.size[1]/OUT,1)); print(o,im.size,info[o],'scale from source',round(s,3)); print('   '+' / '.join(lines))
        assert ' '.join(lines).split()==[w for l in TEXT[n] for w in l.split()]
    json.dump(info,open('info.json','w'))
    sheet=Image.new('RGBA',(1170,sum(Image.open(o).size[1]+30 for o in info)),'#efe9df'); y=10
    for o in info: i=Image.open(o); sheet.alpha_composite(i,(18,y)); y+=i.size[1]+30
    sheet.convert('RGB').save('sheet.png')
