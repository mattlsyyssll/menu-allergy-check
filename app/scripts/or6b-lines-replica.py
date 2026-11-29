import os
import numpy as np, sys, json, glob, os
from PIL import Image
def bands(g,x0,x1):
    h,w_all=g.shape; w=x1-x0; dist=3
    if w<=dist or h<8: return 0
    sub=g[:,x0:x1].astype(np.int32)
    edge=(np.abs(sub[:,dist:]-sub[:,:-dist])>40).sum(axis=1)/(w-dist)
    k=max(3,h//220); half=k//2
    sm=np.zeros(h)
    for y in range(h):
        s=0
        for j in range(k):
            i=y+j-(k-1-half)
            if 0<=i<h: s+=edge[i]
        sm[y]=s/k
    srt=np.sort(sm); pos=(len(srt)-1)*0.9; lo=int(pos); hi=min(len(srt)-1,lo+1)
    p=srt[lo]+(srt[hi]-srt[lo])*(pos-lo)
    th=max(0.02,0.3*p); gap=max(1,h//300); minH=max(2,h//250)
    runs=[];y=0
    while y<h:
        if sm[y]>th:
            j=y
            while j<h and sm[j]>th:j+=1
            runs.append([y,j]);y=j
        else:y+=1
    m=[]
    for r in runs:
        if m and r[0]-m[-1][1]<=gap: m[-1][1]=r[1]
        else: m.append(r)
    return sum(1 for a,b in m if b-a>=minH)
def lines_img(im):
    im=im.convert('RGBA'); W,H=im.size; s=min(1,1280/max(W,H)); w=max(1,round(W*s)); h=max(1,round(H*s))
    if (w,h)!=(W,H): im=im.resize((w,h),Image.BICUBIC)
    bg=Image.new('RGBA',im.size,(255,255,255,255)); bg.alpha_composite(im)
    a=np.array(bg.convert('RGB')).astype(np.int64)
    g=((a[...,0]*299+a[...,1]*587+a[...,2]*114)//1000).astype(np.uint8)
    half=w//2
    return bands(g,0,half)+bands(g,half,w)
if __name__=='__main__':
    out={}
    K=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','kit')+'/'
    for f in sorted(glob.glob(K+'real-photos/menus/*')+glob.glob(K+'real-photos-heldout/menus/*')+glob.glob(K+'menus/*.png')+glob.glob(K+'heldout-set-*/menus/*.png')):
        out[os.path.basename(f).split('.')[0]]=lines_img(Image.open(f))
    json.dump(out,open('lines.json','w'))
    print(out)
