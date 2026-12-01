/**
 * CBTis No. 190 · Servicios Escolares
 * Paquete de formatos de inscripción y reinscripción, ya llenos con los datos del alumno.
 *
 * Se agrega al final del comprobante de ficha (nuevo ingreso) y se descarga aparte en reinscripción.
 * Textos revisados contra: Normas y Acuerdos de Convivencia Escolar del CBTIS 190 (2026-2027, arts. 39, 61, 67-70, 73),
 * Protocolo para la Protección y Cuidado del Estudiantado en la Revisión de Útiles Escolares (SEMS, Anexo 2),
 * Normas de Control Escolar (NCE 1.6, 1.7, 1.8, 2.3) y LGPDPPSO.
 *
 * Los textos viven en Google Docs editables (plantillas) dentro de
 *   SERVICIOS ESCOLARES 2026-2030 › PLANTILLAS DE FORMATOS DE INSCRIPCIÓN
 * Ejecuta crearPlantillas() una vez para crearlas. Después edítalas como cualquier documento: el sistema
 * copia la plantilla y cambia los campos {{...}} por los datos de cada alumno. La lista de plantillas,
 * a qué trámite aplican y para qué carreras, está en la pestaña CONFIG_FORMATOS.
 *
 * Se ajusta en CONFIG_GENERAL:
 *   INCLUIR_FORMATOS  SI / NO        → agrega o no los formatos al comprobante
 *   PAP_INSTITUCION   texto          → institución que da los Primeros Auxilios Psicológicos (ej. UGMEX)
 *   DIRECTOR          texto          → nombre de quien dirige el plantel (carta de revisión de útiles)
 */

var PF = {
  ENC: ['Subsecretaría de Educación Media Superior',
    'Dirección General de Educación Tecnológica Industrial y de Servicios',
    'Centro de Bachillerato Tecnológico Industrial y de Servicios No. 190',
    'José María Morelos y Pavón · C.C.T. 30DCT0002Z'],
  PIE: 'Av. 15 S/N esq. Calle 11, Col. Venustiano Carranza, C.P. 94297, Boca del Río, Ver. · Tel. 229 921 4824 · cbtis190.dir@dgeti.sems.gob.mx',
  AVISO: 'Aviso de privacidad: http://dgeti.sep.gob.mx/index.php/quienes-somos/225-aviso-de-privacidad',
  GUINDA: '#6B1D2F', GRIS: '#555555'
};

/* ---------- datos del alumno para llenar los formatos ---------- */
function pf_datos_(a, tipo) {
  var G = cyc_general_(), P = periodosVigentes_();
  var tramite = cyc_tramite_(tipo) || 'NUEVO_INGRESO'; // acepta 'nuevo', 'reinscripcion' o la clave del trámite
  var reins = tramite !== 'NUEVO_INGRESO';
  var periodo = reins ? P.reinscripcion.periodo : P.nuevoIngreso.periodo;
  var pp = partirPeriodo_(periodo);
  var semActual = parseInt(String(a.SEMESTRE_ACTUAL || '').replace(/[^0-9]/g, ''), 10) || 0;
  var cicloIng = String(a.CICLO_INGRESO || '') || (reins ? '' : P.nuevoIngreso.ciclo);
  var y0 = parseInt(cicloIng, 10) || parseInt(pp.ciclo, 10) || new Date().getFullYear();
  var curpA = String(a.CURP || '').toUpperCase().trim();
  var sal = curpA ? cyc_tabla_('SALUD_EMERGENCIAS').filas.filter(function (x) { return String(x.CURP || '').toUpperCase().trim() === curpA; }).pop() || {} : {};
  return {
    tramite: tramite,
    reins: reins,
    periodo: periodo,
    ciclo: pp.ciclo,
    vigencia: y0 + '-' + (y0 + 1) + ' a ' + (y0 + 2) + '-' + (y0 + 3),
    nombre: String(a.NOMBRE_COMPLETO_OFICIAL || [a.APELLIDO_PATERNO, a.APELLIDO_MATERNO, a.NOMBRE_S].join(' ')).replace(/\s+/g, ' ').trim(),
    paterno: a.APELLIDO_PATERNO || '', materno: a.APELLIDO_MATERNO || '', nombres: a.NOMBRE_S || '',
    curp: String(a.CURP || '').toUpperCase(),
    control: String(a.MATRICULA_NO_CONTROL || ''),
    ficha: String(a.NO_FICHA || ''),
    carrera: String(a.CARRERA_ASIGNADA || a.OPCION_CARRERA_1 || ''),
    carreraAsignada: !!String(a.CARRERA_ASIGNADA || '').trim(),
    turno: String(a.TURNO || ''),
    semestre: reins ? String(siguienteSemestre_(semActual)) + '.º' : '1.º',
    fnac: a.FECHA_NACIMIENTO instanceof Date ? Utilities.formatDate(a.FECHA_NACIMIENTO, CYC.ZONA, 'dd/MM/yyyy') : String(a.FECHA_NACIMIENTO || ''),
    sexo: String(a.SEXO_CURP || ''), entidad: String(a.ENTIDAD_NACIMIENTO || ''),
    tel: String(a.TEL_ALUMNO_10D || ''), correo: String(a.CORREO_ALUMNO || ''),
    domicilio: [a.CALLE_NUMERO_ALUMNO, a.COLONIA_FRACC_ALUMNO, a.CP_MUNICIPIO_ESTADO_ALUMNO].filter(function (x) { return String(x || '').trim(); }).join(', '),
    secundaria: String(a.NOMBRE_SECUNDARIA_CAPTURADO || ''), promedio: String(a.PROMEDIO_SECUNDARIA || ''),
    tutor: String(a.NOMBRE_TUTOR_1 || ''), parentesco: String(a.PARENTESCO_TUTOR_1 || ''),
    telTutor: String(a.TEL_TUTOR_1_10D || ''), correoTutor: String(a.CORREO_TUTOR_1 || ''),
    domTutor: /^s/i.test(String(a.MISMA_DIRECCION_TUTOR || '')) ? 'El mismo del alumno' : String(a.DIRECCION_TUTOR_1 || ''),
    c2: String(sal.CONTACTO_EMERG_2_NOMBRE || ''), p2: String(sal.CONTACTO_EMERG_2_PARENTESCO || ''), t2: String(sal.CONTACTO_EMERG_2_TEL_10D || ''),
    c3: String(sal.CONTACTO_EMERG_3_NOMBRE || ''), p3: String(sal.CONTACTO_EMERG_3_PARENTESCO || ''), t3: String(sal.CONTACTO_EMERG_3_TEL_10D || ''),
    pap: String(G.PAP_INSTITUCION || 'UGMEX').trim(),
    director: String(G.DIRECTOR || '').trim()
  };
}
var pf_v_ = function (x, largo) { x = String(x || '').trim(); return x || new Array((largo || 30) + 1).join('_'); };

