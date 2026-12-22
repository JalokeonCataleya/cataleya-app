/**
 * Cataleya — Magazzino
 * Legge l'inventario dal database Notion "Inventario magazzino" e lo passa all'app.
 * Solo lettura: non scrive niente né su Notion né sul foglio.
 *
 * INSTALLAZIONE
 * 1. In Apps Script: "+" accanto a File → Script → nome "Magazzino" → incolla tutto questo file.
 * 2. Nel file che contiene doGet, come PRIMA riga dentro  function doGet(e) {  aggiungi:
 *        if (e && e.parameter && e.parameter.action === 'magazzino') return rispostaMagazzino_();
 * 3. Impostazioni progetto → Proprietà dello script → aggiungi  NOTION_TOKEN  con il token dell'integrazione Notion.
 *    Il token va SOLO lì: mai nel codice, nell'app o su GitHub.
 * 4. Esegui una volta la funzione  provaMagazzino  e accetta le autorizzazioni.
 * 5. Implementa → Gestisci implementazioni → matita → Versione: "Nuova versione" → Implementa.
 *    Così l'URL /exec resta lo stesso e nell'app non cambia niente.
 */

var MAGAZZINO_DATA_SOURCE = '43d89ab0-1de7-816a-b413-000be81b26a8';
var MAGAZZINO_CACHE = 'magazzino_v1';
var MAGAZZINO_CACHE_SECONDI = 120;

function rispostaMagazzino_() {
  var risposta;
  try {
    risposta = { ok: true, origine: 'magazzino', magazzino: leggiMagazzino_() };
  } catch (err) {
    risposta = { ok: false, origine: 'magazzino', error: err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(risposta)).setMimeType(ContentService.MimeType.JSON);
}

function leggiMagazzino_() {
  var cache = CacheService.getScriptCache();
  var salvato = cache.get(MAGAZZINO_CACHE);
  if (salvato) return JSON.parse(salvato);

  var token = PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN');
  if (!token) throw new Error('manca NOTION_TOKEN nelle proprietà dello script');

  var righe = [], cursore = null;
  do {
    var corpo = { page_size: 100 };
    if (cursore) corpo.start_cursor = cursore;
    var res = UrlFetchApp.fetch('https://api.notion.com/v1/data_sources/' + MAGAZZINO_DATA_SOURCE + '/query', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token.trim(), 'Notion-Version': '2025-09-03' },
      payload: JSON.stringify(corpo),
      muteHttpExceptions: true
    });
    var codice = res.getResponseCode();
    if (codice === 401) throw new Error('Notion non accetta il token');
    if (codice === 404) throw new Error('il database Notion non è condiviso con l\'integrazione');
    if (codice !== 200) throw new Error('Notion ha risposto con errore ' + codice);
    var dati = JSON.parse(res.getContentText());
    dati.results.forEach(function (pagina) { righe.push(rigaMagazzino_(pagina)); });
    cursore = dati.has_more ? dati.next_cursor : null;
  } while (cursore);

  // La cache di Google accetta al massimo 100 KB: se l'elenco è più grande si rilegge ogni volta da Notion.
  try { cache.put(MAGAZZINO_CACHE, JSON.stringify(righe), MAGAZZINO_CACHE_SECONDI); } catch (err) {}
  return righe;
}

function rigaMagazzino_(pagina) {
  var p = pagina.properties;
  function testo(nome) {
    var v = p[nome];
    if (!v) return '';
    if (v.type === 'select') return v.select ? v.select.name : '';
    var parti = v[v.type];
    return Array.isArray(parti) ? parti.map(function (t) { return t.plain_text || ''; }).join('') : '';
  }
  return {
    id: pagina.id,
    oggetto: testo('Oggetto'),
    cassa: testo('Cassa'),
    posizione: testo('Posizione'),
    quantita: testo('Quantità'),
    stato: testo('Stato'),
    categoria: testo('Categoria'),
    base: testo('Base'),
    lavori: p['Lavori'] && p['Lavori'].multi_select ? p['Lavori'].multi_select.map(function (l) { return l.name; }) : [],
    note: testo('Note')
  };
}

/** Da eseguire a mano nell'editor: scrive nel registro quanti oggetti ha letto. */
function provaMagazzino() {
  CacheService.getScriptCache().remove(MAGAZZINO_CACHE);
  var righe = leggiMagazzino_();
  Logger.log('Letti ' + righe.length + ' oggetti. Primo: ' + (righe[0] ? righe[0].oggetto : 'nessuno'));
}
