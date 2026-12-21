"""Reusable ink terrain marks. No world data, map projections or third-party artwork.
Call mark(kind, x, y, random.Random(seed)) for vector features in atlas coordinates.
Each symbol is drawn from its base, with y increasing down the page.
"""
def xy(x,y):return str(round(x))+','+str(round(y))
def stroke(col,w,op=1,**kw):return dict(stroke=col,width=w,opacity=op,**kw)
def fill(col,op=1,**kw):return dict(fill=col,opacity=op,**kw)

def mark(k,x,y,rng,*,snowy=False,conifers=False,inside=lambda x,y:True):
    if k not in ('mountains','hills','forest','desert','swamp','snow'):
        raise ValueError('Unknown terrain '+str(k))
    marks=[]
    def ink(style,d):marks.append(dict(style=style,d=d))
    u=rng.uniform
    M='M'+xy(x,y)
    if k in ('mountains','hills'):
        high=k=='mountains'
        a=round(u(13,23) if high else u(9,15))
        b=round(a*u(1.04,1.97) if high else a*u(.43,.88))
        t=x+round(a*u(-.33,.22));v=y-b
        if not inside(t,v):return []
        if high:
            d=f'M{x-a},{y}l{int(a*.46)},-{int(b*.38)} 3,-1L{t},{v} {x+int(a*.44)},{y-int(b*.52)} {x+int(a*.57)},{y-int(b*.45)} {x+a},{y}'
            ink(fill('#e4c792',stroke='#694c36',width=1.65),d)
            ink(fill('#895f3f',.94),f'M{t},{v+2}L{x+a},{y}l-{a-1},-3 3,-4 -5,-3Z')
            ink(stroke('#543c29',1.13,.91),f'M{t+1},{v+4}L{x+3},{y-10}l-6,5m2,-9l-7,8M{x+5},{y-8}l4,4m-5,-10l4,5')
            if b>=24 or snowy:
                ink(fill('#f9efce',.96),f'M{t},{v+1}l-5,10 4,-3 2,3 1,-4 3,3Z')
        else:
            ink(fill('#e1b982',.89,stroke='#886039',width=1.4),f'M{x-a},{y}q{t-x+a},-{2*b} {2*a},0')
            ink(stroke('#7f542e',1.25,.78),f'M{x+3},{y-b+4}l4,{max(1,b-5)}m-7,-3l2,3')
    elif k=='forest':
        a=rng.randrange(4,8)
        b=round(a*u(1.75,2.52))
        color=rng.choice(['#6a804b','#849454','#4b653c','#9ba060'])
        spine=stroke('#344827',1.23,.99)
        if conifers and rng.random()<.8:
            d=f'M{x},{y-b-4}l-{a-1},{b//2}h2l-4,{b//2}h{2*a+2}l-4,-{b//2}h2Z'
        else:
            d=f'M{x-a},{y-5}q-2,-{a} 2,-{a}q{a-2},-{a} {2*a-4},0q5,2 2,{a}q-{a},4 -{2*a},0Z'
        ink(fill(color,stroke='#394930',width=1.24),d)
        ink(spine,M+f'v-{a+2}l3,-3m-3,5l-2,-2')
        ink(stroke('#dbd799',1.18,.92),f'M{x-1},{y-b}l-2,4')
    elif k=='desert':
        ink(fill('#f1c481',.88,stroke='#a96c3a',width=1.4),M+'q9,-3 16,-12q5,9 14,10')
        ink(fill('#ac6231',.61),M+'l16,-11q-5,5 -3,8Z')
        ink(stroke('#9d6336',1.1,.83),M+'m7,2l14,-2m4,1h4')
    elif k=='swamp':
        ink(stroke('#465530',1.5,.9),M+'h12m-6,-1l-4,-7m5,7v-10m1,9l4,-5')
        ink(stroke('#e9d896',1.4,.95),M+'m4,3h11')
    else:ink(stroke('#70a1a2',1.5,.64),M+'l7,-6 -2,5 9,-2')
    return marks