/* ---------- utilidades de formato ---------- */
function pf_doc_(b) {
  var self = {
    p: function (t, o) {
      o = o || {};
      var x = b.appendParagraph(String(t));
      x.setAlignment(o.c ? DocumentApp.HorizontalAlignment.CENTER : o.r ? DocumentApp.HorizontalAlignment.RIGHT : o.j ? DocumentApp.HorizontalAlignment.JUSTIFY : DocumentApp.HorizontalAlignment.LEFT);
      var tx = x.editAsText(); tx.setFontFamily('Arial').setFontSize(Math.round(o.sz || 10)).setBold(!!o.b).setItalic(!!o.i).setForegroundColor(o.col || '#000000');
      x.setSpacingBefore(o.antes || 0).setSpacingAfter(o.a == null ? 5 : o.a).setLineSpacing(o.ls || 1.1);
      return x;
    },
    encabezado: function (titulo, subtitulo) {
      PF.ENC.forEach(function (l, i) { self.p(l, { c: true, sz: i === 2 ? 9.5 : 8.5, b: i === 2, col: i === 2 ? PF.GUINDA : PF.GRIS, a: 0 }); });
      self.p('', { a: 4 });
      self.p(titulo, { c: true, b: true, sz: 12, a: subtitulo ? 2 : 10 });
      if (subtitulo) self.p(subtitulo, { c: true, sz: 9, col: PF.GRIS, a: 10 });
    },
    pie: function () { self.p('', { a: 6 }); self.p(PF.PIE, { c: true, sz: 7, col: '#777777', a: 0 }); },
    salto: function () { b.appendPageBreak(); },
    tabla: function (filas, anchos) {
      var t = b.appendTable(filas.map(function (r) { return r.map(function (c) { return String(c == null ? '' : c); }); }));
      t.setBorderColor('#B8975A').setBorderWidth(0.5);
      for (var i = 0; i < t.getNumRows(); i++) {
        var row = t.getRow(i);
        for (var j = 0; j < row.getNumCells(); j++) {
          var c = row.getCell(j); c.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(4).setPaddingRight(4);
          c.editAsText().setFontFamily('Arial').setFontSize(9).setBold(j % 2 === 0);
          if (j % 2 === 0) c.setBackgroundColor('#F3E7EA');
          if (anchos && anchos[j]) c.setWidth(anchos[j]);
        }
      }
      return t;
    },
    seccion: function (t) { self.p(t, { b: true, sz: 9.5, col: PF.GUINDA, antes: 6, a: 3 }); },
    firmas: function (lista) {
      self.p('', { a: 14 });
      var t = b.appendTable([lista.map(function () { return '__________________________________'; })]); t.setBorderWidth(0);
      for (var j = 0; j < lista.length; j++) {
        var c = t.getRow(0).getCell(j);
        c.appendParagraph(lista[j]);
        for (var k = 0; k < c.getNumChildren(); k++) {
          var ch = c.getChild(k);
          if (ch.getType() === DocumentApp.ElementType.PARAGRAPH) ch.asParagraph().setAlignment(DocumentApp.HorizontalAlignment.CENTER);
        }
        c.editAsText().setFontFamily('Arial').setFontSize(9);
      }
    },
    opcion: function (t) { return self.p('☐  ' + t, { sz: 10, a: 6, ls: 1.15 }); },
    lugarFecha: function () { self.p('Boca del Río, Ver., a ______ de ____________________ de 20____.', { r: true, sz: 9.5, antes: 4 }); }
  };
  return self;
}

/* ---------- los formatos ---------- */
function pf_solicitud_(D, d, docs) {
  D.encabezado(d.reins ? 'SOLICITUD DE REINSCRIPCIÓN' : 'SOLICITUD DE INSCRIPCIÓN · NUEVO INGRESO', 'Periodo ' + d.periodo + ' · Ciclo escolar ' + d.ciclo);
  D.seccion('DATOS ESCOLARES');
  D.tabla([
    ['Semestre', d.semestre, 'Turno', pf_v_(d.turno, 14)],
    ['Carrera', d.carrera + (d.carreraAsignada ? '' : ' (1.ª opción)'), d.reins ? 'Número de control' : 'Número de ficha', d.reins ? pf_v_(d.control, 14) : d.ficha]
  ], [80, 170, 90, 130]);
  D.seccion('DATOS PERSONALES');
  D.tabla([
    ['Nombre', d.nombre, 'CURP', d.curp],
    ['Fecha de nacimiento', pf_v_(d.fnac, 12), 'Sexo', pf_v_(d.sexo, 10)],
    ['Entidad de nacimiento', pf_v_(d.entidad, 16), 'Teléfono', pf_v_(d.tel, 12)],
    ['Correo', pf_v_(d.correo, 22), 'Secundaria', d.reins ? '—' : pf_v_(d.secundaria, 20)],
    ['Domicilio', pf_v_(d.domicilio, 40), 'Promedio', d.reins ? '—' : pf_v_(d.promedio, 6)]
  ], [80, 170, 90, 130]);
  D.seccion('PADRE, MADRE O TUTOR');
  D.tabla([
    ['Nombre', pf_v_(d.tutor, 30), 'Parentesco', pf_v_(d.parentesco, 12)],
    ['Teléfono', pf_v_(d.telTutor, 12), 'Correo', pf_v_(d.correoTutor, 20)],
    ['Domicilio', pf_v_(d.domTutor, 40), '', '']
  ], [80, 170, 90, 130]);
  D.p('Si algún dato está mal, corrígelo a mano con letra clara; Control Escolar lo actualiza. Declaramos que la información es verdadera y que conocemos el aviso de privacidad. ' +
    'La inscripción es gratuita y no se condiciona a pagos o cuotas (NCE 1.7 y 1.8); si falta un documento se registra como pendiente (NCE 2.3).', { sz: 8.5, col: PF.GRIS, j: true, antes: 4 });
  D.firmas(['Firma del alumno(a)', 'Nombre y firma del padre, madre o tutor']);
  D.seccion('PARA USO DE CONTROL ESCOLAR');
  if (d.plantilla) D.p('{{LISTA_DOCUMENTOS}}', { sz: 9, a: 2 });
  else pf_listaEntrega_(d, docs).forEach(function (t) { D.p(t, { sz: 9, a: 2 }); });
  if (d.reins) D.p('Situación académica:  ☐ Regular   ☐ Con asignaturas o módulos por acreditar: _____ (no impide la reinscripción, NCE 3.1)', { sz: 9, antes: 6 });
  D.p('Recibió: ______________________________      Fecha: ____ / ____ / ________      Sello', { sz: 9, antes: 8 });
  D.pie();
}

