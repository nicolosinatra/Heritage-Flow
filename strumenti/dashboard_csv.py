# CSV della dashboard "Indici Heritage Motor Valley" (artifact Claude) da dati/casi.json.
# Uso: python3 strumenti/dashboard_csv.py dati/casi.json <cartella di uscita>
# Scrive indici.csv e voci.csv; controlla che i punteggi delle voci coincidano con punteggi_voci.
import json, csv, re, sys
casi = json.load(open(sys.argv[1]))["casi"]
out = sys.argv[2]
# nomi brevi, profilo ed etichetta dalla versione precedente (stesso ordine)
VECCHI = [("Stamperia Marchi","Bottega artigiana storica","Stamperia"),("Museo Stanguellini","Collezione privata","Stanguellini"),("Tecnostoria","Archivio accademico","Tecnostoria"),("Museo Ferrari","Museo corporate","Ferrari"),("Museo Ducati","Museo corporate","Ducati"),("Dallara Academy","Polo formativo corporate","Dallara"),("Collezione Maserati Panini","Collezione privata","Panini"),("MAICC Imola","Museo pubblico multimediale","MAICC"),("Collezione Bandini","Collezione privata","Bandini"),("Museo Baracca","Museo civico","Baracca"),("Museo Lamborghini","Museo corporate","Lamborghini")]
ID = ["stamperia-marchi","museo-stanguellini","tecnostoria","museo-ferrari","museo-ducati","dallara-academy","collezione-maserati-umberto-panini","museo-multimediale-autodromo-di-imola-checco-costa-maicc","collezione-auto-bandini","museo-francesco-baracca","museo-automobili-lamborghini"]
byid = {c["id"]: c for c in casi}
assert set(ID) == set(byid), set(byid) ^ set(ID)
K = ["digitale","esperienza","accessibilita","ecosistema","utenti"]
with open(f"{out}/indici.csv","w",newline="") as f:
    w = csv.writer(f)
    w.writerow(["caso","profilo",*K,"media","potenziale",*[f"pot_{k}" for k in K],"comune","etichetta","lon","lat"])
    for i,(nome,prof,et) in zip(ID,VECCHI):
        c = byid[i]
        w.writerow([nome,prof,*[c[f"indice_{k}"] for k in K],c["indice_media"],c["potenziale_valorizzazione"],*[c[f"potenziale_{k}"] for k in K],c["comune"],et,round(c["lon"],4),round(c["lat"],4)])
