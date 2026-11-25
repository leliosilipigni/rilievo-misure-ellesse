/* Rilievo Misure — web app installabile per iPhone e iPad.
   Tutti i dati restano sul dispositivo (IndexedDB). Nessun server. */
'use strict';
(() => {

/* ================= Utilità ================= */
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const clamp01 = v => Math.min(1, Math.max(0, v));
const oggi = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtData = d => { if (!d) return ''; const [y, m, g] = d.split('-'); return `${g}/${m}/${y}`; };
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); let a = o; for (const k of ks) a = a[k] ??= {}; a[last] = v; };
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Immagine non leggibile')); i.src = src; });

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400);
}

const IC = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a7.6 7.6 0 000-3l2-1.5-2-3.4-2.3 1a7.6 7.6 0 00-2.6-1.5L14 2.5h-4l-.5 2.6a7.6 7.6 0 00-2.6 1.5l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 000 3l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 002.6 1.5l.5 2.6h4l.5-2.6a7.6 7.6 0 002.6-1.5l2.3 1 2-3.4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/></svg>',
  print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V3h10v5M7 17H4v-7a2 2 0 012-2h12a2 2 0 012 2v7h-3M7 14h10v7H7z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  logo: '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#1f4fd8"/><g fill="none" stroke="#fff" stroke-linecap="round"><rect x="27" y="17" width="46" height="50" stroke-width="5"/><path d="M50 17v50M27 80h46M27 75v10M73 75v10" stroke-width="2.6"/></g></svg>',
  win: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-linecap="round"><rect x="24" y="12" width="52" height="58" stroke-width="4"/><path d="M50 12v58M24 84h52M24 79v10M76 79v10" stroke-width="2.4"/></svg>'
};