function pf_convivencia_(D, d) {
  D.encabezado('CARTA DE ACEPTACIÓN DE LAS NORMAS Y ACUERDOS DE CONVIVENCIA ESCOLAR DEL CBTIS No. 190');
  D.p('Acepto haber leído y comprendido el contenido del presente documento referente a las Normas y Acuerdos de Convivencia Escolar aplicables al CBTIS No. 190, ' +
    'elaboradas con base en el respeto a la dignidad humana y a los derechos del estudiantado. Manifiesto estar de acuerdo con lo aquí establecido y con los alcances que el mismo tiene. ' +
    'Me comprometo a cumplir con las disposiciones establecidas, reconociendo y aceptando los derechos y obligaciones que la presente normativa confiere.', { j: true, a: 8 });
  D.p('Firmo de conformidad y en pleno uso de mis facultades, aceptando que en caso de que mi hijo, hija o tutorado(a) incurriera en alguna falta, se aplique, previo respeto al derecho de audiencia, ' +
    'la sanción y/o resolución determinada por el Consejo Técnico Consultivo Escolar de este plantel educativo, conforme a los principios de dignidad, no discriminación e interés superior de la niñez ' +
    'y la adolescencia establecidos en este documento.', { j: true, a: 8 });
  D.p('El texto completo de las Normas se consulta en el enlace indicado en el comprobante de ficha o en Servicios Escolares.', { sz: 8.5, col: PF.GRIS, a: 6 });
  D.seccion('PADRE, MADRE O TUTOR 1');
  D.tabla([['Nombre', pf_v_(d.tutor, 30), 'Teléfono', pf_v_(d.telTutor, 12)]], [70, 230, 70, 100]);
  D.seccion('PADRE, MADRE O TUTOR 2 (si aplica)');
  D.tabla([['Nombre', pf_v_('', 30), 'Teléfono', pf_v_('', 12)]], [70, 230, 70, 100]);
  D.seccion('ALUMNO(A)');
  D.tabla([['Nombre', d.nombre, 'Teléfono', pf_v_(d.tel, 12)], ['Semestre y grupo', d.semestre + ' · grupo ______', 'Especialidad', d.carrera]], [70, 230, 70, 100]);
  D.firmas(['Firma del padre, madre o tutor 1', 'Firma del padre, madre o tutor 2', 'Firma del alumno(a)']);
  D.lugarFecha();
  D.pie();
}

function pf_utiles_(D, d) {
  D.encabezado('CARTA DE CONSENTIMIENTO · REVISIÓN DE ÚTILES ESCOLARES', 'Protocolo para la Protección y Cuidado del Estudiantado en la Revisión de Útiles Escolares en los Planteles Federales de EMS');
  D.p((d.director ? 'C. ' + d.director.toUpperCase() + '\n' : 'C. ________________________________________\n') + 'DIRECTOR(A) DEL CBTIS No. 190 · C.C.T. 30DCT0002Z\nP R E S E N T E', { b: true, sz: 9.5, a: 8 });
  D.p('Quien suscribe, C. ' + pf_v_(d.tutor, 30) + ', en mi calidad de ' + pf_v_(d.parentesco, 12) + ' de el/la estudiante ' + d.nombre +
    ', quien cursa el ' + d.semestre + ' semestre, grupo ______, del turno ' + pf_v_(d.turno, 12) + ', de la especialidad de ' + d.carrera +
    ', manifiesto que me encuentro enterado(a) de que la Subsecretaría de Educación Media Superior cuenta con el Protocolo para la Protección y Cuidado del Estudiantado en la Revisión de Útiles Escolares, ' +
    'que se aplica como medida de prevención y protección, con total respeto a los derechos humanos del estudiantado, y que en este plantel la revisión se realiza conforme a los artículos 61 a 66 ' +
    'de las Normas y Acuerdos de Convivencia Escolar: sin revisión corporal, solo de útiles y pertenencias que el propio estudiante muestra, por personal del mismo sexo y sin exponerlo.', { j: true, a: 8 });
  D.p('Marque una opción:', { b: true, sz: 9.5 });
  D.opcion('AUTORIZO que los útiles escolares y pertenencias de mi hijo(a) o tutorado(a) sean revisados por el comité de revisión del plantel.');
  D.opcion('NO AUTORIZO la revisión por el comité, y me comprometo a revisar en privado, de manera constante, los útiles y pertenencias de mi hijo(a) o tutorado(a) para verificar que no introduzca objetos o sustancias prohibidas.');
  D.p('Me comprometo, en cualquier caso, a revisar en casa la mochila de mi hijo(a). Esta carta tiene vigencia durante los ciclos escolares ' + d.vigencia +
    ', y puedo cambiar mi decisión por escrito en Servicios Escolares. La lista de objetos permitidos y no permitidos se consulta en el enlace del comprobante.', { j: true, sz: 9.5, antes: 4 });
  D.firmas(['Nombre, firma y parentesco del padre, madre o tutor']);
  D.p('Si el alumno o alumna es mayor de edad, esta carta la firma él o ella.', { c: true, sz: 8, col: PF.GRIS });
  D.lugarFecha();
  D.pie();
}

