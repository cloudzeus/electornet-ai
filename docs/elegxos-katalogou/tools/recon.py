import json,re,sys
from collections import Counter
d=json.load(open(sys.argv[1])); oldl=json.load(open('old/products.json'))
old={o['mtrl']:o for o in oldl if o['mtrl'].isdigit()}
NONSALE={'2','9','55','90','91','99','1000'}
it={i['mtrl']:i for i in d['items']}
pit={p['erpCode']:p for p in d['prods'] if p['kind']=='item'}
pset={p['setSpcs']:p for p in d['prods'] if p['setSpcs']}
brand={str(b['s1Id']):b['name'] for b in d['brands'] if b.get('s1Id') is not None}
cats={c['id']:c for c in d['cats']}
wc={(w['level'],w['s1Id'],w.get('parentS1Id')):w['name'] for w in d['wcats']}
wc1={w['s1Id']:w['name'] for w in d['wcats'] if w['level']==1}
def path(cid):
  out=[]
  while cid and cid in cats: out.append(cats[cid]['name']); cid=cats[cid]['parentId']
  return ' › '.join(reversed(out))
SHOP='https://euronics.dgsoft.gr/proion/'
def listed(p): return bool(p) and p['source'] in('softone','import','softone-set') and p['active'] and p['publishReady'] and p['soldAlone'] and (p['price'] or 0)>0 and p['_count']['media']>0
def instock(p): return (p['availState'] in ('in-stock','low')) or (p['availState'] is None and p['stock']>0)
def newlabel(p):
  if p['availLabel']: return p['availLabel']
  return 'Άμεσα διαθέσιμο' if p['stock']>0 else ('Διαθέσιμο κατόπιν παραγγελίας' if (p['price'] or 0)>0 else 'Διαθεσιμότητα στο κατάστημα')
def reasons(i,p):
  r=[]
  if i['missing']: r.append('Δεν υπάρχει πια στο SoftOne')
  if not i['active']: r.append('Ανενεργό στο SoftOne')
  if i['webExcluded']: r.append('«Εξαίρεση Web» στο SoftOne')
  if not p: r.append('Δεν έγινε προϊόν (λείπει κατασκευαστής/κατηγορία)'); return r
  if not (i['eshopPrice'] or 0)>0: r.append('Χωρίς «Τιμή Web» (NUM04)')
  if p['_count']['media']==0: r.append('Χωρίς φωτογραφία')
  if not p['soldAlone']: r.append('Πωλείται μόνο ως σετ' + (' (ρύθμιση «όχι»)' if p['soldAloneMode']=='no' else ' (κύριο είδος σετ εξαρτημάτων)'))
  if not p['publishReady']: r.append('Έλεγχος πληρότητας: '+', '.join(p['publishMissing']))
  if not r and not p['active']: r.append('Ανενεργό στο eshop')
  return r
setsOfMain={}
for s in d['sets']: setsOfMain.setdefault(s['mtrl'],[]).append(s)
rows=[]
for i in sorted(d['items'],key=lambda x:x['mtrl']):
  m=i['mtrl']; p=pit.get(str(m)); o=old.get(str(m)); w={k:v for k,v in (i['stockByWh'] or {}).items() if v>0}
  web = i['active'] and not i['missing'] and not i['webExcluded']
  vis=listed(p)
  vsets=[pset[s['spcs']] for s in setsOfMain.get(m,[]) if listed(pset.get(s['spcs']))]
  shown = vis or bool(vsets)
  shownp = p if vis else (vsets[0] if vsets else None)
  nl = newlabel(shownp) if shownp else ''
  nin = instock(shownp) if shownp else False
  import unicodedata
  pl=lambda t: ''.join(ch for ch in unicodedata.normalize('NFD',t) if unicodedata.category(ch)!='Mn').lower().strip()
  oin = bool(o) and (pl(o['avail']).startswith('αμεσα') or pl(o['avail'])=='διαθεσιμο')
  nin = bool(shownp) and (pl(nl).startswith('αμεσα') or pl(nl)=='διαθεσιμο' or (nin and not shownp['availLabel']))
  if shown and o: st = 'OK' if nin==oin else ('Διαφορά διαθεσιμότητας')
  elif shown and not o: st='Μόνο στο νέο eshop'
  elif o and not shown: st='Μόνο στο παλιό eshop'
  else: st='Σε κανένα' 
  if st=='OK' and o and shownp and o['price'] and shownp['price'] and abs(o['price']-shownp['price'])>0.01: st='Διαφορά τιμής'
  rows.append({
   'MTRL':m,'Κωδικός':i['code'],'Όνομα SoftOne':i['name'],'Barcode':i['barcode'] or '','Κατασκευαστής':brand.get(str(i['manufacturerS1Id']),'') ,
   'Ενεργό SoftOne':'Ναι' if i['active'] and not i['missing'] else 'Όχι','Εξαίρεση Web':'Ναι' if i['webExcluded'] else 'Όχι',
   'Για web (SoftOne)':'Ναι' if web else 'Όχι','Web κατηγορία':wc1.get(i['webCat1'],'') ,
   'Τιμή Web':i['eshopPrice'],'Απόθεμα πωλήσιμο':i['stockCentral'] or 0,'Απόθεμα κεντρικής (1+10)':sum(w.get(k,0) for k in('1','10')),
   'Απόθεμα ανά αποθήκη':', '.join(f'{k}:{v:g}' for k,v in sorted(w.items(),key=lambda x:int(x[0]))),'Φράση διαθεσιμότητας (CCCAVAIL)':i['availText'] or '',
   'Νέο eshop: εμφανίζεται':'Ναι' if shown else 'Όχι','Νέο: ως':('προϊόν' if vis else '')+(' + ' if vis and vsets else '')+(f'σετ ({len(vsets)})' if vsets else ''),
   'Νέο: διαθεσιμότητα':nl,'Νέο: τιμή':shownp['price'] if shownp else None,'Νέο: κατηγορία':path(p['categoryId']) if p else '',
   'Νέο: γιατί δεν εμφανίζεται':'' if shown else '; '.join(reasons(i,p)),'Νέο: σύνδεσμος':(SHOP+shownp['slug']) if shownp else '',
   'Παλιό eshop: εμφανίζεται':'Ναι' if o else 'Όχι','Παλιό: διαθεσιμότητα':o['avail'] if o else '','Παλιό: τιμή':o['price'] if o else None,'Παλιό: σύνδεσμος':o['url'] if o else '',
   'Αποτέλεσμα':st,
  })
