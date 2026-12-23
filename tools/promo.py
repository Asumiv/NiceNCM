"""Run from repository root with Python, numpy, Pillow, opencv-python-headless and ffmpeg."""
import sys,subprocess,wave,os
sys.path.insert(0,'build/promo-deps')
import numpy as np, cv2 as cv
from PIL import Image,ImageFont,ImageDraw
from functools import lru_cache
from math import sin,cos,pi,exp
cv.setNumThreads(3)
os.makedirs('build',exist_ok=True)
def score():
    sr=48000
    buf=np.zeros((sr*30,2))
    rng=np.random.default_rng(37)
    def add(b,y,pan=0):
        i=round(b*.6*sr)
        buf[i:i+len(y)]+=y[:len(buf)-i,None]*np.array([1-pan,1+pan])
    def time(d):return np.arange(round(sr*d))/sr
    def note(b,m,v,d,pan=0,bass=False):
        t=time(d); a=2*pi*440*2**((m-69)/12)*t
        y=np.sin(a+.85*np.sin(2*a)*np.exp(-9*t))+.22*np.sin(a*2.003)+.13*np.sin(a*3.001)
        y*=v*(1-np.exp(-180*t))*np.exp(-t*(1 if bass else 4)/d)*np.minimum(1,(d-t)*16)
        add(b,y,pan)
        if not bass:
            for j in (1,2,3):add(b+j*.75,y*.32**j,(-1)**j*.55)
    for k in range(12):
        root,ch=[(38,[53,57,60,64]),(34,[53,57,62,65]),(41,[52,57,60,67]),(36,[52,55,62,64])][k%4]
        if k>=10:root,ch=38,[53,57,60,64]
        for j,m in enumerate(ch):note(k*4+j*.035,m,.095,3.5,(j-1.5)*.28)
        if k==11:break
        for b,m in [(0,root),(1.75,root+12),(2.5,root)]:
            if k and (k!=10 or b==0):note(k*4+b,m,.23,.72 if not b else .36,bass=True)
        for j,b in enumerate([.5,1.5,2,2.75,3.5]):
            if k<10 and (k>0 or j in (0,3)):
                note(k*4+b,ch[([3,2,1,2,0] if k%2==0 else [1,2,3,2,1])[j]]+12,.105,.83,.28*sin(j))
    for i in range(41):
        if i<4 or i in (23,39):continue
        t=time(.42)
        if i%2==0 or 8<=i<32:add(i,.49*np.sin(2*pi*(49*t+1.9*(1-np.exp(-48*t))))*np.exp(-10*t)*np.minimum(t*800,1))
        if i%2 and i>=8:
            n=rng.standard_normal(len(t))
            add(i,.09*(n-np.roll(n,1))*np.exp(-20*t)+.12*np.sin(1180*t)*np.exp(-22*t))
        for j in range(2):
            n=rng.standard_normal(len(t))
            add(i+j*.5,.032*(n-np.roll(n,1))*np.exp(-(85-48*j)*t),.35*(-1)**j)
    for b in range(8,41,8):
        t=time(1.2);n=np.convolve(rng.standard_normal(len(t)),np.ones(12)/4,'same')
        add(b-1,.065*n*np.exp(-7*abs(t-.6)),.1)
    y=np.tanh(buf[:1382400]*1.32)
    y[-96000:]*=np.linspace(1,0,96000)[:,None]
    with wave.open('build/nice.wav','wb') as f:
        f.setparams((2,2,sr,0,'NONE',''));f.writeframes((y*30500).astype('<i2').tobytes())
W,H=1920,1080
mint=(75,247,156)
white=(247,251,249)
def ease(x):return 1-(1-min(1,max(0,x)))**4
@lru_cache(None)
def label(s,size,color,font):
    f=ImageFont.truetype('C:/Windows/Fonts/'+font,size)
    im=Image.new('RGBA',(int(f.getlength(s))+12,int(size*1.7)))
    ImageDraw.Draw(im).text((5,2),s,font=f,fill=color,anchor='lt')
    return np.asarray(im)