function pf_esEnfermeria_(carrera) { return /ENFERMER/.test(cyc_norm_(carrera)); }
function pf_enfermeria_(D, d) {
  D.encabezado('ACUERDO GENERAL PARA LA ESPECIALIDAD DE ENFERMERÍA');
  D.p('El/la que suscribe, C. ' + pf_v_(d.tutor, 30) + ', en mi calidad de padre, madre o tutor(a) de el/la estudiante ' + d.nombre +
    ', quien cursa el ' + d.semestre + ' semestre del turno ' + pf_v_(d.turno, 12) + ' de la Especialidad técnica en Enfermería General, manifiesto que he leído y comprendido el:', { j: true, a: 8 });
  D.seccion('UNIFORME');
  ['Portar el uniforme institucional oficial completo: filipina blanca con logotipo de la institución y, debajo, playera de algodón blanca; pantalón azul marino y calzado 100 % negro, cerrado, con agujeta; calcetas negras o azul marino (no tines); uniforme limpio y debidamente planchado.',
    'Evitar el uso de accesorios como aretes largos o grandes, collares, pulseras y/o gorras; se permite únicamente el reloj de pulso análogo.',
    'Evitar el uso de piercings dentro de la institución.',
    'Observar una adecuada higiene personal. Hombres: barba y bigote rasurados, cabello corto, uñas cortas y limpias. Mujeres: cabello recogido tipo cebolla, uñas cortas y limpias. Ambos sin tintes de fantasía.']
    .forEach(function (t) { D.p('•  ' + t, { sz: 9.5, j: true, a: 3 }); });
  D.seccion('ÉTICA Y VALORES');
  ['Evitar el uso de palabras altisonantes.',
    'Mantener una actitud de respeto entre compañeros, autoridades educativas, docentes, personal administrativo y de servicios.',
    'Respetar y cumplir con los estatutos de la institución en la que se realicen los campos clínicos. Las inasistencias son motivo de reprobar el submódulo.',
    'Mostrar una actitud de servicio, respeto y proactividad.',
    'Evitar introducir y/o consumir bebidas embriagantes y/o estupefacientes dentro de las instalaciones de la institución y sus alrededores.']
    .forEach(function (t) { D.p('•  ' + t, { sz: 9.5, j: true, a: 3 }); });
  D.p('En caso de incumplir con los acuerdos establecidos, estoy de acuerdo en que se aplique la medida que corresponda conforme a las Normas y Acuerdos de Convivencia Escolar vigentes, previo respeto al derecho de audiencia.', { j: true, sz: 9.5, antes: 4 });
  D.firmas(['Nombre y firma del (la) estudiante', 'Nombre y firma del padre, madre o tutor(a)']);
  D.lugarFecha();
  D.pie();
}

function pf_voluntarias_(D, d) {
  D.encabezado('AUTORIZACIONES DEL PADRE, MADRE O TUTOR', 'Formato de entrega obligatoria. En cada apartado, el padre, madre o tutor marca si autoriza o no; ambas respuestas son válidas. Puede cambiar su decisión en cualquier momento, por escrito, en Servicios Escolares.');
  var datos = function () { D.tabla([['Alumno(a)', d.nombre, 'CURP', d.curp], ['Padre, madre o tutor', pf_v_(d.tutor, 30), 'Parentesco', pf_v_(d.parentesco, 12)]], [90, 200, 60, 120]); };

  D.seccion('1. USO DE IMAGEN EN MEDIOS INSTITUCIONALES');
  D.p('El CBTIS No. 190 difunde actividades académicas, culturales y deportivas en sus medios oficiales (redes sociales institucionales, página web, carteles, publicaciones y medios de la SEMS/DGETI). ' +
    'Las imágenes se usan solo con fines de difusión y promoción académica, nunca con fines comerciales, sin datos personales adicionales y respetando la dignidad y la privacidad del estudiante, ' +
    'conforme a la LGPDPPSO y a la Ley General de los Derechos de Niñas, Niños y Adolescentes.', { j: true, sz: 9.5 });
  D.opcion('SÍ AUTORIZO el uso de la imagen (fotografía o video) de mi hijo(a) o tutorado(a) en los medios institucionales descritos.');
  D.opcion('NO AUTORIZO el uso de su imagen.');

  D.seccion('2. PRIMEROS AUXILIOS PSICOLÓGICOS (PAP)');
  D.p('Como parte de las acciones de acompañamiento al bienestar integral, personal especializado en Psicología' + (d.pap ? ' de ' + d.pap : '') + ' brinda en el plantel orientación, acompañamiento y, de ser necesario, ' +
    'Primeros Auxilios Psicológicos: escucha, contención ante una crisis, orientación y estrategias iniciales para el manejo de emociones, identificación de necesidades y, en su caso, canalización ' +
    'a servicios especializados, informando al padre, madre o tutor. La información se maneja con confidencialidad, dentro de los límites de la normativa y de los protocolos de protección de niñas, ' +
    'niños y adolescentes; si existe riesgo para la integridad del estudiante se dará aviso a las personas y autoridades correspondientes. Los datos de salud se tratan con consentimiento expreso (NCE 1.6).', { j: true, sz: 9.5 });
  D.opcion('SÍ AUTORIZO que mi hijo(a) o tutorado(a) reciba orientación, acompañamiento y Primeros Auxilios Psicológicos cuando se considere necesario.');
  D.opcion('NO AUTORIZO dicha intervención.');
  D.p('En cualquier caso, ante una emergencia que ponga en riesgo la integridad del estudiante, el plantel actuará conforme a los Protocolos de Seguridad y se comunicará con los contactos registrados.', { sz: 8.5, col: PF.GRIS, j: true });

  D.salto();
  D.encabezado('AUTORIZACIONES DEL PADRE, MADRE O TUTOR (continuación)');
  D.seccion('3. TELÉFONO CELULAR');
  D.p('El uso del celular dentro del salón de clases solo se permite con autorización del profesor en turno (art. 39 de las Normas y Acuerdos de Convivencia Escolar).', { j: true, sz: 9.5 });
  D.opcion('SÍ requiero que mi hijo(a) porte su teléfono celular durante la jornada escolar. Me hago responsable de su cuidado y de su uso. Si mi hijo(a) hace un uso inadecuado de redes sociales o medios digitales ' +
    '(tomar o difundir fotografías o videos sin autorización, publicar comentarios ofensivos, memes u otros contenidos que afecten a terceros), se aplicarán las medidas previstas en las Normas, previo derecho de audiencia, ' +
    'y estoy consciente de que algunas conductas de acoso o ciberacoso pueden constituir un delito (art. 73 de las Normas).');
  D.opcion('NO requiero que porte celular durante la jornada escolar.');

  D.seccion('4. ACTIVIDADES DEPORTIVAS Y RECREATIVAS EN CANCHAS');
  D.p('Aplica al uso recreativo de las canchas (recesos, horas libres supervisadas, torneos y actividades extracurriculares), no a las actividades obligatorias de los programas de estudio. ' +
    'El Reglamento para el Uso de Canchas Deportivas se consulta en el enlace del comprobante. Toda actividad física implica riesgos propios (golpes, torceduras, caídas); el plantel supervisará las actividades ' +
    'y, ante cualquier accidente, actuará conforme a los Protocolos de Seguridad, priorizando la salud del estudiante e informando de inmediato al padre, madre o tutor (arts. 67 y 68 de las Normas).', { j: true, sz: 9.5 });
  D.opcion('SÍ AUTORIZO su participación en actividades deportivas y recreativas en las canchas del plantel. Me comprometo a que respete el reglamento, use vestimenta deportiva adecuada, ' +
    'y a mantener actualizada su cédula médica (condiciones de salud, alergias y contactos de emergencia).');
  D.opcion('NO AUTORIZO su participación en actividades recreativas en canchas.');

  D.p('', { a: 4 });
  datos();
  D.firmas(['Nombre y firma del padre, madre o tutor']);
  D.p('Si el alumno o alumna es mayor de edad, este formato lo llena y firma él o ella.', { c: true, sz: 8, col: PF.GRIS });
  D.lugarFecha();
  D.p(PF.AVISO, { c: true, sz: 7.5, col: '#777777', a: 0 });
  D.pie();
}