sets=[]
for s in d['sets']:
  p=pset.get(s['spcs']); mi=it.get(s['mtrl']); o=old.get(str(s['mtrl']))
  gift=bool(re.search('δ[ωώ]ρ',s['name'],re.I))
  others=[l for l in s['lines'] if l['mtrl']!=s['mtrl']]
  r=[]
  if not s['active']: r.append('Ανενεργό σετ στο SoftOne')
  if s['finalDate'] and s['finalDate'][:10] < '2026-11-21': r.append('Έληξε (FINALDATE)')
  if not mi: r.append('Κύριο είδος εκτός καταλόγου')
  else:
    if mi['webExcluded']: r.append('Κύριο είδος με «Εξαίρεση Web»')
    if not mi['active'] or mi['missing']: r.append('Κύριο είδος ανενεργό')
    if not (mi['eshopPrice'] or 0)>0: r.append('Κύριο χωρίς Τιμή Web')
  if p and p['active'] and p['_count']['media']==0: r.append('Χωρίς φωτογραφία')
  if gift and not r: r.append('«Δώρο» στο όνομα: φαίνεται μόνο το σκέτο είδος (όπως στο υφιστάμενο)')
  sets.append({'SPCS':s['spcs'],'Κωδικός σετ':s['code'],'Όνομα σετ (SoftOne)':s['name'],'Είδος':'με δώρο' if gift else 'εξαρτήματα / συνδυασμός',
   'Κύριο MTRL':s['mtrl'],'Κύριο είδος':mi['name'] if mi else '','Εξαίρεση Web κυρίου':('Ναι' if mi and mi['webExcluded'] else 'Όχι'),
   'Μέλη':' + '.join(f"{l['code'] or l['mtrl']} ×{l['qty']:g} ({l['stockCentral']:g} τεμ.)" for l in s['lines']),
   'Ενεργό σετ SoftOne':'Ναι' if s['active'] else 'Όχι','Από':(s['fromDate'] or '')[:10],'Έως':(s['finalDate'] or '')[:10],
   'Νέο eshop: εμφανίζεται':'Ναι' if listed(p) else 'Όχι','Νέο: γιατί όχι':'' if listed(p) else '; '.join(r) or 'Χωρίς τιμή/φωτογραφία',
   'Νέο: διαθεσιμότητα':newlabel(p) if p and listed(p) else '','Νέο: τιμή':p['price'] if p else None,'Νέο: σύνδεσμος':(SHOP+p['slug']) if p and listed(p) else '',
   'Παλιό eshop: σελίδα κυρίου':(o['name'] if o else ''),'Παλιό: διαθεσιμότητα':o['avail'] if o else ''})
notmirror=[o for o in oldl if not o['mtrl'].isdigit() or int(o['mtrl']) not in it]
json.dump({'rows':rows,'sets':sets,'oldonly':notmirror},open(sys.argv[2],'w'),ensure_ascii=False)
c=Counter(r['Αποτέλεσμα'] for r in rows); print(c)
w=[r for r in rows if r['Για web (SoftOne)']=='Ναι']; print('web',len(w),Counter(r['Αποτέλεσμα'] for r in w))
print('reasons web-not-shown',Counter(x for r in w if r['Νέο eshop: εμφανίζεται']=='Όχι' for x in r['Νέο: γιατί δεν εμφανίζεται'].split('; ')))
print('shown not web',sum(1 for r in rows if r['Νέο eshop: εμφανίζεται']=='Ναι' and r['Για web (SoftOne)']=='Όχι'))
print('old only reasons',Counter(x for r in rows if r['Αποτέλεσμα']=='Μόνο στο παλιό eshop' for x in r['Νέο: γιατί δεν εμφανίζεται'].split('; ')))
print('new only web?',Counter(r['Για web (SoftOne)'] for r in rows if r['Αποτέλεσμα']=='Μόνο στο νέο eshop'))
print('sets shown',sum(s['Νέο eshop: εμφανίζεται']=='Ναι' for s in sets), Counter(s['Είδος'] for s in sets if s['Νέο eshop: εμφανίζεται']=='Ναι'))
print('not in mirror', len(notmirror))
