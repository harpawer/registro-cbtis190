/**
 * Catálogo de municipios y localidades del INEGI (claves geoestadísticas) para los datos que pide SISEEMS:
 * municipio de nacimiento, y municipio y localidad donde vive el alumno.
 *
 * Pestañas:
 *   CAT_MUNICIPIOS  → CLAVE_ESTADO | ESTADO | CLAVE_MUNICIPIO | MUNICIPIO   (los 32 estados)
 *   CAT_LOCALIDADES → CLAVE_ESTADO | CLAVE_MUNICIPIO | CLAVE_LOCALIDAD | LOCALIDAD | AMBITO   (solo INEGI_ESTADOS_CON_LOCALIDADES)
 * Las claves se guardan como texto con ceros a la izquierda: estado '30', municipio '028', localidad '0001'.
 *
 * Para llenarlas: en el editor de Apps Script elige la función cargarCatalogoInegi y oprime Ejecutar (una sola vez;
 * tarda uno o dos minutos). Usa el servicio web público del Catálogo Único de Claves del INEGI.
 *
 * API pública (sin datos personales):
 *   doGet?action=municipios&estado=30               → [{ clave, nombre }]
 *   doGet?action=localidades&estado=30&municipio=028 → [{ clave, nombre }]
 */
var INEGI_URL = 'https://gaia.inegi.org.mx/wscatgeo/v2/';
var INEGI_ESTADOS_CON_LOCALIDADES = ['30']; // Veracruz; agrega otras claves si hace falta

var INEGI_ESTADOS = {
  '01': 'AGUASCALIENTES', '02': 'BAJA CALIFORNIA', '03': 'BAJA CALIFORNIA SUR', '04': 'CAMPECHE', '05': 'COAHUILA',
  '06': 'COLIMA', '07': 'CHIAPAS', '08': 'CHIHUAHUA', '09': 'CIUDAD DE MÉXICO', '10': 'DURANGO', '11': 'GUANAJUATO',
  '12': 'GUERRERO', '13': 'HIDALGO', '14': 'JALISCO', '15': 'ESTADO DE MÉXICO', '16': 'MICHOACÁN', '17': 'MORELOS',
  '18': 'NAYARIT', '19': 'NUEVO LEÓN', '20': 'OAXACA', '21': 'PUEBLA', '22': 'QUERÉTARO', '23': 'QUINTANA ROO',
  '24': 'SAN LUIS POTOSÍ', '25': 'SINALOA', '26': 'SONORA', '27': 'TABASCO', '28': 'TAMAULIPAS', '29': 'TLAXCALA',
  '30': 'VERACRUZ', '31': 'YUCATÁN', '32': 'ZACATECAS'
};

function inegi_pad_(v, n) { var s = String(v == null ? '' : v).replace(/\D/g, ''); return s ? ('0000' + s).slice(-n) : ''; }

/** Descarga el catálogo del INEGI y llena CAT_MUNICIPIOS y CAT_LOCALIDADES. Se ejecuta a mano desde el editor. */
function cargarCatalogoInegi() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var leer = function (respuesta, url) {
    if (respuesta.getResponseCode() !== 200) throw new Error('El INEGI respondió ' + respuesta.getResponseCode() + ' en ' + url);
    var json = JSON.parse(respuesta.getContentText());
    return Array.isArray(json.datos) ? json.datos : [];
  };
  var pedir = function (urls) {
    var resp = UrlFetchApp.fetchAll(urls.map(function (u) { return { url: u, muteHttpExceptions: true }; }));
    return resp.map(function (r, i) { return leer(r, urls[i]); });
  };

  // Municipios de los 32 estados
  var claves = Object.keys(INEGI_ESTADOS);
  var municipios = [];
  pedir(claves.map(function (e) { return INEGI_URL + 'mgem/' + e; })).forEach(function (datos, i) {
    datos.forEach(function (m) {
      municipios.push([inegi_pad_(m.cve_agee || claves[i], 2), INEGI_ESTADOS[claves[i]], inegi_pad_(m.cve_agem || m.cve_mun, 3), String(m.nomgeo || m.nom_agem || '').trim().toUpperCase()]);
    });
  });
  if (!municipios.length) throw new Error('El INEGI no regresó municipios. Revisa la dirección ' + INEGI_URL);
  inegi_escribir_(ss, 'CAT_MUNICIPIOS', ['CLAVE_ESTADO', 'ESTADO', 'CLAVE_MUNICIPIO', 'MUNICIPIO'], municipios);

  // Localidades, de 20 en 20 municipios
  var localidades = [];
  INEGI_ESTADOS_CON_LOCALIDADES.forEach(function (e) {
    var mun = municipios.filter(function (m) { return m[0] === e; }).map(function (m) { return m[2]; });
    for (var i = 0; i < mun.length; i += 20) {
      var lote = mun.slice(i, i + 20);
      pedir(lote.map(function (m) { return INEGI_URL + 'localidades/' + e + m; })).forEach(function (datos, j) {
        datos.forEach(function (l) {
          localidades.push([e, lote[j], inegi_pad_(l.cve_loc, 4), String(l.nomgeo || l.nom_loc || '').trim().toUpperCase(), String(l.ambito || '').trim().toUpperCase()]);
        });
      });
    }
  });
  inegi_escribir_(ss, 'CAT_LOCALIDADES', ['CLAVE_ESTADO', 'CLAVE_MUNICIPIO', 'CLAVE_LOCALIDAD', 'LOCALIDAD', 'AMBITO'], localidades);
  CacheService.getScriptCache().removeAll(claves.map(function (e) { return 'mun_' + e; }));
  var msg = 'Listo: ' + municipios.length + ' municipios y ' + localidades.length + ' localidades.';
  Logger.log(msg);
  return msg;
}