function pf_recoger_(D, d) {
  D.encabezado('AUTORIZACIÓN DE PERSONAS PARA CONTACTAR Y RECOGER AL ALUMNO(A)', 'Formato de entrega obligatoria, firmado por la madre, padre o tutor que inscribe. Para cambiar a una persona o un número, acude a Servicios Escolares u Orientación Educativa.');
  D.tabla([['Alumno(a)', d.nombre, 'CURP', d.curp], ['Especialidad', d.carrera, 'Semestre', d.semestre]], [90, 200, 60, 120]);
  D.seccion('CONTACTO 1 · MADRE, PADRE O TUTOR QUE AUTORIZA');
  D.tabla([['Nombre', pf_v_(d.tutor, 30), 'Parentesco', pf_v_(d.parentesco, 12)], ['Celular', pf_v_(d.telTutor, 12), 'Correo', pf_v_(d.correoTutor, 20)]], [70, 230, 70, 100]);
  D.seccion('CONTACTO 2 · ADULTO AUTORIZADO');
  D.tabla([['Nombre', pf_v_(d.c2, 30), 'Parentesco', pf_v_(d.p2, 12)], ['Celular', pf_v_(d.t2, 12), 'Identificación', '☐ INE  ☐ Otra: ________']], [70, 230, 70, 100]);
  D.seccion('CONTACTO 3 · ADULTO AUTORIZADO');
  D.tabla([['Nombre', pf_v_(d.c3, 30), 'Parentesco', pf_v_(d.p3, 12)], ['Celular', pf_v_(d.t3, 12), 'Identificación', '☐ INE  ☐ Otra: ________']], [70, 230, 70, 100]);
  D.p('', { a: 4 });
  D.p('Yo, ' + pf_v_(d.tutor, 30) + ', en mi carácter de ' + pf_v_(d.parentesco, 12).toLowerCase() + ' del alumno(a) ' + d.nombre +
    ', autorizo a las personas de los contactos 2 y 3 para que el plantel se comunique con ellas y para que puedan recoger a mi hijo(a) o tutorado(a) ' +
    'cuando yo no pueda hacerlo, presentando una identificación oficial. Autorizo también que, en una emergencia, el plantel dé la atención necesaria y avise a estos contactos.', { j: true, a: 6 });
  D.p('Me comprometo a avisar por escrito a Servicios Escolares cualquier cambio de persona o de número. El plantel solo entregará al alumno(a) a las personas registradas en este formato.', { j: true, sz: 9.5, a: 6 });
  D.firmas(['Nombre y firma de la madre, padre o tutor', 'Firma del contacto 2', 'Firma del contacto 3']);
  D.lugarFecha();
  D.p(PF.AVISO, { c: true, sz: 7.5, col: '#777777', a: 0 });
  D.pie();
}

/* ---------- lista de entrega (va en la solicitud, para Control Escolar) ---------- */
function pf_listaEntrega_(d, docs) {
  var L = docs.filter(function (x) { return !/consult/i.test(String(x.TIPO || '')); }).map(function (x) { return '☐ ' + x.DOCUMENTO; });
  return L.concat(pf_listaFormatos_(d).map(function (t) { return '☐ ' + t.replace(/\s*\(.*\)$/, ''); }));
}