def put(s,x,y,size,color=white,font='msyhbd.ttc',alpha=1,center=False):
    im=label(s,size,color,font)
    h,w=im.shape[:2]
    x=int(x-w/2 if center else x);y=int(y)
    if alpha<=0:return
    tile=frame[y:y+h,x:x+w]
    im=im[:len(tile),:tile.shape[1]]
    a=im[:,:,3:]*np.float32(alpha/255)
    tile[:]=tile+(im[:,:,:3].astype('f')-tile)*a
def waveicon(x,y,t,r=1,col=mint):
    for j in range(-2,3):
        h=int(r*(16+32*(.5+.5*cos(7*t+j*1.62))))
        u=int(x+j*23*r)
        cv.line(frame,(u,y-h),(u,y+h),col,int(12*r),cv.LINE_AA)
@lru_cache(None)
def shot(name):
    im=cv.cvtColor(cv.imread('docs/screenshots/'+name+'.jpg'),cv.COLOR_BGR2RGB)
    if name=='settings':im=im[175:667,246:1001]
    return im
def screen(im,cx,cy,w,tilt):
    h0,w0=im.shape[:2]; h=w*h0/w0
    dst=np.float32([[cx+i*w/2,cy+j*h/2*(1+i*tilt)+i*tilt*135] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]])
    mat=cv.getPerspectiveTransform(np.float32([[0,0],[w0,0],[w0,h0],[0,h0]]),dst)
    cv.warpPerspective(im,mat,(W,H),dst=frame,borderMode=cv.BORDER_TRANSPARENT)
    cv.polylines(frame,[dst.astype('i')],True,(86,98,98),1,cv.LINE_AA)
@lru_cache(None)
def disc():
    y,x=np.mgrid[-680:680,-680:680].astype('f')
    d=np.hypot(x,y);a=np.arctan2(y,x)
    gloss=(.5+.5*np.cos(2*a+.9))**9
    v=12+gloss*66+7*np.sin(d*2)+4*np.cos(d*.44)+np.random.default_rng(2).normal(0,2,d.shape)
    rgb=np.stack([v*.84,v*1.1,v*1.04],2).clip(0,255).astype('uint8')
    for r in [678,666,653,530,409,278,232]:
        cv.circle(rgb,(680,680),r,(85,104,98),2,cv.LINE_AA)
    cv.circle(rgb,(680,680),222,mint,-1,cv.LINE_AA)
    cv.circle(rgb,(680,680),21,(5,18,16),-1,cv.LINE_AA)
    for j,h in enumerate([27,45,20,38,28]):
        cv.line(rgb,(624+j*28,567-h),(624+j*28,567+h),(6,21,17),14,cv.LINE_AA)
    cv.putText(rgb,'NICE   /   33 RPM',(566,805),cv.FONT_HERSHEY_DUPLEX,.86,(8,25,22),2,cv.LINE_AA)
    return rgb
