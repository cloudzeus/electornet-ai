import re,html,json,urllib.request,urllib.parse,sys
from concurrent.futures import ThreadPoolExecutor
s=open('old/sitemap.xml',encoding='utf-8-sig').read()
urls=re.findall(r'<loc>(.*?)</loc>',s)
def get(u):
  for t in range(3):
    try:
      r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=30)
      return r.read().decode('utf-8','replace')
    except Exception as e: err=str(e)
  return None
def one(u):
  h=get(u)
  if not h: return {'url':u,'err':1}
  if 'product-details-page' not in h: return None
  t=html.unescape(h)
  m=re.search(r'itemprop=sku[^>]*>([^<]*)<',t)
  sku=(m.group(1).strip() if m else '')
  bc,_,mtrl=sku.rpartition(' - ')
  av=re.search(r'class=cart-availabillity>(.*?)</div>',t)
  pr=re.search(r'itemprop=price content=([\d.]+)',t)
  nm=re.search(r'<h1 itemprop=name>(.*?)</h1>',t)
  addcart='add-to-cart-button' in t
  return {'url':urllib.parse.unquote(u),'mtrl':mtrl.strip(),'barcode':bc.strip(),'avail':(av.group(1).strip() if av else ''),'price':float(pr.group(1)) if pr else None,'name':nm.group(1).strip() if nm else '','cart':addcart}
with ThreadPoolExecutor(6) as ex: res=[r for r in ex.map(one,urls) if r]
json.dump(res,open('old/products.json','w'),ensure_ascii=False)
print(len(res), sum(1 for r in res if r.get('err')))