/* ---------- plantillas editables ---------- */
var PF_CARPETA_PADRE = '1ThNUSN7eEo-_8z-aF6pP75NN1bCaP8gn'; // SERVICIOS ESCOLARES 2026-2030
var PF_CARPETA = 'PLANTILLAS DE FORMATOS DE INSCRIPCIÓN';
var PF_PLANTILLAS = [
  { k: 'SOL_NI', nombre: '01 Solicitud de inscripción (nuevo ingreso)', tramite: 'NUEVO INGRESO', carreras: '', build: function (D, d) { d.reins = false; pf_solicitud_(D, d, []); } },
  { k: 'SOL_RE', nombre: '02 Solicitud de reinscripción', tramite: 'REINSCRIPCIÓN', carreras: '', build: function (D, d) { d.reins = true; pf_solicitud_(D, d, []); } },
  { k: 'CONV', nombre: '03 Carta de aceptación de las Normas y Acuerdos de Convivencia', tramite: 'TODOS', carreras: '', build: pf_convivencia_ },
  { k: 'UTIL', nombre: '04 Consentimiento de revisión de útiles escolares', tramite: 'NUEVO INGRESO, REINSCRIPCIÓN', carreras: '', build: pf_utiles_ },
  { k: 'ENF', nombre: '05 Acuerdo general de la especialidad de Enfermería', tramite: 'TODOS', carreras: 'ENFERMERÍA GENERAL', build: pf_enfermeria_ },
  { k: 'AUT', nombre: '06 Autorizaciones del padre, madre o tutor (imagen, PAP, celular y canchas)', tramite: 'TODOS', carreras: '', build: pf_voluntarias_ },
  { k: 'REC', nombre: '07 Autorización de personas para contactar y recoger al alumno', tramite: 'TODOS', carreras: '', build: pf_recoger_ }
];
var PF_CAMPOS = [
  ['NOMBRE', 'Nombre completo del alumno (como en la CURP)'], ['CURP', 'CURP'], ['FICHA', 'Número de ficha'], ['NUMERO_CONTROL', 'Número de control'],
  ['CARRERA', 'Carrera asignada o 1.ª opción'], ['TURNO', 'Turno'], ['SEMESTRE', 'Semestre al que se inscribe'], ['PERIODO', 'Periodo (ej. 2027-2028-1)'],
  ['CICLO', 'Ciclo escolar'], ['VIGENCIA', 'Ciclos de vigencia (carta de útiles)'], ['FECHA_NACIMIENTO', 'Fecha de nacimiento'], ['SEXO', 'Sexo'],
  ['ENTIDAD', 'Entidad de nacimiento'], ['TELEFONO_ALUMNO', 'Teléfono del alumno'], ['CORREO_ALUMNO', 'Correo del alumno'], ['DOMICILIO', 'Domicilio del alumno'],
  ['SECUNDARIA', 'Secundaria de procedencia'], ['PROMEDIO', 'Promedio de secundaria'], ['TUTOR', 'Nombre del padre, madre o tutor'], ['PARENTESCO', 'Parentesco'],
  ['TELEFONO_TUTOR', 'Teléfono del tutor'], ['CORREO_TUTOR', 'Correo del tutor'], ['DOMICILIO_TUTOR', 'Domicilio del tutor'], ['DIRECTOR', 'Director(a) del plantel (CONFIG_GENERAL)'],
  ['CONTACTO_2', 'Nombre del contacto 2 (adulto autorizado)'], ['PARENTESCO_2', 'Parentesco del contacto 2'], ['TELEFONO_2', 'Celular del contacto 2'],
  ['CONTACTO_3', 'Nombre del contacto 3 (adulto autorizado)'], ['PARENTESCO_3', 'Parentesco del contacto 3'], ['TELEFONO_3', 'Celular del contacto 3'],
  ['PAP_INSTITUCION', 'Institución de Primeros Auxilios Psicológicos (CONFIG_GENERAL)'], ['LISTA_DOCUMENTOS', 'Lista de entrega para Control Escolar (un renglón por documento; déjalo solo en su párrafo)']
];
function pf_marcadores_() {
  var o = { plantilla: true, carreraAsignada: true };
  var mapa = { nombre: 'NOMBRE', curp: 'CURP', ficha: 'FICHA', control: 'NUMERO_CONTROL', carrera: 'CARRERA', turno: 'TURNO', semestre: 'SEMESTRE', periodo: 'PERIODO', ciclo: 'CICLO',
    vigencia: 'VIGENCIA', fnac: 'FECHA_NACIMIENTO', sexo: 'SEXO', entidad: 'ENTIDAD', tel: 'TELEFONO_ALUMNO', correo: 'CORREO_ALUMNO', domicilio: 'DOMICILIO', secundaria: 'SECUNDARIA',
    promedio: 'PROMEDIO', tutor: 'TUTOR', parentesco: 'PARENTESCO', telTutor: 'TELEFONO_TUTOR', correoTutor: 'CORREO_TUTOR', domTutor: 'DOMICILIO_TUTOR', director: 'DIRECTOR', pap: 'PAP_INSTITUCION',
    c2: 'CONTACTO_2', p2: 'PARENTESCO_2', t2: 'TELEFONO_2', c3: 'CONTACTO_3', p3: 'PARENTESCO_3', t3: 'TELEFONO_3' };
  Object.keys(mapa).forEach(function (k) { o[k] = '{{' + mapa[k] + '}}'; });
  return o;
}
function pf_valores_(d) {
  var v = function (x, n) { return pf_v_(x, n || 20); };
  return { NOMBRE: d.nombre, CURP: d.curp, FICHA: v(d.ficha, 8), NUMERO_CONTROL: v(d.control, 14), CARRERA: d.carrera + (d.carreraAsignada ? '' : ' (1.ª opción)'),
    TURNO: v(d.turno, 12), SEMESTRE: d.semestre, PERIODO: d.periodo, CICLO: d.ciclo, VIGENCIA: d.vigencia, FECHA_NACIMIENTO: v(d.fnac, 12), SEXO: v(d.sexo, 10),
    ENTIDAD: v(d.entidad, 16), TELEFONO_ALUMNO: v(d.tel, 12), CORREO_ALUMNO: v(d.correo, 22), DOMICILIO: v(d.domicilio, 40), SECUNDARIA: d.reins ? '—' : v(d.secundaria, 20),
    PROMEDIO: d.reins ? '—' : v(d.promedio, 6), TUTOR: v(d.tutor, 30), PARENTESCO: v(d.parentesco, 12), TELEFONO_TUTOR: v(d.telTutor, 12), CORREO_TUTOR: v(d.correoTutor, 20),
    DOMICILIO_TUTOR: v(d.domTutor, 40), DIRECTOR: d.director ? d.director.toUpperCase() : '________________________________________', PAP_INSTITUCION: d.pap || '________________',
    CONTACTO_2: v(d.c2, 30), PARENTESCO_2: v(d.p2, 12), TELEFONO_2: v(d.t2, 12), CONTACTO_3: v(d.c3, 30), PARENTESCO_3: v(d.p3, 12), TELEFONO_3: v(d.t3, 12) };
}