function inegi_escribir_(ss, nombre, encabezados, filas) {
  var hoja = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  hoja.clearContents();
  hoja.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold');
  if (filas.length) {
    var rango = hoja.getRange(2, 1, filas.length, encabezados.length);
    rango.setNumberFormat('@'); // texto: conserva los ceros de las claves
    rango.setValues(filas);
  }
  hoja.setFrozenRows(1);
}

/** Lee una pestaña del catálogo y la deja en caché 6 horas por clave. */
function inegi_lista_(clave, hojaNombre, filtro, mapa) {
  var cache = CacheService.getScriptCache();
  var guardado = cache.get(clave);
  if (guardado) return JSON.parse(guardado);
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(hojaNombre);
  if (!hoja || hoja.getLastRow() < 2) return [];
  var datos = hoja.getDataRange().getDisplayValues();
  var h = datos[0].map(function (x) { return String(x).trim(); });
  var lista = datos.slice(1).map(function (f) { var o = {}; h.forEach(function (k, i) { o[k] = f[i]; }); return o; })
    .filter(filtro).map(mapa).sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
  try { cache.put(clave, JSON.stringify(lista), 21600); } catch (e) { /* lista muy grande para la caché */ }
  return lista;
}

function municipiosDe_(estado) {
  var e = inegi_pad_(estado, 2);
  if (!e) return [];
  return inegi_lista_('mun_' + e, 'CAT_MUNICIPIOS',
    function (r) { return inegi_pad_(r.CLAVE_ESTADO, 2) === e; },
    function (r) { return { clave: inegi_pad_(r.CLAVE_MUNICIPIO, 3), nombre: String(r.MUNICIPIO).trim() }; });
}

function localidadesDe_(estado, municipio) {
  var e = inegi_pad_(estado, 2), m = inegi_pad_(municipio, 3);
  if (!e || !m) return [];
  return inegi_lista_('loc_' + e + m, 'CAT_LOCALIDADES',
    function (r) { return inegi_pad_(r.CLAVE_ESTADO, 2) === e && inegi_pad_(r.CLAVE_MUNICIPIO, 3) === m; },
    function (r) { return { clave: inegi_pad_(r.CLAVE_LOCALIDAD, 4), nombre: String(r.LOCALIDAD).trim() }; });
}

/** Nombre oficial de un municipio o localidad por su clave, o '' si la clave no está en el catálogo. */
function nombreMunicipio_(estado, municipio) {
  var m = inegi_pad_(municipio, 3);
  var r = municipiosDe_(estado).filter(function (x) { return x.clave === m; })[0];
  return r ? r.nombre : '';
}
function nombreLocalidad_(estado, municipio, localidad) {
  var l = inegi_pad_(localidad, 4);
  var r = localidadesDe_(estado, municipio).filter(function (x) { return x.clave === l; })[0];
  return r ? r.nombre : '';
}