/* ================= Archivio locale (IndexedDB) ================= */
const DB = (() => {
  let dbp;
  const open = () => dbp ??= new Promise((res, rej) => {
    const rq = indexedDB.open('rilievo-misure', 1);
    rq.onupgradeneeded = () => {
      const d = rq.result;
      d.createObjectStore('rilievi', { keyPath: 'id' });
      d.createObjectStore('foto', { keyPath: 'id' }).createIndex('rilievoId', 'rilievoId');
      d.createObjectStore('kv');
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  const tx = async (store, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const rq = fn(t.objectStore(store));
      t.oncomplete = () => res(rq ? rq.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    get: (s, k) => tx(s, 'readonly', o => o.get(k)),
    all: s => tx(s, 'readonly', o => o.getAll()),
    put: (s, v, k) => tx(s, 'readwrite', o => (k === undefined ? o.put(v) : o.put(v, k))),
    del: (s, k) => tx(s, 'readwrite', o => o.delete(k)),
    byIndex: (s, i, k) => tx(s, 'readonly', o => o.index(i).getAll(k))
  };
})();

/* ================= Catalogo dei campi ================= */
const num = (k, label, o = {}) => ({ k, label, t: 'num', unit: 'mm', ...o });
const txt = (k, label, o = {}) => ({ k, label, t: 'txt', ...o });
const sel = (k, label, opts, o = {}) => ({ k, label, t: 'sel', opts, ...o });
const seg = (k, label, opts, o = {}) => ({ k, label, t: 'seg', opts, ...o });
const chk = (k, label, o = {}) => ({ k, label, t: 'chk', ...o });
const conCass = c => c.cassonetto && c.cassonetto !== 'Assente';
const CASS = ['Assente', 'Da mantenere', 'Da sostituire', 'Nuovo'];

const gSerramento = pf => [
  { titolo: 'Intervento', campi: [
    seg('intervento', 'Tipo di posa', ['Nuova posa', 'Sostituzione con smuratura', 'Sostituzione su telaio esistente']),
    seg('rif', 'Misure riferite a', ['Luce architettonica', 'Foro muro grezzo', 'Telaio esistente']),
    num('tollSx', 'Tolleranza lato sinistro (mm)'),
    num('tollDx', 'Tolleranza lato destro (mm)'),
    num('tollSup', 'Tolleranza lato superiore (mm)')
  ] },
  { titolo: 'Misure del foro', misure: true, campi: [num('d1', 'Diagonale 1'), num('d2', 'Diagonale 2')] },
  { titolo: 'Vano murario', campi: [
    num('spMuro', 'Spessore muro'),
    num('mazzInt', 'Mazzetta interna'),
    num('mazzEst', 'Mazzetta esterna'),
    pf ? seg('soglia', 'Soglia', ['Standard', 'Ribassata', 'A filo pavimento']) : num('hDav', 'Altezza davanzale da pavimento'),
    seg('battuta', 'Battuta', ['Senza battuta', 'Con battuta']),
    num('battutaMm', 'Profondità battuta', { showIf: c => c.battuta === 'Con battuta' })
  ] },
  { titolo: 'Serramento', campi: [
    sel('apertura', 'Tipo di apertura', pf
      ? ['Battente', 'Anta-ribalta', 'Scorrevole', 'Alzante scorrevole', 'Scorrevole a ribalta', 'Fisso']
      : ['Battente', 'Anta-ribalta', 'Vasistas', 'Scorrevole', 'Bilico', 'Fisso']),
    seg('ante', 'Numero ante', ['1', '2', '3', '4']),
    seg('mano', 'Lato cerniere anta principale (vista interna)', ['Sinistra', 'Destra'], { showIf: c => !['Fisso', 'Vasistas', 'Bilico'].includes(c.apertura) }),
    sel('materiale', 'Materiale', ['PVC', 'Alluminio', 'Alluminio taglio termico', 'Legno', 'Legno-alluminio']),
    txt('colInt', 'Colore interno'),
    txt('colEst', 'Colore esterno'),
    sel('vetro', 'Vetro', ['Doppio vetro', 'Triplo vetro', 'Stratificato di sicurezza', 'Satinato / opaco', 'Acustico']),
    txt('ferramenta', 'Maniglia e ferramenta')
  ] },
  { titolo: 'Cassonetto e accessori', campi: [
    seg('cassonetto', 'Cassonetto', CASS),
    num('cassL', 'Cassonetto: larghezza', { showIf: conCass }),
    num('cassH', 'Cassonetto: altezza', { showIf: conCass }),
    num('cassP', 'Cassonetto: profondità', { showIf: conCass }),
    sel('oscur', 'Oscurante abbinato', ['Nessuno', 'Tapparella', 'Persiana', 'Scuro', 'Frangisole']),
    chk('zanz', 'Zanzariera'),
    chk('motore', 'Predisposizione motorizzazione')
  ] }
];
const MANO_PORTA = ['Spingere a sinistra', 'Spingere a destra', 'Tirare a sinistra', 'Tirare a destra'];
const MANO_SPINTA = ['Sinistra a spingere', 'Destra a spingere'];
const PARETI = ['Muratura', 'Calcestruzzo', 'Cartongesso', 'Pannello sandwich'];
const dueAnte = c => c.ante === '2';
const conOblo = c => c.nOblo && c.nOblo !== '0';

/* Porte tecniche Kora (Basic verniciata, Lam in laminato) */
const gKora = lam => [
  { titolo: 'Intervento', campi: [
    seg('intervento', 'Tipo di posa', ['Nuova posa', 'Sostituzione']),
    seg('rif', 'Misure riferite a', ['Foro muro', 'Luce netta di passaggio', 'Telaio esistente']),
    num('tollSx', 'Tolleranza lato sinistro (mm)'),
    num('tollDx', 'Tolleranza lato destro (mm)'),
    num('tollSup', 'Tolleranza lato superiore (mm)')
  ] },
  { titolo: 'Misure del vano', misure: true, campi: [num('antaPrinc', 'Larghezza anta principale', { showIf: dueAnte })] },
  { titolo: 'Parete', campi: [
    sel('parete', 'Tipo di parete', PARETI),
    num('spMuro', 'Spessore parete finita'),
    seg('pavimento', 'Pavimento', ['Finito', 'Da posare']),
    num('quotaPav', 'Spessore pavimento da posare', { showIf: c => c.pavimento === 'Da posare' })
  ] },
  { titolo: 'Porta', campi: [
    seg('apertura', 'Tipo di apertura', ['Battente', 'Scorrevole']),
    seg('ante', 'Numero ante', ['1', '2']),
    seg('mano', 'Senso di apertura (vista dal lato a spingere)', MANO_SPINTA),
    txt('finitura', lam ? 'Laminato anta (codice / colore)' : 'Finitura anta (colore RAL)'),
    txt('telaio', 'Telaio (tipo e colore)'),
    num('hSer', 'Altezza maniglia / serratura (Hser)'),
    sel('serratura', 'Serratura', ['Patent (chiave normale)', 'Cilindro Yale', 'Libero / occupato (bagno)', 'Antipanico', 'Senza serratura']),
    txt('maniglia', 'Maniglia')
  ] },
  { titolo: 'Oblò e accessori', campi: [
    seg('nOblo', 'Oblò / visive', ['0', '1', '2']),
    txt('obloTipo', 'Oblò: forma e misura', { showIf: conOblo }),
    chk('chiudiporta', 'Chiudiporta'),
    chk('griglia', 'Griglia di aerazione'),
    chk('paracolpi', 'Fascia paracolpi / battibarella'),
    chk('sogliaMobile', 'Soglia mobile paraspifferi')
  ] }
];
const isTapp = c => !c.tipo || c.tipo === 'Tapparella avvolgibile';

/* Scorrevoli: stesso schema del serramento, piu' i campi propri dello scorrimento. */
const gScorrevole = alzante => {
  const g = gSerramento(true).slice();
  const i = g.findIndex(x => x.titolo === 'Serramento');
  g.splice(i + 1, 0, { titolo: 'Scorrimento', campi: [
    seg('nAnte', 'Numero ante scorrevoli', ['2', '3', '4']),
    seg('scorr', 'Senso di scorrimento', ['Verso sinistra', 'Verso destra']),
    seg('antaFissa', 'Anta fissa', ['Nessuna', 'Sinistra', 'Destra']),
    seg('binari', 'Binari', ['2 binari', '3 binari']),
    seg('carrelli', 'Carrelli', ['Standard', 'Rinforzati', 'A scomparsa']),
    seg('sogliaTipo', 'Tipo di soglia', ['Standard', 'Ribassata', 'A filo pavimento', 'Con scarico acqua']),
    chk('zanzInt', 'Zanzariera integrata'),
    txt('noteScorr', 'Note sullo scorrimento')
  ] });
  if (alzante) g[i + 1].campi.push(seg('movimento', 'Movimento', ['Alzante scorrevole', 'Scorrevole a ribalta']));
  return g;
};
const CAT = {
  finestra: { nome: 'Finestra', sigla: 'F', desc: 'Battente, anta-ribalta, scorrevole, fissa', gruppi: gSerramento(false) },
  portafinestra: { nome: 'Portafinestra', sigla: 'PF', desc: 'Balcone, alzante scorrevole', gruppi: gSerramento(true) },
  scorrevole: { nome: 'Scorrevole', sigla: 'S', desc: 'Finestra o portafinestra scorrevole', gruppi: gScorrevole(false) },
  alzante: { nome: 'Alzante scorrevole', sigla: 'AS', desc: 'Alzante scorrevole, scorrevole a ribalta', gruppi: gScorrevole(true) },
  porta: { nome: 'Porta interna', sigla: 'P', desc: 'Battente, scorrevole, filomuro', gruppi: [
    { titolo: 'Intervento', campi: [
      seg('intervento', 'Tipo di posa', ['Nuova posa', 'Sostituzione']),
      seg('rif', 'Misure riferite a', ['Luce netta di passaggio', 'Foro muro', 'Controtelaio esistente']),
      num('tollSx', 'Tolleranza lato sinistro (mm)'),
      num('tollDx', 'Tolleranza lato destro (mm)'),
      num('tollSup', 'Tolleranza lato superiore (mm)')
    ] },
    { titolo: 'Misure del vano', misure: true, campi: [] },
    { titolo: 'Vano murario', campi: [
      num('spMuro', 'Spessore muro finito'),
      seg('pavimento', 'Pavimento', ['Finito', 'Da posare']),
      num('quotaPav', 'Spessore pavimento da posare', { showIf: c => c.pavimento === 'Da posare' })
    ] },
    { titolo: 'Porta', campi: [
      sel('apertura', 'Tipo di apertura', ['Battente', 'Filomuro battente', 'Scorrevole interno muro', 'Scorrevole esterno muro', 'A libro', 'Rototraslante']),
      seg('ante', 'Numero ante', ['1', '2']),
      seg('mano', 'Senso di apertura (visto da chi entra)', MANO_PORTA, { showIf: c => !/Scorrevole/.test(c.apertura || '') }),
      seg('controtelaio', 'Controtelaio', ['Esistente', 'Da fornire']),
      txt('modello', 'Modello'),
      txt('finitura', 'Finitura / colore'),
      seg('anta', 'Anta', ['Cieca', 'Con vetro']),
      sel('serratura', 'Serratura', ['Patent (chiave normale)', 'Yale (cilindro)', 'Magnetica', 'Nottolino libero/occupato', 'Senza serratura']),
      txt('ferramenta', 'Maniglia e ferramenta')
    ] }
  ] },
  blindata: { nome: 'Porta blindata', sigla: 'PB', desc: 'Ingresso di sicurezza', gruppi: [
    { titolo: 'Intervento', campi: [
      seg('intervento', 'Tipo di posa', ['Nuova posa', 'Sostituzione']),
      seg('rif', 'Misure riferite a', ['Luce netta di passaggio', 'Foro muro', 'Controtelaio esistente']),
      num('tollSx', 'Tolleranza lato sinistro (mm)'),
      num('tollDx', 'Tolleranza lato destro (mm)'),
      num('tollSup', 'Tolleranza lato superiore (mm)')
    ] },
    { titolo: 'Misure del vano', misure: true, campi: [] },
    { titolo: 'Vano murario', campi: [
      num('spMuro', 'Spessore muro'),
      seg('posiz', 'Posizione', ['Interno (vano scala)', 'Esterno esposto'])
    ] },
    { titolo: 'Porta', campi: [
      seg('ante', 'Ante', ['1', '2']),
      seg('mano', 'Senso di apertura (visto da chi entra)', MANO_PORTA),
      sel('classe', 'Classe antieffrazione', ['Classe 3', 'Classe 4', 'Classe 5']),
      seg('controtelaio', 'Controtelaio', ['Esistente', 'Da fornire']),
      txt('rivInt', 'Rivestimento interno'),
      txt('rivEst', 'Rivestimento esterno'),
      sel('serratura', 'Serratura', ['Cilindro europeo', 'Doppia mappa', 'Doppia mappa + cilindro', 'Elettronica / motorizzata']),
      chk('spioncino', 'Spioncino'),
      chk('limitatore', 'Limitatore di apertura'),
      chk('sogliaMobile', 'Soglia mobile paraspifferi')
    ] }
  ] },
  koraBasic: { nome: 'Kora Basic', sigla: 'KB', desc: 'Porta tecnica per interni, verniciata', vista: 'Vista dal lato a spingere', gruppi: gKora(false) },
  koraLam: { nome: 'Kora Lam', sigla: 'KL', desc: 'Porta tecnica per interni, in laminato', vista: 'Vista dal lato a spingere', gruppi: gKora(true) },
  elite: { nome: 'Elite tagliafuoco', sigla: 'TF', desc: 'Porta tagliafuoco EI 60 / EI 120', vista: 'Vista dal lato a spingere', gruppi: [
    { titolo: 'Intervento', campi: [
      seg('intervento', 'Tipo di posa', ['Nuova posa', 'Sostituzione']),
      seg('rif', 'Misure riferite a', ['Foro muro', 'Luce netta di passaggio', 'Telaio esistente']),
      num('tollSx', 'Tolleranza lato sinistro (mm)'),
      num('tollDx', 'Tolleranza lato destro (mm)'),
      num('tollSup', 'Tolleranza lato superiore (mm)'),
      seg('impiego', 'Impiego', ['Per interni', 'Per esterni (CE)'])
    ] },
    { titolo: 'Misure del foro muro', misure: true, campi: [num('antaPrinc', 'Larghezza anta principale', { showIf: dueAnte })] },
    { titolo: 'Parete e fissaggio', campi: [
      sel('parete', 'Tipo di parete', PARETI),
      num('spMuro', 'Spessore parete'),
      seg('fissaggio', 'Fissaggio del telaio', ['Kit tasselli', 'Kit cartongesso', 'Zanche a murare']),
      seg('pavimento', 'Pavimento', ['Finito', 'Da posare'])
    ] },
    { titolo: 'Porta', campi: [
      seg('classe', 'Resistenza al fuoco', ['EI 60', 'EI 120']),
      seg('ante', 'Numero ante', ['1', '2']),
      seg('mano', 'Senso di apertura (vista dal lato a spingere)', MANO_SPINTA),
      num('hSer', 'Altezza serratura (Hser)'),
      txt('colore', 'Colore RAL'),
      seg('finitura', 'Finitura', ['Goffrato', 'Liscio']),
      seg('cerniere', 'Cerniere per anta', ['2', '3'])
    ] },
    { titolo: 'Oblò', campi: [
      seg('nOblo', 'Numero oblò', ['0', '1', '2']),
      sel('obloTipo', 'Tipo di oblò', ['Rettangolare 300 × 400', 'Circolare', 'Altra misura (indicare nelle note)'], { showIf: conOblo })
    ] },
    { titolo: 'Accessori', campi: [
      seg('antipanico', 'Maniglione antipanico', ['Nessuno', 'Anta principale', 'Entrambe le ante']),
      sel('serratura', 'Serratura', ['Standard con maniglie', 'Antipanico', 'Elettrica antipanico 12 V', 'Elettrica Yale 12 V']),
      seg('magneti', 'Elettromagneti di ritenuta', ['0', '1', '2']),
      seg('rivelazione', 'Impianto rivelazione incendi', ['Presente', 'Da predisporre'], { showIf: c => c.magneti && c.magneti !== '0' }),
      chk('selettore', 'Selettore di chiusura', { showIf: dueAnte }),
      chk('chiudiporta', 'Chiudiporta aereo'),
      chk('soglia', 'Soglia paraspifferi')
    ] }
  ] },
  automatica: { nome: 'Porta automatica', sigla: 'PA', desc: 'Scorrevole, battente, ermetica, via di fuga', gruppi: [
    { titolo: 'Tipologia', campi: [
      sel('tipo', 'Tipo di porta', ['Scorrevole 1 anta mobile', 'Scorrevole 2 ante mobili', 'Scorrevole telescopica', 'Scorrevole a sfondamento (via di fuga)', 'Scorrevole ermetica (ospedaliera)', 'Battente 1 anta', 'Battente 2 ante', 'Girevole']),
      seg('intervento', 'Tipo di intervento', ['Nuova posa', 'Sostituzione', 'Automazione di porta esistente']),
      seg('uso', 'Posizione', ['Interna', 'Esterna']),
      num('tollSx', 'Tolleranza lato sinistro (mm)'),
      num('tollDx', 'Tolleranza lato destro (mm)'),
      num('tollSup', 'Tolleranza lato superiore (mm)')
    ] },
    { titolo: 'Misure del vano', misure: true, campi: [
      num('lpu', 'Passaggio utile richiesto'),
      num('hSopra', 'Spazio sopra il vano (architrave-soffitto)'),
      num('latoSx', 'Spazio laterale sinistro'),
      num('latoDx', 'Spazio laterale destro')
    ] },
    { titolo: 'Struttura e montaggio', campi: [
      sel('supporto', 'Supporto di fissaggio', ['Muratura', 'Calcestruzzo', 'Struttura metallica', 'Cartongesso (da rinforzare)', 'Vetrata / facciata continua']),
      seg('montaggio', 'Montaggio automazione', ['In luce', 'A parete sopra il vano']),
      seg('mano', 'Lato di apertura (vista interna)', ['Sinistra', 'Destra'], { showIf: c => !/2 ante|telescopica|sfondamento|Girevole/.test(c.tipo || '') }),
      seg('pavimento', 'Pavimento', ['Finito', 'Da posare'])
    ] },
    { titolo: 'Ante', campi: [
      sel('anteTipo', 'Tipo di ante', ['Vetro con profili in alluminio', 'Tutto vetro', 'Cieca / pannellata', 'Ermetica', 'Ante esistenti da automatizzare']),
      txt('colore', 'Colore profili (RAL / anodizzato)'),
      sel('vetro', 'Vetro', ['Stratificato di sicurezza', 'Vetrocamera', 'Satinato / opaco']),
      seg('fissi', 'Ante fisse laterali', ['0', '1', '2']),
      chk('sopraluce', 'Sopraluce')
    ] },
    { titolo: 'Impianto e sicurezze', campi: [
      seg('alim', 'Alimentazione 230 V', ['Presente', 'Da predisporre']),
      num('distAlim', 'Distanza del punto di alimentazione', { unit: 'm' }),
      sel('traffico', 'Intensità di passaggio', ['Bassa', 'Media', 'Intensa']),
      chk('radar', 'Sensori di apertura e sicurezza (EN 16005)'),
      chk('pulsante', 'Pulsante a gomito / a sfioramento'),
      chk('selettore', 'Selettore di funzioni'),
      chk('elettroblocco', 'Elettroblocco'),
      chk('batteria', 'Batteria di emergenza'),
      chk('viaFuga', 'Porta su via di fuga'),
      chk('accessi', 'Predisposizione controllo accessi'),
      chk('antincendio', 'Collegamento a impianto antincendio')
    ] }
  ] },
  oscurante: { nome: 'Oscurante', sigla: 'O', desc: 'Tapparella, persiana, scuro, frangisole', gruppi: [
    { titolo: 'Tipologia', campi: [
      sel('tipo', 'Tipo di oscurante', ['Tapparella avvolgibile', 'Persiana', 'Scuro', 'Frangisole', 'Veneziana esterna']),
      seg('intervento', 'Tipo di posa', ['Nuova posa', 'Sostituzione'])
    ] },
    { titolo: 'Misure', misure: true, campi: [] },
    { titolo: 'Caratteristiche', campi: [
      sel('materiale', 'Materiale', ['PVC', 'Alluminio coibentato', 'Alluminio estruso', 'Acciaio', 'Legno']),
      txt('colore', 'Colore'),
      seg('ante', 'Numero ante', ['1', '2', '3', '4'], { showIf: c => ['Persiana', 'Scuro'].includes(c.tipo) })
    ] },
    { titolo: 'Manovra', campi: [
      seg('manovra', 'Manovra', ['Cinghia', 'Arganello', 'Motore', 'Manuale']),
      seg('latoCmd', 'Lato comando (vista interna)', ['Sinistra', 'Destra']),
      sel('comando', 'Comando motore', ['Pulsante a parete', 'Radiocomando', 'Domotica / app'], { showIf: c => c.manovra === 'Motore' }),
      seg('alim', 'Alimentazione 230 V', ['Presente', 'Da predisporre'], { showIf: c => c.manovra === 'Motore' })
    ] },
    { titolo: 'Cassonetto e guide', showIf: isTapp, campi: [
      seg('cassonetto', 'Cassonetto', CASS),
      num('cassL', 'Cassonetto: larghezza', { showIf: conCass }),
      num('cassH', 'Cassonetto: altezza', { showIf: conCass }),
      num('cassP', 'Cassonetto: profondità', { showIf: conCass }),
      seg('ispezione', 'Ispezione', ['Frontale', 'Da sotto'], { showIf: conCass }),
      seg('guide', 'Guide', ['Esistenti', 'Da sostituire', 'Nuove']),
      num('rullo', 'Diametro rullo')
    ] }
  ] },
  zanzariera: { nome: 'Zanzariera', sigla: 'Z', desc: 'Avvolgibile, plissé, a pannello', gruppi: [
    { titolo: 'Tipologia', campi: [
      sel('tipo', 'Tipo di zanzariera', ['Avvolgibile verticale', 'Avvolgibile laterale', 'Plissé', 'Pannello fisso', 'Battente', 'Scorrevole']),
      seg('install', 'Installazione', ['In luce', 'A parete (sovrapposta)'])
    ] },
    { titolo: 'Misure', misure: true, campi: [] },
    { titolo: 'Caratteristiche', campi: [
      num('spazio', 'Profondità disponibile per cassonetto e guide'),
      seg('latoCmd', 'Lato comando / cassonetto', ['Sinistra', 'Destra']),
      txt('colore', 'Colore'),
      sel('rete', 'Rete', ['Standard', 'Antipolline', 'Antigraffio (pet)', 'Oscurante'])
    ] }
  ] }
};
const AMBIENTI = ['Cucina', 'Soggiorno', 'Camera matrimoniale', 'Camera', 'Cameretta', 'Bagno', 'Studio', 'Ingresso', 'Corridoio', 'Ripostiglio', 'Lavanderia', 'Vano scala', 'Garage', 'Taverna', 'Mansarda'];

function misuraUtile(c) {
  const min = ks => { const v = ks.map(k => c[k]).filter(x => typeof x === 'number' && x > 0); return v.length ? Math.min(...v) : null; };
  const spread = ks => { const v = ks.map(k => c[k]).filter(x => typeof x === 'number' && x > 0); return v.length > 1 ? Math.max(...v) - Math.min(...v) : 0; };
  return { L: min(['l1', 'l2', 'l3']), H: min(['h1', 'h2', 'h3']), dL: spread(['l1', 'l2', 'l3']), dH: spread(['h1', 'h2', 'h3']), dD: spread(['d1', 'd2']) };
}
/* Tolleranze di posa, una per lato, modificabili in app.
   LARGHEZZA: misura d'ordine = utile - (tolleranza sinistro + tolleranza destro)
   ALTEZZA:   misura d'ordine = utile - tolleranza superiore */
const TOLL_DEF = 10;   // tolleranza di partenza, in mm, per ognuno dei tre lati
const tollPosa = c => {
  const v = k => (typeof c[k] === 'number' && c[k] >= 0) ? c[k] : null;
  return { sx: v('tollSx') ?? TOLL_DEF, dx: v('tollDx') ?? TOLL_DEF, sup: v('tollSup') ?? TOLL_DEF };
};
function misuraOrdine(c) {
  const { L, H } = misuraUtile(c), t = tollPosa(c);
  return { L: L ? L - (t.sx + t.dx) : null, H: H ? H - t.sup : null, toll: t };
}
const ripartizione = c => { const { L } = misuraUtile(c); return c.ante === '2' && L && c.antaPrinc > 0 && c.antaPrinc < L ? `${c.antaPrinc} + ${L - c.antaPrinc}` : ''; };
const tipologia = p => { const c = p.campi || {}; const d = c.apertura || c.tipo; return CAT[p.cat].nome + (d ? ' · ' + d : ''); };
const misTxt = p => { const { L, H } = misuraUtile(p.campi || {}); return L || H ? `${L ?? '—'} × ${H ?? '—'} mm` : 'misure da rilevare'; };

/* Righe (etichetta, valore) dei soli campi compilati: usate nel PDF */
function righeCampi(p) {
  const cat = CAT[p.cat], c = p.campi || {}, out = [];
  const tre = ks => ks.map(k => c[k] ?? '-').join(' / ') + ' mm';
  if (['l1', 'l2', 'l3'].some(k => c[k] != null)) out.push(['Larghezze alto / centro / basso', tre(['l1', 'l2', 'l3'])]);
  if (['h1', 'h2', 'h3'].some(k => c[k] != null)) out.push(['Altezze sx / centro / dx', tre(['h1', 'h2', 'h3'])]);
  const { L, H } = misuraUtile(c);
  if (L || H) out.push(['MISURA UTILE L × H', `${L ?? '-'} × ${H ?? '-'} mm`, true]);
  const od = misuraOrdine(c);
  if (od.L || od.H) out.push(['MISURA D\'ORDINE L × H', `${od.L ?? '-'} × ${od.H ?? '-'} mm  (larghezza -${od.toll.sx + od.toll.dx} mm [${od.toll.sx}+${od.toll.dx}], altezza -${od.toll.sup} mm)`, true]);
  const rip = ripartizione(c);
  if (rip) out.push(['Ripartizione ante', rip + ' mm']);
  const fs = misuraUtile(c).dD;
  if (fs > 5) out.push(['Fuori squadro', `${fs} mm tra le diagonali`]);
  for (const g of cat.gruppi) {
    if (g.showIf && !g.showIf(c)) continue;
    for (const f of g.campi) {
      if (f.showIf && !f.showIf(c)) continue;
      const v = c[f.k];
      if (v == null || v === '' || v === false) continue;
      out.push([f.label, f.t === 'num' ? `${v} ${f.unit}` : f.t === 'chk' ? 'Sì' : String(v)]);
    }
  }
  return out;
}

/* ================= Schema del serramento (primitive condivise tra SVG e PDF) ================= */
const SCH = 92;    // lato del riquadro logico della miniatura
const DIS_W = 128; // larghezza logica del disegno quotato
/* modo: assente = miniatura con L e H; 'ico' = sola sagoma; 'full' = disegno quotato,
   con ogni misura riportata accanto al pezzo a cui si riferisce */
function schema(p, modo) {
  const full = modo === 'full';
  const c = p.campi || {}, it = [];
  const val = k => (typeof c[k] === 'number' && c[k] > 0 ? c[k] : null);
  const { L, H } = misuraUtile(c);
  const porta = ['porta', 'blindata', 'portafinestra', 'koraBasic', 'koraLam', 'elite'].includes(p.cat);
  let a = L && H ? L / H : (porta ? 0.45 : 0.9);
  a = Math.min(2.2, Math.max(0.4, a));
  const B = full ? 84 : 68; let fw, fh;
  if (a >= 1) { fw = B; fh = B / a; } else { fh = B; fw = B * a; }
  const cass = full && conCass(c) && (p.cat !== 'oscurante' || isTapp(c));
  const sopra = full && p.cat === 'automatica' && val('hSopra');
  const mt = Math.max(12 + (cass ? 10 : 0), sopra ? 20 : 0);
  const fx = (full ? 22 : 6) + (B - fw) / 2, fy = full ? mt : 6 + (B - fh) / 2;
  const conSer = full && val('hSer') && H;
  const hf = conSer ? Math.min(0.8, Math.max(0.2, c.hSer / H)) : 0.5; // altezza maniglia in proporzione
  let serQ = null;
  const R = (x, y, w, h, o = {}) => it.push({ t: 'r', x, y, w, h, lw: 0.4, ...o });
  const Ln = (x1, y1, x2, y2, o = {}) => it.push({ t: 'l', x1, y1, x2, y2, lw: 0.3, ...o });
  const Tx = (x, y, s, o = {}) => it.push({ t: 't', x, y, s, size: 5, ...o });

  R(fx, fy, fw, fh, { lw: 1.1 });
  const auto = p.cat === 'automatica';
  const n = auto ? (/2 ante|telescopica|sfondamento/.test(c.tipo || '') ? 2 : 1) : Math.max(1, parseInt(c.ante, 10) || 1);
  const mano = /inistra/.test(c.mano || '') ? 'L' : /estra/.test(c.mano || '') ? 'R' : null;
  const lato = i => n === 1 ? mano : n === 2 ? (i ? 'R' : 'L') : n === 3 ? (i === 0 ? 'L' : i === 2 ? 'R' : mano) : (i < 2 ? 'L' : 'R');
  const pannelli = (k, ins = 2.2) => {
    let ws = Array(k).fill(fw / k);
    if (k === 2 && L && c.antaPrinc > 0 && c.antaPrinc < L) { // ante disuguali: la principale sta dal lato del senso di apertura
      const f = Math.min(0.8, Math.max(0.2, c.antaPrinc / L));
      ws = mano === 'R' ? [fw * (1 - f), fw * f] : [fw * f, fw * (1 - f)];
    }
    let x = fx;
    return ws.map((w, i) => { const q = { i, x: x + ins, y: fy + ins, w: w - 2 * ins, h: fh - 2 * ins }; x += w; return q; });
  };
  const battente = (q, s) => {
    if (!s) return;
    const hx = s === 'L' ? q.x : q.x + q.w, ox = s === 'L' ? q.x + q.w : q.x;
    Ln(ox, q.y, hx, q.y + q.h / 2); Ln(ox, q.y + q.h, hx, q.y + q.h / 2);
    const hh = Math.min(4, q.h * 0.12);
    R(hx - 0.9, q.y + q.h * 0.14, 1.8, hh, { fill: true }); R(hx - 0.9, q.y + q.h * 0.86 - hh, 1.8, hh, { fill: true });
    R(s === 'L' ? ox - 3 : ox + 1.2, q.y + q.h * (1 - hf) - 3, 1.8, 6, { fill: true });
  };
  const ribalta = q => { Ln(q.x, q.y, q.x + q.w / 2, q.y + q.h, { dash: true }); Ln(q.x + q.w, q.y, q.x + q.w / 2, q.y + q.h, { dash: true }); };
  const freccia = (q, dx) => {
    const y = q.y + q.h / 2, x1 = q.x + q.w * 0.22, x2 = q.x + q.w * 0.78, tip = dx ? x2 : x1, k = dx ? -1 : 1;
    Ln(x1, y, x2, y, { lw: 0.5 }); Ln(tip, y, tip + k * 3.5, y - 2.5, { lw: 0.5 }); Ln(tip, y, tip + k * 3.5, y + 2.5, { lw: 0.5 });
  };
  const lamelle = q => { for (let y = q.y + 3.5; y < q.y + q.h - 1; y += 3.5) Ln(q.x + 1, y, q.x + q.w - 1, y, { lw: 0.2 }); };

  if (p.cat === 'oscurante') {
    if (['Persiana', 'Scuro'].includes(c.tipo)) {
      for (const q of pannelli(n)) {
        R(q.x, q.y, q.w, q.h);
        if (c.tipo === 'Persiana') lamelle(q);
        const s = n === 1 ? 'L' : q.i < n / 2 ? 'L' : 'R', hx = s === 'L' ? q.x : q.x + q.w, hh = Math.min(4, q.h * 0.12);
        R(hx - 0.9, q.y + q.h * 0.14, 1.8, hh, { fill: true }); R(hx - 0.9, q.y + q.h * 0.86 - hh, 1.8, hh, { fill: true });
      }
    } else lamelle({ x: fx, y: fy, w: fw, h: fh });
  } else if (p.cat === 'zanzariera') {
    for (let x = fx + 4; x < fx + fw - 0.5; x += 4) Ln(x, fy, x, fy + fh, { lw: 0.15 });
    for (let y = fy + 4; y < fy + fh - 0.5; y += 4) Ln(fx, y, fx + fw, y, { lw: 0.15 });
  } else {
    let ap = c.apertura || '';
    if (auto) ap = /Battente/.test(c.tipo || '') ? 'Battente' : /Girevole/.test(c.tipo || '') || !c.tipo ? 'Nessuna' : 'Scorrevole';
    else if (p.cat === 'elite') ap = 'Battente';
    const nOblo = parseInt(c.nOblo, 10) || 0, princ = mano === 'R' ? n - 1 : 0;
    for (const q of pannelli(n)) {
      R(q.x, q.y, q.w, q.h);
      if (nOblo > 1 || (nOblo === 1 && q.i === princ)) { const w = Math.min(q.w * 0.4, 7); R(q.x + (q.w - w) / 2, q.y + q.h * 0.2, w, w * 1.33, { lw: 0.5 }); }
      if (ap === 'Nessuna') continue;
      if (auto && ap === 'Scorrevole') freccia(q, n === 1 ? mano === 'R' : q.i % 2 === 1);
      else if (/correvole/.test(ap) && !/ribalta/.test(ap)) freccia(q, n === 1 ? mano !== 'R' : q.i % 2 === 0);
      else if (ap === 'Fisso') Tx(q.x + q.w / 2, q.y + q.h / 2 + 1.5, 'FISSO', { size: 4, anchor: 'm' });
      else if (ap === 'Vasistas') ribalta(q);
      else if (ap === 'Bilico') Ln(q.x, q.y + q.h / 2, q.x + q.w, q.y + q.h / 2, { dash: true });
      else if (ap === 'A libro') Ln(q.x + q.w / 2, q.y, q.x + q.w / 2, q.y + q.h, { dash: true });
      else if (ap || mano) {
        battente(q, lato(q.i));
        if (conSer && q.i === princ && lato(q.i)) serQ = { q, s: lato(q.i) };
        if (/ribalta/.test(ap)) ribalta(q);
      }
    }
  }
  if (modo === 'ico') { it.W = it.H = 80; return it; }
  if (!full) { // miniatura: solo misura utile
    const qy = fy + fh + 7, qx = fx + fw + 7;
    Ln(fx, qy, fx + fw, qy); Ln(fx, qy - 2, fx, qy + 2); Ln(fx + fw, qy - 2, fx + fw, qy + 2);
    Tx(fx + fw / 2, qy + 6.5, 'L ' + (L ?? '—'), { bold: true });
    Ln(qx, fy, qx, fy + fh); Ln(qx - 2, fy, qx + 2, fy); Ln(qx - 2, fy + fh, qx + 2, fy + fh);
    Tx(qx + 6.5, fy + fh / 2, 'H ' + (H ?? '—'), { bold: true, rot: true });
    it.W = it.H = SCH; return it;
  }

  /* ---- Disegno quotato ---- */
  const x2 = fx + fw, y2 = fy + fh;
  const chip = (x, y, s, o) => { // etichetta su fondino, centrata sul punto (per le quote interne)
    const size = o.size || 4, w = String(s).length * size * 0.57 + 1.6, h = size * 1.25;
    if (o.rot) R(x - h / 2, y - w / 2, h, w, { fill: 'bg' }); else R(x - w / 2, y - h / 2, w, h, { fill: 'bg' });
    Tx(o.rot ? x + size * 0.36 : x, o.rot ? y : y + size * 0.36, s, { size, c: 'q', bold: o.bold, rot: o.rot });
  };
  const tick = (x, y) => Ln(x - 1, y + 1, x + 1, y - 1, { c: 'q', lw: 0.45 });
  const qH = (xa, xb, y, s, o = {}) => { // quota orizzontale: esterna (testo sopra la linea) o interna (tratteggiata)
    Ln(xa, y, xb, y, { c: 'q', lw: 0.25, dash: o.in });
    if (!o.in) { Ln(xa, y - 1.8, xa, y + 1.8, { c: 'q', lw: 0.2 }); Ln(xb, y - 1.8, xb, y + 1.8, { c: 'q', lw: 0.2 }); }
    tick(xa, y); tick(xb, y);
    if (o.in) chip(xa + (xb - xa) * (o.at ?? 0.5), y, s, o);
    else Tx((xa + xb) / 2, y - 1.4, s, { size: o.size || 4, c: 'q', bold: o.bold });
  };
  const qV = (x, ya, yb, s, o = {}) => { // quota verticale: testo a sinistra della linea
    Ln(x, ya, x, yb, { c: 'q', lw: 0.25, dash: o.in });
    if (!o.in) { Ln(x - 1.8, ya, x + 1.8, ya, { c: 'q', lw: 0.2 }); Ln(x - 1.8, yb, x + 1.8, yb, { c: 'q', lw: 0.2 }); }
    tick(x, ya); tick(x, yb);
    if (o.in) chip(x, ya + (yb - ya) * (o.at ?? 0.5), s, { ...o, rot: true });
    else Tx(x - 1.4, (ya + yb) / 2, s, { size: o.size || 4, c: 'q', bold: o.bold, rot: true });
  };

  if (cass) { // cassonetto sopra il serramento, con L × H × P
    R(fx - 3, fy - 10, fw + 6, 9, { fill: 'f', lw: 0.45 });
    const d = ['cassL', 'cassH', 'cassP'].map(val), ok = d.some(Boolean);
    Tx(fx + fw / 2, fy - 4.3, ok ? 'CASS. ' + d.map(v => v ?? '—').join(' × ') : 'CASSONETTO', { size: 3.2, bold: true, c: ok ? 'q' : undefined });
  }
  if (sopra) { Ln(fx - 12, fy - 16, x2 + 12, fy - 16, { lw: 0.7 }); qV(x2 + 8, fy - 16, fy, String(c.hSopra), { size: 3.4 }); }

  // Larghezze: in alto, al centro, in basso
  if (val('l1')) qH(fx, x2, fy - (cass ? 14 : 4), String(c.l1), { bold: c.l1 === L });
  if (val('l2')) qH(fx, x2, fy + fh * 0.42, String(c.l2), { in: true, at: 0.3, bold: c.l2 === L });
  let yb = y2 + 8;
  if (val('l3') || !L) qH(fx, x2, yb, val('l3') ? String(c.l3) : 'L —', { bold: !!L && c.l3 === L });
  if (val('latoSx')) qH(fx - 14, fx, yb, String(c.latoSx), { size: 3.4 });
  if (val('latoDx')) qH(x2, x2 + 14, yb, String(c.latoDx), { size: 3.4 });
  if (ripartizione(c)) { // larghezza delle due ante
    yb += 9;
    const f = Math.min(0.8, Math.max(0.2, c.antaPrinc / L)), xm = fx + fw * (mano === 'R' ? 1 - f : f);
    const [sa, sb] = mano === 'R' ? [L - c.antaPrinc, c.antaPrinc] : [c.antaPrinc, L - c.antaPrinc];
    qH(fx, xm, yb, String(sa), { size: 3.6 }); qH(xm, x2, yb, String(sb), { size: 3.6 });
  }

  // Altezze: a sinistra, al centro, a destra
  if (val('h1')) qV(fx - 5, fy, y2, String(c.h1), { bold: c.h1 === H });
  if (val('h2')) qV(fx + fw / 2 + (n % 2 ? 0 : 3.5), fy, y2, String(c.h2), { in: true, at: serQ ? 0.2 : 0.74, bold: c.h2 === H });
  if (val('h3') || !H) qV(x2 + 8, fy, y2, val('h3') ? String(c.h3) : 'H —', { bold: !!H && c.h3 === H });

  // Pavimento e altezza del davanzale
  if (porta || auto) Ln(fx - 12, y2, x2 + 12, y2, { lw: 0.8 });
  else if (val('hDav')) {
    const yf = yb + 7;
    Ln(fx - 12, yf, x2 + 12, yf, { lw: 0.8 });
    for (let x = fx - 10; x < x2 + 9; x += 5) Ln(x, yf + 2.4, x + 2.4, yf, { lw: 0.2 });
    qV(x2 + 8, y2, yf, String(c.hDav), { size: 3.4 });
    yb = yf + 2;
  }
  // Altezza maniglia / serratura
  if (serQ) { const { q, s } = serQ; qV(s === 'L' ? q.x + q.w - 7 : q.x + 7, q.y + q.h * (1 - hf), y2, String(c.hSer), { in: true, size: 3.4 }); }
  let bottom = yb + 4;

  // Sezione orizzontale: spessore del muro e mazzette
  if (val('spMuro')) {
    const yp = bottom + 8, T = 16, bw = 12, ser = ['finestra', 'portafinestra'].includes(p.cat);
    Tx(fx + fw / 2, yp - 2.6, 'SEZIONE ORIZZONTALE', { size: 2.7 });
    R(fx - bw, yp, bw, T, { fill: 'f', lw: 0.4 }); R(x2, yp, bw, T, { fill: 'f', lw: 0.4 });
    let by = yp + (T - 2.4) / 2;
    if (ser && (val('mazzEst') || val('mazzInt'))) {
      const f = val('mazzEst') ? c.mazzEst / c.spMuro : 1 - c.mazzInt / c.spMuro;
      by = Math.min(yp + T - 7.4, Math.max(yp + 5, yp + f * T - 1.2));
    }
    R(fx, by, fw, 2.4, { fill: true });
    qV(fx - bw - 3.5, yp, yp + T, String(c.spMuro), { size: 3.6 });
    if (ser) {
      Tx(fx + fw / 2, by - 1.3, val('mazzEst') ? 'est. ' + c.mazzEst : 'esterno', { size: 3, c: val('mazzEst') ? 'q' : undefined });
      Tx(fx + fw / 2, by + 5.6, val('mazzInt') ? 'int. ' + c.mazzInt : 'interno', { size: 3, c: val('mazzInt') ? 'q' : undefined });
    }
    bottom = yp + T + 3;
  }
  it.W = DIS_W; it.H = bottom;
  return it;
}
function schemaSvg(p, modo) {
  const it = schema(p, modo), n = v => v.toFixed(2), col = o => (o.c === 'q' ? 'var(--quota)' : 'currentColor');
  let s = `<svg class="sch${modo === 'full' ? ' full' : ''}" viewBox="0 0 ${it.W} ${n(it.H)}" role="img" aria-label="Disegno ${esc(p.sigla)}">`;
  for (const o of it) {
    if (o.t === 'r') {
      const pieno = o.fill === true || o.fill === 'bg';
      s += `<rect x="${n(o.x)}" y="${n(o.y)}" width="${n(Math.max(0, o.w))}" height="${n(Math.max(0, o.h))}" fill="${o.fill === true ? col(o) : o.fill === 'bg' ? 'var(--paper)' : o.fill === 'f' ? 'var(--muro)' : 'none'}" stroke="${col(o)}" stroke-width="${pieno ? 0 : o.lw}"/>`;
    } else if (o.t === 'l') s += `<line x1="${n(o.x1)}" y1="${n(o.y1)}" x2="${n(o.x2)}" y2="${n(o.y2)}" stroke="${col(o)}" stroke-width="${o.lw}"${o.dash ? ' stroke-dasharray="1.6 1.4"' : ''}/>`;
    else s += `<text x="${n(o.x)}" y="${n(o.y)}" font-size="${o.size}" text-anchor="middle" fill="${col(o)}"${o.bold ? ' font-weight="700"' : ''}${o.rot ? ` transform="rotate(-90 ${n(o.x)} ${n(o.y)})"` : ''}>${esc(o.s)}</text>`;
  }
  return s + '</svg>';
}
/* Campi d'esempio per le icone delle tipologie */
const ICO = {
  finestra: { ante: '2', apertura: 'Battente' },
  portafinestra: { ante: '2', apertura: 'Battente', l1: 1300, h1: 2300 },
  porta: { ante: '1', apertura: 'Battente', mano: 'Spingere a sinistra' },
  blindata: { ante: '1', mano: 'Spingere a destra' },
  koraBasic: { ante: '1', apertura: 'Battente', mano: 'Sinistra a spingere' },
  koraLam: { ante: '1', apertura: 'Battente', mano: 'Destra a spingere', nOblo: '1' },
  elite: { ante: '2', mano: 'Sinistra a spingere', nOblo: '2', l1: 1300, h1: 2150 },
  automatica: { tipo: 'Scorrevole 2 ante mobili', l1: 1900, h1: 2300 },
  oscurante: { tipo: 'Tapparella avvolgibile' },
  zanzariera: {}
};

/* ================= Finestre di dialogo ================= */
function sheet(html, cls = '') {
  const ov = el(`<div class="ov ${cls}"><div class="sheet">${html}</div></div>`);
  ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
  document.body.append(ov);
  return ov;
}
function conferma(msg, ok = 'Conferma', pericolo = false) {
  return new Promise(res => {
    const ov = sheet(`<h3>${esc(msg)}</h3><div class="row"><button class="btn" data-no>Annulla</button><button class="btn ${pericolo ? 'danger' : 'primary'}" data-si>${esc(ok)}</button></div>`);
    ov.addEventListener('click', e => {
      if (e.target.closest('[data-si]')) { ov.remove(); res(true); }
      else if (e.target === ov || e.target.closest('[data-no]')) { ov.remove(); res(false); }
    });
  });
}
function chiedi(titolo, o = {}) {
  return new Promise(res => {
    const ov = el(`<div class="ov top"><form class="sheet"><h3>${esc(titolo)}</h3>
      <input type="text" inputmode="${o.inputmode || 'text'}" value="${esc(o.value || '')}" placeholder="${esc(o.placeholder || '')}" autocomplete="off">
      <div class="row"><button type="button" class="btn" data-no>Annulla</button><button class="btn primary">OK</button></div></form></div>`);
    document.body.append(ov);
    const i = $('input', ov); i.focus();
    const fine = v => { ov.remove(); res(v); };
    $('form', ov).onsubmit = e => { e.preventDefault(); fine(i.value.trim() || null); };
    $('[data-no]', ov).onclick = () => fine(null);
  });
}

/* ================= Stato ================= */
let S = {};           // impostazioni del rivenditore
let cur = null;       // rilievo aperto
let curFoto = [];     // foto del rilievo aperto
let saveT = null;

const scheduleSave = () => { clearTimeout(saveT); saveT = setTimeout(flush, 400); };
async function flush() {
  clearTimeout(saveT); saveT = null;
  if (!cur) return;
  cur.modificato = Date.now();
  try { await DB.put('rilievi', cur); } catch (e) { toast('Salvataggio non riuscito: ' + e.message); }
}
const saveSettings = () => DB.put('kv', S, 'settings');

async function nuovoRilievo(extra = {}) {
  const tutti = await DB.all('rilievi');
  const anno = new Date().getFullYear();
  const prog = Math.max(0, ...tutti.map(r => { const m = /^(\d{4})-(\d+)$/.exec(r.numero || ''); return m && +m[1] === anno ? +m[2] : 0; })) + 1;
  const r = {
    id: uid(), numero: `${anno}-${String(prog).padStart(3, '0')}`, data: oggi(), stato: 'bozza',
    cliente: {}, cantiere: {}, tecnico: S.tecnico || '', note: '', posizioni: [], firma: null,
    creato: Date.now(), modificato: Date.now(), ...extra
  };
  await DB.put('rilievi', r);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return r;
}
function nuovaPosizione(r, cat, base) {
  const sg = CAT[cat].sigla;
  const n = Math.max(0, ...r.posizioni.filter(p => p.cat === cat).map(p => parseInt(String(p.sigla).replace(/\D/g, ''), 10) || 0)) + 1;
  const p = { id: uid(), cat, sigla: sg + n, ambiente: base ? base.ambiente : '', qta: 1, campi: base ? JSON.parse(JSON.stringify(base.campi)) : {}, note: base ? base.note : '' };
  r.posizioni.push(p);
  return p;
}
async function eliminaRilievo(id) {
  for (const f of await DB.byIndex('foto', 'rilievoId', id)) await DB.del('foto', f.id);
  await DB.del('rilievi', id);
}

/* ================= Foto e annotazioni ================= */
async function fileToJpeg(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return { img: cv.toDataURL('image/jpeg', 0.82), w: cv.width, h: cv.height };
  } finally { URL.revokeObjectURL(url); }
}
function drawAnnots(ctx, W, H, list) {
  const u = Math.max(W, H) / 100;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const tratto = (pts, col) => {
    for (const [w, c] of [[u * 0.95, 'rgba(0,0,0,.55)'], [u * 0.5, col]]) {
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  };
  const punta = (x, y, ang, col) => {
    const s = u * 2.6;
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = u * 0.2; ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - s * Math.cos(ang - 0.42), y - s * Math.sin(ang - 0.42));
    ctx.lineTo(x - s * Math.cos(ang + 0.42), y - s * Math.sin(ang + 0.42));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  const etichetta = (s, x, y, col) => {
    if (!s) return;
    const fs = u * 3.4;
    ctx.font = `700 ${fs}px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
    const w = ctx.measureText(s).width + fs * 0.8, h = fs * 1.5;
    const bx = Math.min(W - w - 2, Math.max(2, x - w / 2)), by = Math.min(H - h - 2, Math.max(2, y - h / 2));
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = u * 0.2;
    ctx.beginPath(); ctx.rect(bx, by, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ['#ffd60a', '#ffffff'].includes(col) ? '#111' : '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, bx + w / 2, by + h / 2 + fs * 0.05);
  };
  for (const a of list) {
    const pts = a.p.map(([x, y]) => [x * W, y * H]);
    if (a.t === 'testo') { etichetta(a.s, pts[0][0], pts[0][1], a.c); continue; }
    tratto(pts, a.c);
    if (a.t === 'penna') continue;
    const [p0, p1] = [pts[0], pts[pts.length - 1]];
    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    punta(p1[0], p1[1], ang, a.c);
    if (a.t === 'quota') { punta(p0[0], p0[1], ang + Math.PI, a.c); etichetta(a.s, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, a.c); }
  }
}
async function renderFoto(f, max) {
  const img = await loadImg(f.base);
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
  const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, cv.width, cv.height);
  drawAnnots(ctx, cv.width, cv.height, f.annots || []);
  return cv;
}
async function salvaFoto(f) {
  f.thumb = (await renderFoto(f, 420)).toDataURL('image/jpeg', 0.72);
  await DB.put('foto', f);
}

const COLORI = ['#ff3b30', '#ffd60a', '#ffffff', '#0a84ff'];
const STRUMENTI = [['quota', 'Quota', 'Trascina da un estremo all’altro, poi scrivi la misura'], ['freccia', 'Freccia', 'Trascina verso il punto da indicare'], ['testo', 'Testo', 'Tocca dove inserire la nota'], ['penna', 'Penna', 'Disegna a mano libera']];
function editorFoto(f) {
  return new Promise(async done => {
    const img = await loadImg(f.base);
    let annots = JSON.parse(JSON.stringify(f.annots || [])), tool = 'quota', color = COLORI[0], draft = null, busy = false;
    const ov = el(`<div class="ed">
      <div class="ed-top"><button data-a="chiudi">Chiudi</button><button data-a="elimina">Elimina foto</button><button class="go" data-a="salva">Salva</button></div>
      <div class="ed-stage"><canvas></canvas></div>
      <div class="ed-bot">
        ${STRUMENTI.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}
        <span class="sep"></span>
        ${COLORI.map(c => `<button class="col" data-c="${c}" style="background:${c}" aria-label="Colore"></button>`).join('')}
        <span class="sep"></span><button data-a="annulla">Annulla</button>
        <div class="tip"></div>
      </div></div>`);
    document.body.append(ov);
    const cv = $('canvas', ov), ctx = cv.getContext('2d'), stage = $('.ed-stage', ov);
    const draw = () => { ctx.drawImage(img, 0, 0, cv.width, cv.height); drawAnnots(ctx, cv.width, cv.height, draft ? [...annots, draft] : annots); };
    const fit = () => {
      const b = stage.getBoundingClientRect(), s = Math.min((b.width - 8) / img.naturalWidth, (b.height - 8) / img.naturalHeight);
      const w = Math.max(50, img.naturalWidth * s), h = Math.max(50, img.naturalHeight * s), dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); draw();
    };
    const ui = () => {
      ov.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tool));
      ov.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === color));
      $('.tip', ov).textContent = STRUMENTI.find(s => s[0] === tool)[2];
    };
    const pt = e => { const r = cv.getBoundingClientRect(); return [clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)]; };
    const chiudi = v => { window.removeEventListener('resize', fit); ov.remove(); done(v); };

    cv.addEventListener('pointerdown', async e => {
      if (busy) return;
      e.preventDefault();
      if (tool === 'testo') {
        const p = pt(e); busy = true;
        const s = await chiedi('Testo della nota'); busy = false;
        if (s) { annots.push({ t: 'testo', c: color, p: [p], s }); draw(); }
        return;
      }
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      draft = { t: tool, c: color, p: [pt(e), pt(e)] };
    });
    cv.addEventListener('pointermove', e => {
      if (!draft) return;
      if (draft.t === 'penna') draft.p.push(pt(e)); else draft.p[1] = pt(e);
      draw();
    });
    const fineTratto = async () => {
      if (!draft) return;
      const d = draft; draft = null;
      const [a, b] = [d.p[0], d.p[d.p.length - 1]];
      const corto = d.t !== 'penna' && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.03;
      if (!corto) {
        if (d.t === 'quota') {
          busy = true; const s = await chiedi('Misura (mm)', { inputmode: 'decimal', placeholder: 'es. 1200' }); busy = false;
          if (s) { d.s = s; annots.push(d); }
        } else annots.push(d);
      }
      draw();
    };
    cv.addEventListener('pointerup', fineTratto);
    cv.addEventListener('pointercancel', () => { draft = null; draw(); });

    ov.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { tool = b.dataset.t; ui(); }
      else if (b.dataset.c) { color = b.dataset.c; ui(); }
      else if (b.dataset.a === 'annulla') { annots.pop(); draw(); }
      else if (b.dataset.a === 'chiudi') chiudi(null);
      else if (b.dataset.a === 'salva') { f.annots = annots; await salvaFoto(f); chiudi('salvata'); }
      else if (b.dataset.a === 'elimina') { if (await conferma('Eliminare questa foto?', 'Elimina', true)) { await DB.del('foto', f.id); chiudi('eliminata'); } }
    });
    window.addEventListener('resize', fit);
    ui(); fit();
  });
}

/* ================= Firma ================= */
function padFirma() {
  return new Promise(done => {
    const ov = el(`<div class="ed firma">
      <div class="ed-top"><button data-a="chiudi">Annulla</button><b>Firma del cliente</b><button class="go" data-a="ok">Conferma</button></div>
      <div class="ed-stage"><canvas></canvas></div>
      <div class="ed-bot"><button data-a="pulisci">Cancella e rifai</button><div class="tip">Firmare con il dito o con Apple Pencil nel riquadro bianco</div></div></div>`);
    document.body.append(ov);
    const cv = $('canvas', ov), ctx = cv.getContext('2d'), b = $('.ed-stage', ov).getBoundingClientRect();
    const w = Math.max(200, Math.min(b.width - 16, 900)), h = Math.max(120, Math.min(b.height - 16, w * 0.5)), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    let vuota = true, giu = false;
    const pulisci = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); vuota = true; };
    const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    pulisci();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} giu = true; const [x, y] = pt(e); ctx.strokeStyle = '#10182b'; ctx.lineWidth = 2.4 * dpr; ctx.beginPath(); ctx.moveTo(x, y); });
    cv.addEventListener('pointermove', e => { if (!giu) return; const [x, y] = pt(e); ctx.lineTo(x, y); ctx.stroke(); vuota = false; });
    const su = () => { giu = false; };
    cv.addEventListener('pointerup', su); cv.addEventListener('pointercancel', su);
    ov.addEventListener('click', e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'pulisci') pulisci();
      else if (a === 'chiudi') { ov.remove(); done(null); }
      else if (a === 'ok') {
        if (vuota) { toast('Manca la firma'); return; }
        const out = { img: cv.toDataURL('image/jpeg', 0.9), w: cv.width, h: cv.height, data: oggi() };
        ov.remove(); done(out);
      }
    });
  });
}

/* ================= PDF ================= */
const pdfSafe = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
  .replace(/€/g, 'EUR').replace(/…/g, '...').replace(/[^\x00-\xFF]/g, '?');

async function buildPdf(r, fotos, st) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const PW = 210, PH = 297, M = 14, CW = PW - 2 * M, BOT = PH - 16;
  const INK = [22, 32, 43], MUTE = [105, 114, 125], ACC = [31, 79, 216], LINE = [200, 205, 212], FILL = [234, 238, 245], QUOTA = [200, 62, 20];
  const T = pdfSafe;
  let y = M;
  const font = (size, style = 'normal', col = INK) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...col); };
  const ensure = h => { if (y + h > BOT) { doc.addPage(); y = M; } };
  const hr = () => { doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, y, PW - M, y); };
  const titolo = s => { ensure(14); font(9, 'bold', ACC); doc.text(T(s).toUpperCase(), M, y + 3); y += 5; hr(); y += 4; };

  // Intestazione
  let hx = M;
  if (st.logo && st.logo.img) {
    let lw = 42, lh = lw * st.logo.h / st.logo.w;
    if (lh > 18) { lh = 18; lw = lh * st.logo.w / st.logo.h; }
    doc.addImage(st.logo.img, 'JPEG', M, y, lw, lh); hx = M + lw + 5;
  }
  font(12, 'bold'); doc.text(T(st.azienda || 'Rilievo misure'), hx, y + 4.5);
  font(8, 'normal', MUTE);
  [st.indirizzo, [st.telefono, st.email].filter(Boolean).join('  -  '), st.piva && 'P.IVA ' + st.piva].filter(Boolean).forEach((l, i) => doc.text(T(l), hx, y + 9 + i * 3.7));
  font(15, 'bold', ACC); doc.text('RILIEVO MISURE', PW - M, y + 5, { align: 'right' });
  font(9.5, 'bold'); doc.text(T('N. ' + r.numero), PW - M, y + 10.5, { align: 'right' });
  font(9, 'normal'); doc.text('Data ' + fmtData(r.data), PW - M, y + 15, { align: 'right' });
  y += 22; doc.setDrawColor(...ACC); doc.setLineWidth(0.9); doc.line(M, y, PW - M, y); y += 6;

  // Cliente e cantiere
  const cl = r.cliente || {}, ca = r.cantiere || {};
  const dati = [['Cliente', cl.nome], ['Telefono', cl.telefono], ['Indirizzo cantiere', ca.indirizzo], ['Email', cl.email], ['Città', ca.citta], ['Piano / interno', ca.piano], ['Tecnico rilevatore', r.tecnico], ['Riferimento', r.riferimento]];
  dati.forEach(([l, v], i) => {
    const x = M + (i % 2) * (CW / 2), yy = y + Math.floor(i / 2) * 9;
    font(7, 'normal', MUTE); doc.text(l.toUpperCase(), x, yy);
    font(10, 'normal'); doc.text(doc.splitTextToSize(T(v || '-'), CW / 2 - 4)[0], x, yy + 4.2);
  });
  y += Math.ceil(dati.length / 2) * 9 + 2;

  // Riepilogo
  titolo(`Riepilogo posizioni (${r.posizioni.length})`);
  const col = [0, 18, 64, 130, 168];
  const riga = (v, bold) => {
    font(8.5, bold ? 'bold' : 'normal', bold ? MUTE : INK);
    v.forEach((s, i) => doc.text(doc.splitTextToSize(T(s), (col[i + 1] || CW) - col[i] - 2)[0] || '', M + col[i] + 1.5, y + 4.2));
  };
  doc.setFillColor(...FILL); doc.rect(M, y, CW, 6, 'F'); riga(['Pos.', 'Ambiente', 'Tipologia', 'Misura utile L × H', 'Q.tà'], true); y += 6;
  for (const p of r.posizioni) {
    ensure(6.2);
    const { L, H } = misuraUtile(p.campi || {});
    riga([p.sigla, p.ambiente || '-', tipologia(p).replace(' · ', ' - '), L || H ? `${L ?? '-'} × ${H ?? '-'} mm` : '-', String(p.qta || 1)]);
    y += 6; doc.setDrawColor(...LINE); doc.setLineWidth(0.15); doc.line(M, y, PW - M, y);
  }
  if (!r.posizioni.length) { font(9, 'italic', MUTE); doc.text('Nessuna posizione rilevata.', M + 1.5, y + 5); y += 7; }
  y += 6;

  // Dettaglio posizioni: disegno quotato a sinistra, caratteristiche a destra
  const DW = 82, K = DW / DIS_W, FX = M + DW + 6, LW = 38, VW = CW - DW - 6 - LW;
  const disegna = (items, x0, y0) => {
    for (const o of items) {
      const C = o.c === 'q' ? QUOTA : INK;
      if (o.t === 'r') {
        const x = x0 + o.x * K, yy = y0 + o.y * K, w = Math.max(0.1, o.w * K), h = Math.max(0.1, o.h * K);
        if (o.fill === true) { doc.setFillColor(...C); doc.rect(x, yy, w, h, 'F'); }
        else if (o.fill === 'bg') { doc.setFillColor(255, 255, 255); doc.rect(x, yy, w, h, 'F'); }
        else { doc.setDrawColor(...C); doc.setLineWidth(o.lw * K); if (o.fill === 'f') { doc.setFillColor(...FILL); doc.rect(x, yy, w, h, 'FD'); } else doc.rect(x, yy, w, h, 'S'); }
      } else if (o.t === 'l') {
        doc.setDrawColor(...C); doc.setLineWidth(o.lw * K); doc.setLineDashPattern(o.dash ? [1, 0.9] : [], 0);
        doc.line(x0 + o.x1 * K, y0 + o.y1 * K, x0 + o.x2 * K, y0 + o.y2 * K); doc.setLineDashPattern([], 0);
      } else {
        font(o.size * K / 0.3528, o.bold ? 'bold' : 'normal', C);
        const s = T(o.s), w = doc.getTextWidth(s);
        if (o.rot) doc.text(s, x0 + o.x * K, y0 + o.y * K + w / 2, { angle: 90 });
        else doc.text(s, x0 + o.x * K - w / 2, y0 + o.y * K);
      }
    }
  };
  for (const p of r.posizioni) {
    const dis = schema(p, 'full'), DH = dis.H * K;
    font(8.3);
    const righe = righeCampi(p).map(([l, v, b]) => {
      const ll = doc.splitTextToSize(T(l), LW - 2), vl = doc.splitTextToSize(T(v), VW);
      return { ll, vl, b, h: Math.max(ll.length, vl.length) * 3.7 + 1 };
    });
    const hCampi = righe.reduce((s, x) => s + x.h, 0);
    ensure(Math.min(10 + Math.max(DH + 10, hCampi) + 3, BOT - M));
    font(10.5, 'bold');
    const sw = doc.getTextWidth(T(p.sigla)) + 5;
    doc.setFillColor(...FILL); doc.rect(M, y, CW, 7.5, 'F');
    doc.setFillColor(...ACC); doc.rect(M, y, sw, 7.5, 'F');
    font(10.5, 'bold', [255, 255, 255]); doc.text(T(p.sigla), M + 2.5, y + 5.2);
    font(10.5, 'bold'); doc.text(T(tipologia(p).replace(' · ', ' - ') + (p.ambiente ? '  -  ' + p.ambiente : '')), M + sw + 3, y + 5.2);
    font(9.5, 'bold'); doc.text('Q.tà ' + (p.qta || 1), PW - M - 2, y + 5.2, { align: 'right' });
    y += 10;
    const y0 = y;

    // Disegno quotato
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.rect(M, y0, DW, DH, 'S');
    disegna(dis, M, y0);
    font(6.5, 'italic', MUTE);
    const did = doc.splitTextToSize((CAT[p.cat].vista || 'Vista interna') + ' - quote in mm - in grassetto la misura minore (utile)' + (['oscurante', 'zanzariera'].includes(p.cat) || (p.cat === 'automatica' && !/Battente/.test((p.campi || {}).tipo || '')) ? '' : ' - il vertice indica il lato cerniere'), DW);
    doc.text(did, M, y0 + DH + 3);

    // Campi
    let fy = y0 + 3;
    for (const x of righe) {
      font(8.3, 'normal', MUTE); doc.text(x.ll, FX, fy);
      font(x.b ? 9.5 : 8.3, x.b ? 'bold' : 'normal', INK); doc.text(x.vl, FX + LW, fy);
      fy += x.h;
    }
    y = Math.max(y0 + DH + 2 + did.length * 2.9, fy) + 3;

    if (p.note) {
      font(8.5);
      const nl = doc.splitTextToSize(T('Note: ' + p.note), CW - 2);
      ensure(nl.length * 3.9 + 3); doc.text(nl, M + 1, y + 3); y += nl.length * 3.9 + 3;
    }
    const fp = fotos.filter(f => f.posId === p.id);
    for (let i = 0; i < fp.length; i += 2) {
      const pezzi = [];
      for (const f of fp.slice(i, i + 2)) {
        const cv = await renderFoto(f, 1400);
        let w = (CW - 4) / 2, h = w * cv.height / cv.width;
        if (h > 78) { h = 78; w = h * cv.width / cv.height; }
        pezzi.push({ d: cv.toDataURL('image/jpeg', 0.8), w, h });
      }
      const rh = Math.max(...pezzi.map(z => z.h));
      ensure(rh + 4);
      pezzi.forEach((z, j) => doc.addImage(z.d, 'JPEG', M + j * ((CW - 4) / 2 + 4), y, z.w, z.h, undefined, 'FAST'));
      y += rh + 4;
    }
    y += 4;
  }

  // Note e firme
  if (r.note) {
    titolo('Note generali'); font(9);
    const nl = doc.splitTextToSize(T(r.note), CW - 2);
    for (const l of nl) { ensure(4.4); doc.text(l, M + 1, y + 3); y += 4.2; }
    y += 5;
  }
  ensure(52);
  titolo('Conferma delle misure');
  font(8.5, 'normal', MUTE);
  const dich = doc.splitTextToSize('Il cliente dichiara di aver preso visione delle misure e delle caratteristiche sopra riportate e di confermarle ai fini della definizione dell\'ordine.', CW);
  doc.text(dich, M, y + 2); y += dich.length * 3.9 + 4;
  const bw = (CW - 10) / 2, by = y;
  [['Il tecnico rilevatore', r.tecnico || ''], ['Il cliente', r.firmaNome || cl.nome || '']].forEach(([l, n], i) => {
    const x = M + i * (bw + 10);
    font(7.5, 'normal', MUTE); doc.text(l.toUpperCase(), x, by);
    doc.setDrawColor(...INK); doc.setLineWidth(0.25); doc.line(x, by + 26, x + bw, by + 26);
    font(9); doc.text(T(n), x, by + 30.5);
  });
  if (r.firma && r.firma.img) {
    let fh = 23, fw = fh * r.firma.w / r.firma.h;
    if (fw > bw) { fw = bw; fh = fw * r.firma.h / r.firma.w; }
    doc.addImage(r.firma.img, 'JPEG', M + bw + 10, by + 25.5 - fh, fw, fh);
    font(8, 'normal', MUTE); doc.text('Firmato il ' + fmtData(r.firma.data), PW - M, by + 30.5, { align: 'right' });
  }
  y = by + 34;

  const np = doc.getNumberOfPages();
  for (let i = 1; i <= np; i++) {
    doc.setPage(i); font(7.5, 'normal', MUTE);
    doc.text(T(`${st.azienda ? st.azienda + '  -  ' : ''}Rilievo misure n. ${r.numero}`), M, PH - 8);
    doc.text(`Pagina ${i} di ${np}`, PW - M, PH - 8, { align: 'right' });
  }
  return doc;
}
const nomeFile = (r, ext) => `Rilievo_${r.numero}${r.cliente && r.cliente.nome ? '_' + r.cliente.nome.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') : ''}.${ext}`;

function offriFile(blob, nome, tipo, titolo) {
  const file = new File([blob], nome, { type: tipo });
  const url = URL.createObjectURL(blob);
  const puoCondividere = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const ov = sheet(`<h3>${esc(titolo)}</h3><p class="mute small">${esc(nome)} · ${Math.max(1, Math.round(blob.size / 1024))} KB</p>
    ${puoCondividere ? '<button class="btn primary full" data-share>Condividi (Mail, WhatsApp, File…)</button>' : ''}
    ${tipo === 'application/pdf' ? `<button class="btn full ${puoCondividere ? '' : 'primary'}" data-stampa>${IC.print} Stampa</button><a class="btn full" href="${url}" target="_blank" rel="noopener">Apri anteprima</a>` : ''}
    <a class="btn full ${puoCondividere || tipo === 'application/pdf' ? '' : 'primary'}" href="${url}" download="${esc(nome)}">Scarica sul dispositivo</a>
    <button class="btn full" data-chiudi>Chiudi</button>`);
  ov.addEventListener('click', async e => {
    if (e.target.closest('[data-stampa]')) {
      if (isIOS()) { // su iPhone e iPad la stampa (AirPrint) passa dal menu di condivisione
        if (puoCondividere) { toast('Nel menu scegli «Stampa»'); try { await navigator.share({ files: [file], title: nome }); } catch (_) {} }
        else { window.open(url, '_blank'); toast('Nell’anteprima tocca Condividi e poi Stampa'); }
        return;
      }
      document.querySelectorAll('iframe.stampa').forEach(n => n.remove());
      const fr = document.createElement('iframe');
      fr.className = 'stampa'; fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
      fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (_) { window.open(url, '_blank'); } };
      fr.src = url; document.body.append(fr);
    } else if (e.target.closest('[data-share]')) {
      try { await navigator.share({ files: [file], title: nome }); } catch (err) { if (err.name !== 'AbortError') toast('Condivisione non riuscita'); }
    } else if (e.target.closest('[data-chiudi]')) ov.remove();
  });
}
async function azionePdf() {
  await flush();
  toast('Creo il PDF…');
  try {
    const doc = await buildPdf(cur, curFoto, S);
    offriFile(doc.output('blob'), nomeFile(cur, 'pdf'), 'application/pdf', `PDF pronto · ${doc.getNumberOfPages()} pag.`);
  } catch (e) { console.error(e); toast('Errore nella creazione del PDF: ' + e.message); }
}

/* ================= Viste ================= */
const isStandalone = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

async function viewHome() {
  cur = null; curFoto = [];
  const tutti = (await DB.all('rilievi')).sort((a, b) => (b.modificato || 0) - (a.modificato || 0));
  const hint = isIOS() && !isStandalone() && !S.hintOff
    ? `<div class="hint"><span>Per usarla come un’app: tocca <b>Condividi</b> in Safari e scegli <b>Aggiungi alla schermata Home</b>.</span><button id="hintOff">OK</button></div>` : '';
  const nCompl = tutti.filter(r => r.stato === 'completato').length;
  const nPezzi = tutti.reduce((s, r) => s + r.posizioni.reduce((a, p) => a + (p.qta || 1), 0), 0);
  const iniziali = n => (n || '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
  let filtro = '';
  app.innerHTML = `
    <header class="hero">
      <div class="hero-top"><div class="brand"><img class="brand-logo" src="logo-ellesse.svg" alt="Ellesse Rappresentanze"><div><h1>Rilievo Misure</h1><p>${esc(S.azienda || 'Porte, finestre, oscuranti e zanzariere')}</p></div></div>
        <a class="ib" href="#/impostazioni" aria-label="Impostazioni">${IC.gear}</a></div>
      <div class="stats"><div><b>${tutti.length}</b><span>Rilievi</span></div><div><b>${tutti.length - nCompl}</b><span>In bozza</span></div><div><b>${nCompl}</b><span>Completati</span></div><div><b>${nPezzi}</b><span>Pezzi rilevati</span></div></div>
    </header>
    <main class="home">
      ${tutti.length ? `<div class="tools"><input class="search" type="search" id="q" placeholder="Cerca cliente, città, numero…" autocomplete="off">
        <div class="seg" id="filtri"><button data-f="" class="on">Tutti</button><button data-f="bozza">Bozze</button><button data-f="completato">Completati</button></div></div>` : ''}
      ${hint}
      <div class="list" id="lista"></div>
    </main>
    <button class="fab" id="nuovo">${IC.plus}<span>Nuovo rilievo</span></button>`;
  const disegna = q => {
    const k = (q || '').toLowerCase();
    const v = tutti.filter(r => (!filtro || (r.stato === 'completato') === (filtro === 'completato'))
      && (!k || [r.numero, r.cliente?.nome, r.cantiere?.citta, r.cantiere?.indirizzo, r.riferimento].join(' ').toLowerCase().includes(k)));
    $('#lista').innerHTML = !tutti.length
      ? `<div class="empty">${IC.win}<h2>Nessun rilievo</h2><p>Crea il primo rilievo misure: cliente, posizioni, foto con quote e firma, tutto in un PDF da stampare.</p><button class="btn" id="demo">Carica un rilievo di esempio</button></div>`
      : v.length ? v.map(r => `<a class="item" href="#/r/${r.id}">
          <span class="av${r.stato === 'completato' ? ' ok' : ''}">${esc(iniziali(r.cliente?.nome))}</span>
          <span class="bd"><span class="t">${esc(r.cliente?.nome || 'Cliente da inserire')}</span>
            <span class="s">${esc([r.cantiere?.citta, fmtData(r.data)].filter(Boolean).join(' · '))}</span>
            <span class="chips"><span class="badge ${r.stato === 'completato' ? 'ok' : 'bz'}">${r.stato === 'completato' ? 'Completato' : 'Bozza'}</span><span class="badge">${r.posizioni.length} posizion${r.posizioni.length === 1 ? 'e' : 'i'}</span></span></span>
          <span class="n">${esc(r.numero)}</span><span class="cv">${IC.chev}</span></a>`).join('')
        : '<p class="mute" style="text-align:center;padding:30px 0">Nessun risultato.</p>';
  };
  disegna('');
  app.oninput = e => { if (e.target.id === 'q') disegna(e.target.value); };
  app.onclick = async e => {
    const fb = e.target.closest('[data-f]');
    if (fb) { filtro = fb.dataset.f; fb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === fb)); disegna($('#q').value); }
    else if (e.target.closest('#nuovo')) { const r = await nuovoRilievo(); location.hash = '#/r/' + r.id; }
    else if (e.target.closest('#demo')) { const r = await creaEsempio(); location.hash = '#/r/' + r.id; }
    else if (e.target.closest('#hintOff')) { S.hintOff = true; await saveSettings(); e.target.closest('.hint').remove(); }
  };
}

function viewRilievo() {
  const r = cur;
  const campo = (path, label, o = {}) => `<label class="fld ${o.wide ? 'wide' : ''}"><span>${label}</span>
    <input type="${o.type || 'text'}" ${o.inputmode ? `inputmode="${o.inputmode}"` : ''} data-r="${path}" value="${esc(getPath(r, path) ?? '')}" autocomplete="off"></label>`;
  const nFoto = id => curFoto.filter(f => f.posId === id).length;
  const pezzi = r.posizioni.reduce((a, p) => a + (p.qta || 1), 0);
  const misurate = r.posizioni.filter(p => { const m = misuraUtile(p.campi || {}); return m.L && m.H; }).length;
  app.innerHTML = `
    <header class="bar"><a class="ib" href="#/" aria-label="Indietro">${IC.back}</a><h1>Rilievo ${esc(r.numero)}</h1>
      <button class="ib" id="pdfTop" aria-label="PDF e stampa">${IC.print}</button><button class="ib danger" id="elimina" aria-label="Elimina rilievo">${IC.trash}</button></header>
    <main>
      <section class="sum">
        <div class="sum-h"><div><small>Rilievo misure · ${fmtData(r.data)}</small><b>${esc(r.cliente?.nome || 'Cliente da inserire')}</b></div>
          <span class="badge ${r.stato === 'completato' ? 'ok' : 'bz'}">${r.stato === 'completato' ? 'Completato' : 'Bozza'}</span></div>
        <div class="stats"><div><b>${r.posizioni.length}</b><span>Posizioni</span></div><div><b>${pezzi}</b><span>Pezzi</span></div><div><b>${misurate}/${r.posizioni.length}</b><span>Misurate</span></div><div><b>${curFoto.length}</b><span>Foto</span></div></div>
      </section>
      <section class="card"><h2>Cliente e cantiere</h2><div class="grid">
        ${campo('cliente.nome', 'Cliente / ragione sociale', { wide: true })}
        ${campo('cliente.telefono', 'Telefono', { type: 'tel' })}
        ${campo('cliente.email', 'Email', { type: 'email' })}
        ${campo('cantiere.indirizzo', 'Indirizzo del cantiere', { wide: true })}
        ${campo('cantiere.citta', 'Città')}
        ${campo('cantiere.piano', 'Piano / interno')}
        ${campo('data', 'Data del rilievo', { type: 'date' })}
        ${campo('tecnico', 'Tecnico rilevatore')}
        ${campo('numero', 'Numero rilievo')}
        ${campo('riferimento', 'Riferimento (preventivo, commessa…)')}
      </div></section>
      <section>
        <div class="sec-h"><h2>Posizioni <small>(${r.posizioni.length})</small></h2></div>
        <div class="list">
          ${r.posizioni.map(p => `<a class="pos" href="#/r/${r.id}/p/${p.id}"><span class="th">${schemaSvg(p, 'ico')}</span>
            <span class="bd"><span class="t"><em>${esc(p.sigla)}</em>${esc(tipologia(p))}</span>
            <span class="s">${esc(p.ambiente || 'Ambiente da indicare')}${nFoto(p.id) ? ` · ${nFoto(p.id)} foto` : ''}</span><span class="m">${esc(misTxt(p))}</span></span>
            <span class="q">×${p.qta || 1}</span><span class="cv">${IC.chev}</span></a>`).join('')}
          <button class="btn ghost full" id="addPos">${IC.plus} Aggiungi posizione</button>
        </div>
      </section>
      <section class="card"><h2>Note generali</h2><textarea data-r="note" placeholder="Accessi, ponteggi, opere murarie, tempi…">${esc(r.note || '')}</textarea></section>
      <section class="card"><h2>Firma del cliente</h2>
        ${r.firma ? `<img class="firma-img" src="${r.firma.img}" alt="Firma del cliente"><p class="mute small" style="margin-bottom:10px">Firmato il ${fmtData(r.firma.data)}</p>` : '<p class="mute small" style="margin-bottom:10px">A fine rilievo fai confermare le misure al cliente con una firma sullo schermo.</p>'}
        <div class="grid">${campo('firmaNome', 'Nome di chi firma', { wide: true })}</div>
        <div class="row" style="margin-top:12px"><button class="btn ${r.firma ? '' : 'primary'}" id="firma">${r.firma ? 'Rifai la firma' : 'Fai firmare il cliente'}</button>
        ${r.firma ? '<button class="btn danger" id="noFirma">Rimuovi firma</button>' : ''}</div>
      </section>
      <button class="btn full" id="stato">${r.stato === 'completato' ? 'Riapri come bozza' : 'Segna come completato'}</button>
    </main>
    <div class="dock"><button class="btn js-add">${IC.plus} Posizione</button><button class="btn primary" id="pdf">${IC.print} PDF e stampa</button></div>`;
  app.oninput = e => {
    const k = e.target.dataset.r; if (!k) return;
    setPath(cur, k, e.target.value);
    if (k === 'numero') $('.bar h1').textContent = 'Rilievo ' + e.target.value;
    if (k === 'cliente.nome') $('.sum-h b').textContent = e.target.value || 'Cliente da inserire';
    scheduleSave();
  };
  app.onclick = async e => {
    const t = e.target;
    if (t.closest('#addPos') || t.closest('.js-add')) {
      const ov = sheet('<h3>Cosa stai rilevando?</h3><div class="cats">' + Object.entries(CAT).map(([k, c]) => `<button class="cat" data-cat="${k}"><i>${schemaSvg({ cat: k, sigla: c.sigla, campi: ICO[k] }, 'ico')}</i><span>${c.nome}<small>${c.desc}</small></span><b>${c.sigla}</b></button>`).join('') + '</div>');
      ov.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-cat]'); if (!b) return;
        const p = nuovaPosizione(cur, b.dataset.cat); await flush(); ov.remove(); location.hash = `#/r/${cur.id}/p/${p.id}`;
      });
    } else if (t.closest('#pdf') || t.closest('#pdfTop')) azionePdf();
    else if (t.closest('#stato')) { cur.stato = cur.stato === 'completato' ? 'bozza' : 'completato'; await flush(); viewRilievo(); toast(cur.stato === 'completato' ? 'Rilievo completato' : 'Rilievo riaperto'); }
    else if (t.closest('#firma')) { const f = await padFirma(); if (f) { cur.firma = f; if (!cur.firmaNome) cur.firmaNome = cur.cliente?.nome || ''; await flush(); viewRilievo(); } }
    else if (t.closest('#noFirma')) { cur.firma = null; await flush(); viewRilievo(); }
    else if (t.closest('#elimina')) {
      if (await conferma(`Eliminare il rilievo ${cur.numero} con tutte le sue foto?`, 'Elimina', true)) { clearTimeout(saveT); const id = cur.id; cur = null; await eliminaRilievo(id); location.hash = '#/'; }
    }
  };
}

function viewPos(p) {
  const cat = CAT[p.cat], c = p.campi ||= {};
  const campoHtml = f => {
    const v = c[f.k], hid = f.showIf && !f.showIf(c) ? ' hidden' : '';
    if (f.t === 'num') return `<label class="fld" data-w="${f.k}"${hid}><span>${f.label}</span><div class="inp-u"><input type="text" inputmode="decimal" data-k="${f.k}" data-num value="${esc(v ?? '')}" autocomplete="off"><i>${f.unit}</i></div></label>`;
    if (f.t === 'txt') return `<label class="fld" data-w="${f.k}"${hid}><span>${f.label}</span><input type="text" data-k="${f.k}" value="${esc(v ?? '')}" autocomplete="off"></label>`;
    if (f.t === 'sel') return `<label class="fld" data-w="${f.k}"${hid}><span>${f.label}</span><select data-k="${f.k}"><option value="">—</option>${f.opts.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    if (f.t === 'seg') return `<div class="fld wide" data-w="${f.k}"${hid}><span>${f.label}</span><div class="seg">${f.opts.map(o => `<button type="button" data-seg="${f.k}" data-v="${esc(o)}" class="${o === v ? 'on' : ''}">${esc(o)}</button>`).join('')}</div></div>`;
    return `<label class="chk" data-w="${f.k}"${hid}><input type="checkbox" data-k="${f.k}"${v ? ' checked' : ''}><span>${f.label}</span></label>`;
  };
  const mi = (k, lab) => `<label class="mi"><input type="text" inputmode="decimal" data-k="${k}" data-num value="${esc(c[k] ?? '')}" placeholder="—" autocomplete="off"><span>${lab}</span></label>`;
  const misure = `<div class="mis">
      <p class="mute small">Rileva tre misure per lato: come misura utile vale la minore.</p>
      <div class="mis-row"><b>Larghezza</b>${mi('l1', 'in alto')}${mi('l2', 'al centro')}${mi('l3', 'in basso')}</div>
      <div class="mis-row"><b>Altezza</b>${mi('h1', 'a sinistra')}${mi('h2', 'al centro')}${mi('h3', 'a destra')}</div>
      <div class="mis-out" id="misOut"></div></div>`;
  app.innerHTML = `
    <header class="bar"><a class="ib" href="#/r/${cur.id}" aria-label="Indietro">${IC.back}</a><h1>${esc(p.sigla)} · ${cat.nome}</h1>
      <button class="ib danger" id="delPos" aria-label="Elimina posizione">${IC.trash}</button></header>
    <main>
      <section class="card"><div class="sec-h"><h2>Disegno quotato</h2><span class="mute small">${cat.vista || 'Vista interna'} · quote in mm</span></div>
        <div class="sch-wrap">
        <div><div class="sch-box" id="schBox"></div><p class="mute small leg"><i></i>Ogni quota è accanto al pezzo a cui si riferisce; in grassetto la misura minore (utile). Il disegno viene stampato così nel PDF.</p></div>
        <div class="grid">
          <label class="fld"><span>Sigla posizione</span><input type="text" data-p="sigla" value="${esc(p.sigla)}" autocomplete="off"></label>
          <label class="fld"><span>Quantità</span><input type="text" inputmode="numeric" data-p="qta" value="${esc(p.qta ?? 1)}" autocomplete="off"></label>
          <label class="fld wide"><span>Ambiente</span><input type="text" data-p="ambiente" list="amb" value="${esc(p.ambiente || '')}" placeholder="es. Cucina" autocomplete="off">
            <datalist id="amb">${AMBIENTI.map(a => `<option value="${a}">`).join('')}</datalist></label>
        </div></div></section>
      ${cat.gruppi.map((g, i) => `<section class="card" data-g="${i}"${g.showIf && !g.showIf(c) ? ' hidden' : ''}><h2>${g.titolo}</h2>${g.misure ? misure : ''}<div class="grid g3">${g.campi.map(campoHtml).join('')}</div></section>`).join('')}
      <section class="card"><h2>Foto con quote</h2><div class="fotos" id="fotos"></div><input type="file" id="fileFoto" accept="image/*" multiple hidden></section>
      <section class="card"><h2>Note sulla posizione</h2><textarea data-p="note" placeholder="Ostacoli, fuori squadro, opere murarie…">${esc(p.note || '')}</textarea></section>
      <div class="row"><button class="btn" id="dup">Duplica posizione</button><a class="btn primary" href="#/r/${cur.id}">Fatto</a></div>
    </main>`;

  const aggiorna = () => {
    cat.gruppi.forEach((g, i) => {
      if (g.showIf) $(`[data-g="${i}"]`, app).hidden = !g.showIf(c);
      for (const f of g.campi) if (f.showIf) { const w = $(`[data-w="${f.k}"]`, app); if (w) w.hidden = !f.showIf(c); }
    });
    const m = misuraUtile(c), out = $('#misOut');
    if (out) {
      const avvisi = [];
      if (m.dL > 5) avvisi.push(`Larghezze diverse di ${m.dL} mm`);
      if (m.dH > 5) avvisi.push(`Altezze diverse di ${m.dH} mm`);
      if (m.dD > 5) avvisi.push(`Fuori squadro: diagonali diverse di ${m.dD} mm`);
      const rip = ripartizione(c);
      out.innerHTML = (m.L || m.H ? `Misura utile <b>${m.L ?? '—'} × ${m.H ?? '—'}</b> mm` : 'Inserisci le misure per calcolare la misura utile') + (rip ? `<br>Ripartizione ante <b>${rip}</b> mm` : '') + avvisi.map(a => `<span class="warn">⚠ ${a}</span>`).join('');
    }
    $('#schBox').innerHTML = schemaSvg(p, 'full');
  };
  const disegnaFoto = () => {
    $('#fotos').innerHTML = curFoto.filter(f => f.posId === p.id).map(f => `<button data-foto="${f.id}"><img src="${f.thumb}" alt="Foto"></button>`).join('')
      + `<button class="add" id="addFoto">${IC.cam}<span>Aggiungi foto</span></button>`;
  };
  aggiorna(); disegnaFoto();

  app.oninput = e => {
    const t = e.target;
    if (t.dataset.k) {
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if ('num' in t.dataset) { const n = parseFloat(String(v).replace(',', '.')); v = isNaN(n) ? '' : n; }
      if (v === '' || v === false) delete c[t.dataset.k]; else c[t.dataset.k] = v;
      aggiorna(); scheduleSave();
    } else if (t.dataset.p) {
      p[t.dataset.p] = t.dataset.p === 'qta' ? Math.max(1, parseInt(t.value, 10) || 1) : t.value;
      if (t.dataset.p === 'sigla') $('.bar h1').textContent = `${t.value} · ${cat.nome}`;
      scheduleSave();
    }
  };
  app.onchange = async e => {
    if (e.target.id !== 'fileFoto') return;
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    toast('Preparo le foto…');
    let ultima = null;
    for (const file of files) {
      try {
        const j = await fileToJpeg(file);
        ultima = { id: uid(), rilievoId: cur.id, posId: p.id, base: j.img, annots: [], creata: Date.now() };
        await salvaFoto(ultima); curFoto.push(ultima);
      } catch (err) { toast('Foto non leggibile'); }
    }
    disegnaFoto();
    if (files.length === 1 && ultima) apriFoto(ultima);
  };
  const apriFoto = async f => {
    const esito = await editorFoto(f);
    if (esito === 'eliminata') curFoto = curFoto.filter(x => x.id !== f.id);
    disegnaFoto();
  };
  app.onclick = async e => {
    const t = e.target, sg = t.closest('[data-seg]');
    if (sg) {
      const k = sg.dataset.seg, v = sg.dataset.v;
      if (c[k] === v) delete c[k]; else c[k] = v;
      sg.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === c[k]));
      aggiorna(); scheduleSave();
    } else if (t.closest('#addFoto')) $('#fileFoto').click();
    else if (t.closest('[data-foto]')) { const f = curFoto.find(x => x.id === t.closest('[data-foto]').dataset.foto); if (f) apriFoto(f); }
    else if (t.closest('#dup')) { const q = nuovaPosizione(cur, p.cat, p); await flush(); toast(`Creata ${q.sigla}, copia di ${p.sigla}`); location.hash = `#/r/${cur.id}/p/${q.id}`; }
    else if (t.closest('#delPos')) {
      if (await conferma(`Eliminare la posizione ${p.sigla}?`, 'Elimina', true)) {
        for (const f of curFoto.filter(x => x.posId === p.id)) await DB.del('foto', f.id);
        curFoto = curFoto.filter(x => x.posId !== p.id);
        cur.posizioni = cur.posizioni.filter(x => x.id !== p.id);
        await flush(); location.hash = '#/r/' + cur.id;
      }
    }
  };
}

async function viewSettings() {
  cur = null;
  const campo = (k, label, o = {}) => `<label class="fld ${o.wide ? 'wide' : ''}"><span>${label}</span><input type="${o.type || 'text'}" data-s="${k}" value="${esc(S[k] ?? '')}" autocomplete="off"></label>`;
  let spazio = '';
  try { const e = await navigator.storage.estimate(); spazio = `Spazio usato sul dispositivo: ${(e.usage / 1048576).toFixed(1)} MB.`; } catch (_) {}
  app.innerHTML = `
    <header class="bar"><a class="ib" href="#/" aria-label="Indietro">${IC.back}</a><h1>Impostazioni</h1></header>
    <main>
      <section class="card"><h2>La tua azienda (intestazione del PDF)</h2><div class="grid">
        ${campo('azienda', 'Ragione sociale', { wide: true })}${campo('indirizzo', 'Indirizzo', { wide: true })}
        ${campo('telefono', 'Telefono', { type: 'tel' })}${campo('email', 'Email', { type: 'email' })}
        ${campo('piva', 'Partita IVA')}${campo('tecnico', 'Tecnico rilevatore predefinito')}
      </div>
      <div style="margin-top:14px">${S.logo ? `<img src="${S.logo.img}" alt="Logo" style="max-height:70px;max-width:220px;display:block;margin-bottom:10px;border-radius:6px">` : ''}
        <div class="row"><button class="btn" id="logo">${S.logo ? 'Cambia logo' : 'Carica il logo'}</button>${S.logo ? '<button class="btn danger" id="noLogo">Rimuovi logo</button>' : ''}</div>
        <input type="file" id="fileLogo" accept="image/*" hidden></div></section>
      <section class="card"><h2>Copia di sicurezza</h2>
        <p class="mute small" style="margin-bottom:12px">I rilievi sono salvati solo su questo dispositivo. Esporta ogni tanto una copia (File, iCloud Drive, email) per non perderli e per trasferirli su un altro iPhone o iPad. ${spazio}</p>
        <div class="row"><button class="btn primary" id="exp">Esporta tutti i dati</button><button class="btn" id="imp">Importa una copia</button></div>
        <input type="file" id="fileImp" accept=".json,application/json" hidden></section>
      <section class="card"><h2>Installazione su iPhone e iPad</h2>
        <p class="small">Apri questa pagina con <b>Safari</b>, tocca <b>Condividi</b> e poi <b>Aggiungi alla schermata Home</b>. Da quel momento l’app si apre a tutto schermo e funziona anche senza connessione.</p></section>
      <p class="mute small" style="text-align:center">Rilievo Misure · versione 1.1</p>
    </main>`;
  app.oninput = e => { const k = e.target.dataset.s; if (k) { S[k] = e.target.value; saveSettings(); } };
  app.onchange = async e => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    if (e.target.id === 'fileLogo') {
      try { S.logo = await fileToJpeg(file, 600); await saveSettings(); viewSettings(); } catch (_) { toast('Immagine non leggibile'); }
    } else if (e.target.id === 'fileImp') {
      try {
        const d = JSON.parse(await file.text());
        if (!d || !Array.isArray(d.rilievi)) throw new Error('formato non valido');
        for (const r of d.rilievi) await DB.put('rilievi', r);
        for (const f of d.foto || []) await DB.put('foto', f);
        if (d.settings && !S.azienda) { S = d.settings; await saveSettings(); }
        toast(`Importati ${d.rilievi.length} rilievi`); location.hash = '#/';
      } catch (err) { toast('Importazione non riuscita: ' + err.message); }
    }
  };
  app.onclick = async e => {
    const t = e.target;
    if (t.closest('#logo')) $('#fileLogo').click();
    else if (t.closest('#noLogo')) { delete S.logo; await saveSettings(); viewSettings(); }
    else if (t.closest('#imp')) $('#fileImp').click();
    else if (t.closest('#exp')) {
      const dati = { app: 'rilievo-misure', v: 1, esportato: new Date().toISOString(), settings: S, rilievi: await DB.all('rilievi'), foto: await DB.all('foto') };
      offriFile(new Blob([JSON.stringify(dati)], { type: 'application/json' }), `RilievoMisure_backup_${oggi()}.json`, 'application/json', `Copia pronta · ${dati.rilievi.length} rilievi`);
    }
  };
}

/* ================= Esempio ================= */
async function creaEsempio(id) {
  const r = await nuovoRilievo({
    ...(id ? { id } : {}),
    cliente: { nome: 'Mario Rossi', telefono: '333 1234567', email: 'mario.rossi@example.com' },
    cantiere: { indirizzo: 'Via Roma 12', citta: 'Palermo', piano: '2° piano, int. 5' },
    tecnico: S.tecnico || 'Tecnico rilevatore', riferimento: 'Esempio dimostrativo',
    note: 'Rilievo di esempio: si può eliminare. Accesso dal cortile interno, ascensore disponibile.'
  });
  const add = (cat, ambiente, campi, extra = {}) => Object.assign(nuovaPosizione(r, cat), { ambiente, campi }, extra);
  const f1 = add('finestra', 'Cucina', { intervento: 'Sostituzione con smuratura', rif: 'Foro muro grezzo', l1: 1205, l2: 1200, l3: 1198, h1: 1400, h2: 1402, h3: 1396, d1: 1842, d2: 1851, spMuro: 300, hDav: 950, apertura: 'Anta-ribalta', ante: '2', mano: 'Destra', materiale: 'PVC', colInt: 'Bianco', colEst: 'Bianco', vetro: 'Doppio vetro', cassonetto: 'Da sostituire', cassL: 1320, cassH: 280, cassP: 250, oscur: 'Tapparella', zanz: true }, { note: 'Davanzale in marmo da mantenere.' });
  add('portafinestra', 'Soggiorno', { intervento: 'Sostituzione con smuratura', l1: 1600, l2: 1602, l3: 1600, h1: 2300, h2: 2298, h3: 2300, apertura: 'Alzante scorrevole', ante: '2', materiale: 'Alluminio taglio termico', colInt: 'RAL 9010', colEst: 'RAL 7016', vetro: 'Stratificato di sicurezza', soglia: 'Ribassata' });
  add('porta', 'Camera', { intervento: 'Sostituzione', rif: 'Luce netta di passaggio', l1: 800, l2: 800, l3: 798, h1: 2100, h2: 2100, h3: 2102, spMuro: 105, apertura: 'Battente', ante: '1', mano: 'Spingere a sinistra', controtelaio: 'Esistente', finitura: 'Laccato bianco', anta: 'Cieca', serratura: 'Magnetica' }, { qta: 3 });
  add('oscurante', 'Cucina', { tipo: 'Tapparella avvolgibile', intervento: 'Sostituzione', l1: 1260, l2: 1260, l3: 1258, h1: 1550, h2: 1550, h3: 1550, materiale: 'Alluminio coibentato', colore: 'Grigio', manovra: 'Motore', latoCmd: 'Destra', comando: 'Radiocomando', alim: 'Da predisporre', guide: 'Da sostituire' });
  add('zanzariera', 'Cucina', { tipo: 'Avvolgibile verticale', install: 'In luce', l1: 1190, l2: 1190, l3: 1188, h1: 1390, h2: 1390, h3: 1388, spazio: 45, latoCmd: 'Destra', colore: 'Bianco', rete: 'Standard' });
  add('elite', 'Corridoio', { intervento: 'Nuova posa', rif: 'Foro muro', impiego: 'Per interni', l1: 1300, l2: 1300, l3: 1300, h1: 2150, h2: 2150, h3: 2150, antaPrinc: 900, parete: 'Muratura', fissaggio: 'Kit tasselli', classe: 'EI 120', ante: '2', mano: 'Destra a spingere', hSer: 900, colore: 'RAL 1013 bianco perla', finitura: 'Goffrato', cerniere: '2', nOblo: '1', obloTipo: 'Rettangolare 300 × 400', antipanico: 'Entrambe le ante', serratura: 'Antipanico', magneti: '2', rivelazione: 'Presente', selettore: true });
  add('koraLam', 'Ambulatorio', { intervento: 'Nuova posa', rif: 'Foro muro', l1: 1000, l2: 1000, l3: 998, h1: 2150, h2: 2150, h3: 2150, parete: 'Cartongesso', spMuro: 125, apertura: 'Battente', ante: '1', mano: 'Sinistra a spingere', finitura: 'Laminato grigio chiaro', hSer: 900, serratura: 'Cilindro Yale', paracolpi: true });
  add('automatica', 'Ingresso', { tipo: 'Scorrevole 2 ante mobili', intervento: 'Nuova posa', uso: 'Esterna', l1: 1800, l2: 1800, l3: 1795, h1: 2400, h2: 2400, h3: 2400, lpu: 1400, hSopra: 350, latoSx: 950, latoDx: 950, supporto: 'Muratura', montaggio: 'A parete sopra il vano', anteTipo: 'Vetro con profili in alluminio', colore: 'RAL 7016', vetro: 'Stratificato di sicurezza', alim: 'Da predisporre', distAlim: 4, traffico: 'Intensa', radar: true, selettore: true, batteria: true, viaFuga: true });
  // Foto dimostrativa disegnata al volo
  const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 900;
  const x = cv.getContext('2d');
  x.fillStyle = '#d9cfbf'; x.fillRect(0, 0, 1200, 900); x.fillStyle = '#b9ad9a'; x.fillRect(0, 760, 1200, 140);
  x.fillStyle = '#8fb7d9'; x.fillRect(330, 170, 540, 500); x.strokeStyle = '#f4f1ea'; x.lineWidth = 26; x.strokeRect(330, 170, 540, 500);
  x.lineWidth = 14; x.beginPath(); x.moveTo(600, 170); x.lineTo(600, 670); x.stroke(); x.fillStyle = '#efe9dc'; x.fillRect(300, 670, 600, 34);
  const foto = { id: uid(), rilievoId: r.id, posId: f1.id, base: cv.toDataURL('image/jpeg', 0.85), creata: Date.now(), annots: [
    { t: 'quota', c: '#ff3b30', p: [[0.275, 0.86], [0.725, 0.86]], s: '1198' },
    { t: 'quota', c: '#ffd60a', p: [[0.8, 0.19], [0.8, 0.745]], s: '1396' },
    { t: 'testo', c: '#0a84ff', p: [[0.5, 0.1]], s: 'Cassonetto da sostituire' }] };
  await salvaFoto(foto);
  await DB.put('rilievi', r);
  return r;
}

/* ================= Navigazione ================= */
let giro = 0;
async function route() {
  const mio = ++giro;
  await flush();
  document.querySelectorAll('.ov, .ed').forEach(n => n.remove());
  const h = location.hash.replace(/^#\/?/, '').split('/');
  try {
    if (h[0] === 'r' && h[1]) {
      if (!cur || cur.id !== h[1]) {
        const r = await DB.get('rilievi', h[1]);
        if (!r) { location.hash = '#/'; return; }
        const ff = await DB.byIndex('foto', 'rilievoId', r.id);
        if (mio !== giro) return;
        cur = r; curFoto = ff;
      }
      const p = h[2] === 'p' && cur.posizioni.find(x => x.id === h[3]);
      if (p) viewPos(p); else viewRilievo();
    } else if (h[0] === 'impostazioni') await viewSettings();
    else await viewHome();
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<main><div class="empty"><h2>Si è verificato un errore</h2><p>${esc(e.message)}</p><a class="btn" href="#/">Torna all’elenco</a></div></main>`;
  }
}

async function avvio() {
  S = (await DB.get('kv', 'settings')) || {};
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveT) flush(); });
  window.addEventListener('pagehide', () => { if (saveT) flush(); });
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  await route();
  if (/[?&]selftest/.test(location.search)) autotest();
}

/* Verifica automatica (index.html?selftest): crea l'esempio e genera il PDF */
async function autotest() {
  const out = { ok: false };
  try {
    await eliminaRilievo('selftest');
    const r = await creaEsempio('selftest');
    const ff = await DB.byIndex('foto', 'rilievoId', r.id);
    const doc = await buildPdf(r, ff, { azienda: 'Serramenti Esempio S.r.l.', indirizzo: 'Via Libertà 1, Palermo', telefono: '091 000000', email: 'info@example.com', piva: '00000000000' });
    Object.assign(out, { ok: true, posizioni: r.posizioni.length, foto: ff.length, pagine: doc.getNumberOfPages(), pdfBytes: doc.output('arraybuffer').byteLength });
    if (/selftest=pdf/.test(location.search)) out.pdf = doc.output('datauristring');
    const m = /[?&]vista=(\w+)/.exec(location.search); // apre una vista dell'esempio: home, r, oppure indice della posizione
    if (m) location.hash = m[1] === 'home' ? '#/' : m[1] === 'r' ? '#/r/selftest' : `#/r/selftest/p/${r.posizioni[+m[1]].id}`;
  } catch (e) { out.errore = String(e && e.stack || e); }
  document.body.append(el(`<pre id="selftest" hidden>${esc(JSON.stringify(out))}</pre>`));
}

window.addEventListener('error', e => { document.body.dataset.err = (document.body.dataset.err || '') + ' | ' + e.message; });
window.addEventListener('unhandledrejection', e => { document.body.dataset.err = (document.body.dataset.err || '') + ' | ' + (e.reason && e.reason.message || e.reason); });
avvio();

})();