/** Ejecútala una vez desde el editor: crea la carpeta y una plantilla editable por formato */
function crearPlantillas() {
  var padre; try { padre = DriveApp.getFolderById(PF_CARPETA_PADRE); } catch (e) { var it0 = DriveApp.getFoldersByName('SERVICIOS ESCOLARES 2026-2030'); padre = it0.hasNext() ? it0.next() : DriveApp.getRootFolder(); }
  var it = padre.getFoldersByName(PF_CARPETA), carpeta = it.hasNext() ? it.next() : padre.createFolder(PF_CARPETA);
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('CONFIG_FORMATOS');
  var enc = ['ORDEN', 'CLAVE', 'FORMATO', 'ID_DOC', 'ENLACE', 'TRAMITE', 'CARRERAS', 'ACTIVO'];
  if (!sh) { sh = ss.insertSheet('CONFIG_FORMATOS'); sh.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold'); sh.setFrozenRows(1); }
  var ya = {}; cyc_tabla_('CONFIG_FORMATOS').filas.forEach(function (r) { if (r.CLAVE && r.ID_DOC) { try { DriveApp.getFileById(String(r.ID_DOC)); ya[r.CLAVE] = r; } catch (e) { } } });
  var filas = PF_PLANTILLAS.map(function (pl, i) {
    if (ya[pl.k]) { var r = ya[pl.k]; return [r.ORDEN || i + 1, pl.k, r.FORMATO, r.ID_DOC, r.ENLACE, r.TRAMITE, r.CARRERAS, r.ACTIVO || 'SI']; }
    var doc = DocumentApp.create(pl.nombre), body = doc.getBody();
    body.setMarginTop(36).setMarginBottom(36).setMarginLeft(50).setMarginRight(50);
    pl.build(pf_doc_(body), pf_marcadores_());
    try { var p0 = body.getChild(0); if (p0.getType() === DocumentApp.ElementType.PARAGRAPH && !p0.asParagraph().getText()) p0.removeFromParent(); } catch (e) { }
    doc.saveAndClose();
    var file = DriveApp.getFileById(doc.getId()); file.moveTo(carpeta);
    return [i + 1, pl.k, pl.nombre, doc.getId(), doc.getUrl(), pl.tramite, pl.carreras, 'SI'];
  });
  sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), enc.length).clearContent();
  sh.getRange(2, 1, filas.length, enc.length).setValues(filas);
  // guía de campos
  if (!carpeta.getFilesByName('00 LÉEME · Campos que se llenan solos').hasNext()) {
    var g = DocumentApp.create('00 LÉEME · Campos que se llenan solos'), gb = g.getBody();
    gb.appendParagraph('Plantillas de formatos de inscripción · CBTis No. 190').setHeading(DocumentApp.ParagraphHeading.HEADING1);
    gb.appendParagraph('Edita cada plantilla como cualquier documento. Al generar el PDF de un alumno, el sistema copia la plantilla y cambia estos campos por sus datos. ' +
      'Escríbelos exactamente así, con las dos llaves. Usa imágenes «en línea con el texto» (no flotantes) para logos o membretes, y no uses encabezado ni pie de página del documento: ' +
      'pon el membrete en el cuerpo. Para agregar o quitar formatos, para cambiar a qué trámite aplican o para qué carreras, usa la pestaña CONFIG_FORMATOS de la hoja.');
    gb.appendTable([['Campo', 'Qué pone el sistema']].concat(PF_CAMPOS.map(function (c) { return ['{{' + c[0] + '}}', c[1]]; })));
    g.saveAndClose(); DriveApp.getFileById(g.getId()).moveTo(carpeta);
  }
  Logger.log('Plantillas listas en: ' + carpeta.getUrl());
  return carpeta.getUrl();
}

/* ¿el elemento es un párrafo sin texto, sin imágenes y sin salto de página? */
function pf_esVacio_(el) {
  var T = DocumentApp.ElementType;
  if (el.getType() !== T.PARAGRAPH) return false;
  var par = el.asParagraph();
  return !par.getText().trim() && !par.findElement(T.PAGE_BREAK) && !par.findElement(T.INLINE_IMAGE);
}

/*
 * Quita los párrafos vacíos del final del documento para que no empujen
 * uno o dos renglones a una hoja nueva. Docs exige un párrafo al final
 * (sobre todo después de una tabla): ese último se deja de 1 punto.
 */
function pf_limpiarFinal_(b) {
  while (b.getNumChildren() > 1 && pf_esVacio_(b.getChild(b.getNumChildren() - 1))) {
    try { b.getChild(b.getNumChildren() - 1).removeFromParent(); } catch (e) { break; }
  }
  var ultimo = b.getChild(b.getNumChildren() - 1);
  if (pf_esVacio_(ultimo)) {
    var par = ultimo.asParagraph();
    par.setSpacingBefore(0).setSpacingAfter(0).setLineSpacing(1);
    par.editAsText().setFontSize(1);
  }
}

/* copia el contenido de una plantilla al final del documento, sin sus renglones vacíos del final */
function pf_copiar_(src, dst) {
  var T = DocumentApp.ElementType;
  var fin = src.getNumChildren();
  while (fin > 0 && pf_esVacio_(src.getChild(fin - 1))) fin--;
  for (var i = 0; i < fin; i++) {
    var el = src.getChild(i), t = el.getType();
    if (t === T.PARAGRAPH) dst.appendParagraph(el.copy().asParagraph());
    else if (t === T.LIST_ITEM) dst.appendListItem(el.copy().asListItem());
    else if (t === T.TABLE) dst.appendTable(el.copy().asTable());
  }
}
function pf_rellenar_(b, d, docs) {
  var V = pf_valores_(d);
  Object.keys(V).forEach(function (k) { b.replaceText('\\{\\{' + k + '\\}\\}', String(V[k]).replace(/\$/g, '\\$')); });
  var lista = pf_listaEntrega_(d, docs), r;
  while ((r = b.findText('\\{\\{LISTA_DOCUMENTOS\\}\\}'))) {
    var par = r.getElement().getParent(); while (par && par.getType() !== DocumentApp.ElementType.PARAGRAPH && par.getType() !== DocumentApp.ElementType.LIST_ITEM) par = par.getParent();
    if (!par) break;
    var cont = par.getParent(), idx = cont.getChildIndex(par);
    r.getElement().asText().setText(lista[0] || '');
    for (var i = 1; i < lista.length; i++) { var np = cont.insertParagraph(idx + i, lista[i]); np.editAsText().setFontSize(9).setBold(false); }
  }
}

