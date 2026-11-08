from services_data import SUBS
Q={'en':'pricing#quote','pt':'pt/precos#orcamento'}
def u(p): return '/'+p.strip('/')+'/' if p and '#' not in p else '/'+p.replace('#','/#')
def ph(shoot,size,where): return f'[vt_ph shoot="{shoot}" size="{size}" where="{where}"]'
def cta(l,lab): return f'<a class="btn grad" href="{u(Q[l])}">{lab}</a>'
def hero(eyebrow,h1,lead,l,lab,extra=''): return f'<section class="hero"><div class="wrap"><span class="eyebrow">{eyebrow}</span><h1>{h1}</h1><p class="lead">{lead}</p><div class="cta">{cta(l,lab)}{extra}</div></div></section>'
def sec(inner): return f'<section class="s"><div class="wrap">{inner}</div></section>'
def card(t,p,href=''): return f'<div class="card"><h3>'+(f'<a href="{href}">{t}</a>' if href else t)+f'</h3><p>{p}</p></div>'
def tick(xs): return '<ul class="tick">'+''.join(f'<li>{x}</li>' for x in xs)+'</ul>'
def steps(xs): return '<ol class="steps">'+''.join(f'<li>{x}</li>' for x in xs)+'</ol>'
L={'en':dict(q='Get a quote',sv='Services',price='Price guide',inc='Included',how='How it works',lim='Honest limits',dl='What you receive',all='All services',why='Why Vectrotor'),
   'pt':dict(q='Pedir orçamento',sv='Serviços',price='Preço indicativo',inc='Incluído',how='Como funciona',lim='Limites honestos',dl='O que recebe',all='Todos os serviços',why='Porquê a Vectrotor')}
def sub_html(s,l):
    d=s[l]; pr=s['price'] if l=='en' else s['pprice']; shoot=s['shoot'] if l=='en' else s['pshoot']
    t=L[l]
    where=(f'{d["t"]} page, top section' if l=='en' else f'página {d["t"]}, secção superior')
    return hero(t['sv'],d['t'],d['lead'],l,t['q'])+sec('<div class="split"><div>'+f'<h2>{t["how"]}</h2>'+steps(d['steps'])+'</div><div>'+ph(shoot,'1600 x 1000',where)+'</div></div>')+sec('<div class="grid g3">'+f'<div class="card"><h3>{t["inc"]}</h3>{tick(d["inc"])}</div><div class="card"><h3>{t["dl"]}</h3>{tick(d["dlv"])}</div><div class="card"><h3>{t["lim"]}</h3>{tick(d["lim"])}</div></div>')+sec(f'<div class="card"><span class="eyebrow">{t["price"]}</span><h2 style="margin-bottom:.3em">{pr}</h2><p class="mono" style="color:var(--mut)">{"EUR, excluding VAT. Portugal and Iberia." if l=="en" else "EUR, sem IVA. Portugal e Ibéria."}</p>{cta(l,t["q"])}</div>')
def subs_for(par,l):
    return [s for s in SUBS if (s['par'] if l=='en' else s['ppar'])==par]
def sub_cards(par,l):
    out=''
    for s in subs_for(par,l):
        path=(par+'/'+s['slug'])
        d=s[l]
        path=(par+'/'+(s['slug'] if l=='en' else s['pslug']))
        out+=card(d['t'],d['lead'],u(path))
    return out