Y,X=np.mgrid[:270,:480].astype('f')
noise=np.random.default_rng(4).normal(0,1.2,X.shape)
def render(i):
    global frame
    k=i//144;t=i%144/30;p=t/4.8
    accent=[mint,mint,(255,169,137),(120,225,253),(194,165,255),mint][k]
    u=1-ease(t/.92)
    g=np.exp(-((X-345-55*sin(t))**2+(Y-94-68*cos(t))**2)/36000)
    if k==5:g=np.exp(-((X-240)**2+(Y-300-40*cos(t))**2)/32000)
    bg=(np.array([5,9,11])+g[:,:,None]*np.array(accent)*.23+noise[:,:,None]).clip(0,255).astype('uint8')
    frame=cv.resize(bg,(W,H))
    if k==0:
        cx=int(1660+550*u-65*p)
        cv.circle(frame,(cx,540),709,(48,111,84),1,cv.LINE_AA)
        m=cv.getRotationMatrix2D((680,680),-67*t,1)
        m[:,2]+=[cx-680,-140]
        layer=cv.warpAffine(disc(),m,(W,H))
        mask=np.zeros((H,W),'uint8');cv.circle(mask,(cx,540),679,255,-1)
        cv.copyTo(layer,mask,frame)
        waveicon(172,337,t)
        put('NiceNCM',104,432+70*u,168,white,'segoeuib.ttf',1-u)
        put('给网易云音乐，换个新界面',116,646+55*u,48,mint,alpha=ease((t-.42)/.75))
        put('Windows  x64',118,951,28,white,'segoeui.ttf')
    elif k in (1,2,4):
        name,a,b,c={1:('home','Spotify 风格','歌单还在','沿用网易云账号和收藏'),2:('lyrics','听到哪句','亮到哪句','逐字歌词  ·  翻译  ·  罗马音'),4:('settings','你的配色','你的布局','主题、字体和侧栏都能调')}[k]
        screen(shot(name),1315+590*u-30*p,540,1110+70*p,.087-.12*p)
        waveicon(136,116,t,.48,accent)
        put('NiceNCM',179,99,37,white,'segoeuib.ttf')
        put(a,102,352+65*u,98,alpha=1-u)
        q=ease((t-.24)/.65)
        put(b,102,491+65*(1-q),98,accent,alpha=q)
        put(c,107,668,37,white,'msyh.ttc',ease((t-.65)/.6))
        if k==4:
            for j,col in enumerate([mint,(110,177,255),accent,(255,164,126)]):
                cv.circle(frame,(133+j*72,815),int(22*ease((t-.95-j*.14)/.5)),col,-1,cv.LINE_AA)
    elif k==3:
        z=1.056-.055*p
        frame=cv.getRectSubPix(cv.resize(shot('fullscreen'),(int(W*z),int(H*z))),(W,H),(W*z/2,H*z/2))
        fade=1-ease((t-1.46)/1.2)
        if fade:
            blur=cv.resize(cv.GaussianBlur(cv.resize(frame,(120,68)),(15,15),5),(W,H))
            frame=cv.addWeighted(frame,1-fade,blur,.51*fade,0)
            put('全屏听歌',960,427+60*u,128,white,alpha=(1-u)*fade,center=True)
            put('播放栏自动收起',960,615,42,accent,alpha=ease((t-.28)/.45)*fade,center=True)
    else:
        for j in range(111):
            x=25+17*j;h=int((4+54*(.5+.5*sin(j*.32+t*5))**2)*(.6+.4*cos(t*10+j*.1)))
            cv.line(frame,(x,858-h),(x,858+h),(38,147,100),5,cv.LINE_AA)
        waveicon(960,257,t,1.24)
        put('NiceNCM',960,373+45*u,161,white,'segoeuib.ttf',1-u,True)
        put('让网易云音乐，听你的',960,575,51,mint,alpha=ease((t-.25)/.7),center=True)
        put('github.com/Asumiv/NiceNCM',960,704,37,white,'segoeui.ttf',ease((t-.55)/.6),True)
    if 0<k<5:
        cv.line(frame,(110,959),(520,959),(61,75,78),4)
        cv.line(frame,(110,959),(110+int(410*p),959),accent,4)
        put('0'+str(k)+'   /   04',550,944,28,white,'segoeuib.ttf')
    if k<5 and t>4.46:
        x=int(2040-2200*((t-4.46)/.34)**2)
        cv.fillConvexPoly(frame,np.int32([[x+110,0],[2200,0],[2200,H],[x-110,H]]),accent)
    if k>0 and t<.34:
        x=int(2040-2200*ease(t/.34))
        cv.fillConvexPoly(frame,np.int32([[-200,0],[x+110,0],[x-110,H],[-200,H]]),[mint,mint,(255,169,137),(120,225,253),(194,165,255)][k-1])
    if i>846:frame=cv.convertScaleAbs(frame,alpha=(863-i)/17)
    return frame
if __name__=='__main__':
    if 'preview' in sys.argv:
        out=np.vstack([np.hstack([cv.resize(render(j*144+100),(640,360)) for j in range(i,i+2)]) for i in (0,2,4)])
        Image.fromarray(out).save('build/preview.jpg',quality=94)
    else:
        score()
        proc=subprocess.Popen('ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 30 -i - -i build/nice.wav -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -af volume=-2dB -c:a aac -b:a 256k -movflags +faststart build/NiceNCM-CN.mp4'.split(),stdin=subprocess.PIPE)
        for i in range(864):
            proc.stdin.write(render(i).tobytes())
        proc.stdin.close()
        sys.exit(proc.wait())
