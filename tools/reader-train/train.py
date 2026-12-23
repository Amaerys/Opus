# Trains the picture reader's network on made-up cells and writes it as docs/vendor/reader/reader.bin wants it.
# python3 train.py 0 NAME 9000 5e-3 TAG[,TAG2] [start.pt]  → NAME.pt, NAME.bin (also needs a set made with TAG = val). About an hour on 4 cores.
import torch, torch.nn as nn, torch.nn.functional as F, numpy as np, time, sys, json
from make_cells import CH
NC=len(CH)+1
class CB(nn.Module):
    def __init__(s,k,i,o,ks,st,pad,act=True,bn=True):
        super().__init__(); s.kind=k; s.c=nn.Conv2d(i,o,ks,st,pad,groups=i if k=='dw' else 1,bias=not bn); s.bn=nn.BatchNorm2d(o) if bn else None; s.act=act
    def forward(s,x,add=None):
        x=s.c(x); x=s.bn(x) if s.bn else x
        if add is not None: x=x+add
        return F.relu(x) if s.act else x
def block(i,o,st): return [CB('dw',i,i,3,(st,1),1),CB('pw',i,o,1,1,0)]
class Net(nn.Module):
    def __init__(s):
        super().__init__()
        L=[CB('conv',1,24,5,2,2)]; R=['']
        for k,i,o,st in (('d',24,48,1),('d',48,72,2),('r',72,72,1),('d',72,112,2),('r',112,112,1)): L+=block(i,o,st); R+=['in','out'] if k=='r' else ['','']
        L+=[CB('dw',112,112,3,1,(0,1)),CB('pw',112,144,1,1,0)]; R+=['','']
        for _ in range(2): L+=[CB('dw',144,144,(1,7),1,(0,3)),CB('pw',144,144,1,1,0)]; R+=['in','out']
        L.append(CB('pw',144,NC,1,1,0,False,False)); R.append(''); s.L=nn.ModuleList(L); s.R=R
        for l in L: nn.init.kaiming_normal_(l.c.weight,mode='fan_in',nonlinearity='relu')
        for l,r in zip(L,R):
            if r=='out': nn.init.constant_(l.bn.weight,.3)
    def forward(s,x):
        k=None
        for l,r in zip(s.L,s.R):
            if r=='in': k=x
            x=l(x,k if r=='out' else None)
        return x[:,:,0].permute(2,0,1)
def decode(lg):
    a=lg.argmax(-1).T.numpy(); out=[]
    for r in a:
        t='';q=0
        for c in r:
            if c!=q and c: t+=CH[c-1]
            q=c
        out.append(t)
    return out
def export(net,path):
    out=[];L=[]
    for l,r in zip(net.L,net.R):
        w=l.c.weight.detach().double().numpy()
        o=w.shape[0]; w=w.reshape(o,-1)
        if l.bn: sc=(l.bn.weight/torch.sqrt(l.bn.running_var+l.bn.eps)).detach().double().numpy(); b=l.bn.bias.detach().double().numpy()-l.bn.running_mean.double().numpy()*sc; w=w*sc[:,None]
        else: b=l.c.bias.detach().double().numpy()
        m=np.abs(w).max(1)/127+1e-12; q=np.clip(np.round(w/m[:,None]),-127,127).astype(np.int8); out.append(m.astype('<f4').tobytes()+b.astype('<f4').tobytes()+q.tobytes())
        t=lambda v: [v,v] if isinstance(v,int) else list(v)
        L.append(dict(kind=l.kind,out=o,w=[o,w.shape[1]],k=t(l.c.kernel_size),stride=t(l.c.stride),pad=t(l.c.padding),res=r,act=l.act))
    open(path,'wb').write(json.dumps(dict(chars=CH,layers=L,blank=True),separators=(',',':')).encode()+b'\n'+b''.join(out))
def main():
    secs=float(sys.argv[1]); tag=sys.argv[2]; steps=int(sys.argv[3]); lr=float(sys.argv[4]); tags=sys.argv[5].split(',')
    torch.manual_seed(0); net=Net().to(memory_format=torch.channels_last)
    if len(sys.argv)>6: net.load_state_dict(torch.load(sys.argv[6]))
    print(sum(p.numel() for p in net.parameters()),flush=True)
    D={w:[np.concatenate([np.load(f'data_{t}_{w}.npz')[k] for t in tags]) for k in 'XY'] for w in (64,160,320)}; V={w:np.load(f'data_val_{w}.npz') for w in (64,160,320)}; V={w:(v['X'][:1500],v['Y'][:1500]) for w,v in V.items()}
    opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=1e-3,betas=(.9,.99)); sch=torch.optim.lr_scheduler.OneCycleLR(opt,lr,total_steps=steps+1,pct_start=.08,final_div_factor=300)
    rng=np.random.default_rng(len(tag)); BS={64:192,160:96,320:48}; ptr={w:[rng.permutation(len(D[w][0])),0] for w in D}; t0=time.time(); al=[]
    order=[64,160,64,320,64,160,64,64,320,160]
    for i in range(1,steps+1):
        w=order[i%10]; pr=ptr[w]
        if pr[1]+BS[w]>len(pr[0]): pr[0]=rng.permutation(len(D[w][0])); pr[1]=0
        ix=np.sort(pr[0][pr[1]:pr[1]+BS[w]]); pr[1]+=BS[w]; x=torch.from_numpy(D[w][0][ix]).float()[:,None]/204; y=D[w][1][ix]; ln=(y>0).sum(1)
        lg=net(x.contiguous(memory_format=torch.channels_last)).log_softmax(-1); T=lg.shape[0]
        l=F.ctc_loss(lg,torch.from_numpy(y[y>0].astype(np.int64)),torch.full((len(ix),),T),torch.from_numpy(ln.astype(np.int64)),reduction='none',zero_infinity=True).clamp(max=1500).mean()
        opt.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(net.parameters(),2.); opt.step(); sch.step(); al.append(l.item())
        if i%1000==0 or i in (100,300) or i==steps:
            net.eval(); r=[]
            with torch.no_grad():
                for w in V: d=decode(net(torch.from_numpy(V[w][0]).float()[:,None]/204)); r.append(np.mean([a==''.join(CH[c-1] for c in q if c) for a,q in zip(d,V[w][1])]))
            net.train(); print(i,round(float(np.mean(al)),3),[round(float(a),4) for a in r],round(time.time()-t0),flush=True); al=[]; torch.save(net.state_dict(),f'{tag}.pt'); net.eval(); export(net,f'{tag}.bin'); net.train()
if __name__=='__main__': main()
