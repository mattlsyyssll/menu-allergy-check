import json,re,sys
R='/Users/matthewlee/Documents/eiffel-tower/agentic-income/pilots/devpost/buildhybridai/build/kit/real-photos-private/runs/'
def cost(u,m):
    pi,po=(0.30,2.50) if m=='lite' else (1.50,9.0)
    return (u.get('promptTokenCount',0)*pi+(u.get('candidatesTokenCount',0)+u.get('thoughtsTokenCount',0))*po)/1e6
def dishlike(l):
    l=l.strip()
    if len(l)<2: return False
    cjk=re.search(r'[぀-ヿ㐀-鿿]',l)
    letters=re.findall(r'[A-Za-zÀ-ÿ぀-ヿ㐀-鿿]',l)
    if len(letters)<(2 if cjk else 4): return False
    if re.search(r'www\.|@|http|tel|\.com',l,re.I): return False
    if len(letters)/len(l)<0.5: return False
    return True
def load(name):
    try: return json.load(open(R+name))
    except: return {}
def run(setname,lite,flash,scl,scf,ocr):
    L=load(lite);F=load(flash);O=load(ocr)
    sl={r['id']:r for r in json.load(open(R+scl))[list(json.load(open(R+scl)))[0]]['rates']}
    sf={r['id']:r for r in json.load(open(R+scf))[list(json.load(open(R+scf)))[0]]['rates']} if scf else {}
    rows=[]
    for i in sorted(L):
        lines=[x for x in O.get(i,{}).get('text','').split('\n')]
        # lines come from three views joined; use unique lines
        uniq=[]; 
        for x in lines:
            if x.strip() and x not in uniq: uniq.append(x)
        n_like=sum(dishlike(x) for x in uniq)
        rows.append(dict(id=i,total=sl[i]['total'],lite_tol=sl[i]['tolerant'],lite_n=len(L[i]['dishes']),ocr=n_like,ocr_all=len(lines),lite_cost=cost(L[i]['usage'],'lite'),lite_ms=L[i]['ms'],
          flash_tol=(sf[i]['tolerant'] if i in F and i in sf else None),flash_n=(len(F[i]['dishes']) if i in F else None),flash_cost=(cost(F[i]['usage'],'flash') if i in F else None)))
    return rows
if __name__=='__main__':
    rows=run('dev','e1b-dev.json','e3b-dev.json','score-e1b-dev.json','score-e3b-dev.json','ocr-e1-dev.json')
    for r in rows: print(r['id'],r['total'],'lite',r['lite_tol'],r['lite_n'],'ocr',r['ocr'],round(r['lite_n']/max(1,r['ocr']),2),'flash',r['flash_tol'],r['flash_n'],'$',round(r['lite_cost'],4),r['flash_cost'] and round(r['flash_cost'],4))