/* ---------- arma el paquete dentro de un documento existente (después del comprobante) o en uno nuevo ---------- */
function pf_plantillasDe_(d) {
  var tramite = cyc_tramite_(d.tramite) || (d.reins ? 'REINSCRIPCION' : 'NUEVO_INGRESO'), k = cyc_norm_(d.carrera);
  return cyc_tabla_('CONFIG_FORMATOS').filas.filter(function (r) {
    if (!r.ID_DOC || /^no$/i.test(String(r.ACTIVO).trim())) return false;
    if (!cyc_aplicaTramite_(r.TRAMITE, tramite)) return false; // TRAMITE: lista separada por comas, o TODOS
    var L = String(r.CARRERAS || '').split(/[,;|]/).map(cyc_norm_).filter(String);
    return !L.length || L.indexOf(k) >= 0;
  }).sort(function (x, y) { return (+x.ORDEN || 0) - (+y.ORDEN || 0); });
}
function pf_agregarFormatos_(b, a, tipo, info) {
  var d = pf_datos_(a, tipo), docs = cyc_documentosDe_(d.carrera, info || { tramite: d.tramite }), P = pf_plantillasDe_(d);
  var reingreso = d.tramite === 'REINGRESO';
  if (P.length) {
    P.forEach(function (r) { pf_limpiarFinal_(b); b.appendPageBreak(); pf_copiar_(DocumentApp.openById(String(r.ID_DOC)).getBody(), b); });
    pf_rellenar_(b, d, docs);
  } else {
    // sin plantillas todavía: usa los textos de este archivo
    var D = pf_doc_(b);
    var salto = D.salto;
    D.salto = function () { pf_limpiarFinal_(b); salto(); };
    if (!reingreso) { D.salto(); pf_solicitud_(D, d, docs); }
    D.salto(); pf_convivencia_(D, d);
    if (!reingreso) { D.salto(); pf_utiles_(D, d); }
    if (pf_esEnfermeria_(d.carrera)) { D.salto(); pf_enfermeria_(D, d); } // Enfermería lo pide en todos los trámites
    D.salto(); pf_voluntarias_(D, d);
    D.salto(); pf_recoger_(D, d);
  }
  return pf_listaFormatos_(d);
}
function pf_listaFormatos_(d) {
  var P = pf_plantillasDe_(d);
  var solicitud = (d.reins ? 'Solicitud de reinscripción' : 'Solicitud de inscripción') + ' (ya llena: revísala y fírmala)';
  if (P.length) {
    var resto = P.filter(function (r) { return !/^SOL_/.test(String(r.CLAVE)); }).map(function (r) { return String(r.FORMATO).replace(/^\d+\s*/, ''); });
    var conSolicitud = P.some(function (r) { return /^SOL_/.test(String(r.CLAVE)); }); // reingreso no lleva solicitud
    return conSolicitud ? [solicitud].concat(resto) : resto;
  }
  var reingreso = d.tramite === 'REINGRESO';
  var L = reingreso ? [] : [solicitud];
  L.push('Carta de aceptación de las Normas y Acuerdos de Convivencia Escolar');
  if (!reingreso) L.push('Consentimiento de revisión de útiles escolares (el tutor marca si autoriza o no)');
  if (pf_esEnfermeria_(d.carrera)) L.push('Acuerdo general de la especialidad de Enfermería');
  L.push('Autorizaciones del padre, madre o tutor: imagen, Primeros Auxilios Psicológicos, celular y canchas (el tutor marca si autoriza o no)');
  L.push('Autorización de personas para contactar y recoger al alumno (firmada por el tutor y los contactos 2 y 3)');
  return L;
}

/** Reinscripción (o reimpresión): solo los formatos, en un PDF aparte */
function descargarFormatos(curp) {
  curp = String(curp || '').toUpperCase().trim();
  var a = cyc_tabla_('ALUMNOS_EXPEDIENTE').filas.filter(function (x) { return String(x.CURP).toUpperCase() === curp || (x.MATRICULA_NO_CONTROL && String(x.MATRICULA_NO_CONTROL) === curp); }).pop();
  if (!a) return { ok: false, error: 'No se encontró el registro.' };
  var tipo = String(a.MATRICULA_NO_CONTROL || '').trim() ? 'reinscripcion' : 'nuevo';
  var nombre = String(a.NOMBRE_COMPLETO_OFICIAL || '').trim();
  var doc = DocumentApp.create('Formatos ' + nombre), b = doc.getBody();
  b.setMarginTop(36).setMarginBottom(36).setMarginLeft(50).setMarginRight(50);
  pf_agregarFormatos_(b, a, tipo);
  var primero = b.getChild(0); if (primero.getType() === DocumentApp.ElementType.PARAGRAPH && !primero.asParagraph().getText()) { try { primero.removeFromParent(); } catch (e) { } }
  // quita el salto de página inicial
  for (var i = 0; i < Math.min(3, b.getNumChildren()); i++) {
    var el = b.getChild(i);
    if (el.getType() === DocumentApp.ElementType.PARAGRAPH && el.asParagraph().findElement(DocumentApp.ElementType.PAGE_BREAK)) { el.asParagraph().findElement(DocumentApp.ElementType.PAGE_BREAK).getElement().removeFromParent(); break; }
  }
  pf_limpiarFinal_(b);
  doc.saveAndClose();
  var pdf = DriveApp.getFileById(doc.getId()).getAs('application/pdf').setName('FORMATOS_' + (tipo === 'reinscripcion' ? 'REINSCRIPCION_' : 'INSCRIPCION_') + (a.MATRICULA_NO_CONTROL || a.NO_FICHA || '') + '_' + curp + '.pdf');
  var archivo = cyc_carpeta_().createFile(pdf);
  DriveApp.getFileById(doc.getId()).setTrashed(true);
  return { ok: true, nombreArchivo: archivo.getName(), pdfBase64: Utilities.base64Encode(archivo.getBlob().getBytes()) };
}