V = dict(
 valorizzazione=["mostre e curatela","archivi digitali","musealizzazione","gamification","contenuti social","digitalizzazione","tutela e conservazione","workshop","esperienze immersive","itinerari","storytelling territoriale"],
 fruizione=["realtà aumentata","realtà virtuale","realtà mista","installazione","inst. interattiva","podcast","open air","workshop","visita guidata","audio guida","web app","mobile app","esp. digitale","esp. fisica","esp. phygital"],
 impatto=["preservazione","divulgazione","digitalizzazione","inclusione","sostenibilità","sviluppo sociale","innovazione","partecipazione","educazione","accessibilità","turismo","scalabilità","personalizzazione"],
 fruitori=["cittadini","turisti","visitatori occasionali","visitatori abitudinari","specialisti","amatori","studenti","famiglie","gruppi educativi"],
 eta=["Bambini: 0-10","Adolescenti: 11-17","Giovani adulti: 18-34","Adulti: 35-64","Senior: 65+"],
 tecnologie=["Nessuna","App e audioguide","siti web","QR code e NFC","Chatbot e assistenti virtuali","Realtà aumentata","Realtà virtuale","Realtà mista","Beacon Bluetooth","Generative AI","Sensori e Tracking","Proiezioni immersive e mapping","Audio immersivi / spazializzati","Scansione 3D e fotogrammetria","Real-time rendering","Interfacce touch","Interfacce tangibili","Interfacce gestuali","Feedback aptici"],
 design=["Exhibition Design","Experience Design","Interaction Design","UX/UI Design","Game Design","Service Design","Social Design","Spatial Design","Graphic Design","Product Design","Sustainable Design","Fashion Design","Interior design","Information design","Strategic and Systems design"],
 accessibilita=["assente","motoria","cognitiva","sensoriale","linguistica","economica","geografica","digitale"],
 comunicazione=["sito web","portali di promozione turistica","segnaletica e cartellonistica","social media","brochure e flyer","gadget","Newspaper article","Community","Spot / Advertising","Newsletter"],
 patrimoni=["Patrimonio museale","Patrimonio naturalistico","Patrimonio archeologico","Patrimonio architettonico","Patrimonio letterario","Patrimonio industriale","Patrimonio artigianale","Patrimonio artistico","Patrimonio paesaggistico","Patrimonio urbano","Patrimonio dissonante","Patrimonio tangibile/materiale","Patrimonio intangibile/immateriale","Patrimonio digitale","Patrimonio digitalizzato","Patrimonio manufatturiero"],
 trasporti=["auto/moto","bus","treni","bicicletta","car sharing","bike sharing"],
 servizi=["servizi igienici","servizi di ristorazione","aree di sosta - sedute","accesso alla rete","wifi","punto vendita - bookshop","sale polivalenti","servizi multilingua","maggiore accessibilità","altro ..."],
)
# indice, voce, etichetta, campo, tipo, soglia, vocabolario, escluse, incluse
DEF = [
 ("digitale","accessibilita_digitale","Accessibilità digitale","forma_patrimonio","scala",None,None,None,None),
 ("digitale","tecnologie","Tecnologie digitali","tecnologie_digitali","opzioni",5,"tecnologie",r"^(siti web|Nessuna)$",None),
 ("digitale","fruizione_digitale","Fruizione digitale","tipo_fruizione","opzioni",4,"fruizione",None,r"^(realtà aumentata|realtà virtuale|realtà mista|inst\. interattiva|podcast|audio guida|web app|mobile app|esp\. digitale|esp\. phygital)$"),
 ("digitale","valorizzazione_digitale","Valorizzazione digitale","forme_valorizzazione_attuali","opzioni",4,"valorizzazione",None,r"^(archivi digitali|digitalizzazione|contenuti social|esperienze immersive|gamification)$"),
 ("esperienza","valorizzazione","Forme di valorizzazione","forme_valorizzazione_attuali","opzioni",6,"valorizzazione",None,None),
 ("esperienza","fruizione","Tipi di fruizione","tipo_fruizione","opzioni",6,"fruizione",None,None),
 ("esperienza","design","Discipline del design","discipline_design","opzioni",6,"design",None,None),
 ("esperienza","impatto","Impatto e obiettivi","impatto_obiettivi","opzioni",7,"impatto",None,None),
 ("accessibilita","forme_accessibilita","Forme di accessibilità","accessibilita","opzioni",7,"accessibilita",r"^assente$",None),
 ("accessibilita","trasporti","Mezzi di trasporto","mezzi_trasporto","opzioni",6,"trasporti",None,None),
 ("accessibilita","servizi","Servizi generali","servizi_generali","opzioni",7,"servizi",r"^altro",None),
 ("accessibilita","apertura","Ampiezza orari","ampiezza_orari","scala",None,None,None,None),
 ("accessibilita","periodi","Periodi di apertura","periodi_apertura","scala",None,None,None,None),
 ("ecosistema","siti","Connessioni con enti locali e istituzioni","connessioni_siti","righe",6,None,None,None),
 ("ecosistema","stakeholder","Connessioni con stakeholder","connessioni_stakeholder","righe",6,None,None,None),
 ("ecosistema","patrimoni_collegati","Patrimoni collegati","connessioni_altri_patrimoni","opzioni",4,"patrimoni",None,None),
 ("ecosistema","eventi","Eventi collaterali","eventi_collaterali","righe",5,None,None,None),
 ("ecosistema","area","Area d'influenza","area_influenza","scala",None,None,None,None),
 ("utenti","fruitori","Tipologie di fruitori","fruitore_attuale","opzioni",7,"fruitori",None,None),
 ("utenti","eta","Fasce di età","fasce_eta_fruitore","opzioni",5,"eta",None,None),
 ("utenti","comunicazione","Comunicazione e promozione","sistema_comunicazione","opzioni",8,"comunicazione",None,None),
 ("utenti","monitoraggio","Monitoraggio visitatori","monitoraggio_visitatori","scala",None,None,None,None),
]
def lista(v):
    if v is None or v == "": return []
    return [x for x in (v if isinstance(v,list) else [v]) if str(x).strip() not in ("","-")]
def ok(o, esc, inc):
    if esc and re.search(esc, o, re.I): return False
    if inc and not re.search(inc, o, re.I): return False
    return True
righe = []; diff = []
for ind,voce,et,campo,tipo,soglia,voc,esc,inc in DEF:
    if tipo == "opzioni":
        opts = [o for o in V[voc] if ok(o,esc,inc)]
        extra = sorted({o for i in ID for o in lista(byid[i].get(campo)) if ok(o,esc,inc) and o not in opts})
        opts += extra
    for i,(nome,_,_) in zip(ID,VECCHI):
        c = byid[i]; ref = c["punteggi_voci"][ind][et]
        if tipo == "opzioni":
            sel = set(lista(c.get(campo)))
            n = sum(o in sel for o in opts)
            for o in opts: righe.append([nome,ind,voce,"matrice",o,int(o in sel),""])
            calc = round(min(n/soglia,1)*100,1)
        elif tipo == "righe":
            n = len(lista(c.get(campo)))
            righe.append([nome,ind,voce,"valore","",n,""])
            calc = round(min(n/soglia,1)*100,1)
        else:
            t = c.get(campo); t = ", ".join(t) if isinstance(t,list) else (t or ""); t = t.replace("|", ", ") or "Dato mancante"
            righe.append([nome,ind,voce,"valore",t,round(ref/100,2) if ref%100 else int(ref//100),""])
            calc = ref
        if abs(calc-ref) > 0.15: diff.append((nome,voce,calc,ref))
with open(f"{out}/voci.csv","w",newline="") as f:
    w = csv.writer(f); w.writerow(["caso","indice","voce","tipo","opzione","valore","nota"]); w.writerows(righe)
print(len(righe), "righe voci; differenze dallo script:", diff)
