# CLAUDE.md — Sistema de Preinscripciones · Servicios Escolares CBTis No. 190

## Qué es este proyecto
Prototipo interno del Departamento de Servicios Escolares del CBTis No. 190 (DGETI, Boca del Río, Veracruz).
Permite que aspirantes, alumnos y sus tutores capturen expediente escolar y datos médicos/de emergencia,
y obtengan una ficha imprimible con la lista de documentos y formatos a entregar en ventanilla.

Responsable: Jefatura de Servicios Escolares (turno vespertino). Todo el texto de la interfaz y de los mensajes va en **español de México**, con tono institucional y claro para padres de familia.

## Arquitectura
- **Frontend** (GitHub Pages, repositorio público): `index.html`, `styles.css`, `app.js`. Sitio estático, sin frameworks ni build.
- **Backend**: Google Apps Script publicado como aplicación web (`/exec`), que expone una API JSON.
  - `doGet?action=` → `ping`, `catalogos`, `buscar`, `documentos`, `disponibilidad`, `municipios`, `localidades`
  - `doPost` → guardar/actualizar expediente, apartar la cita (`cita: {fecha, horario}`) y regresar el comprobante de ficha en PDF. El cuerpo se envía como `text/plain;charset=utf-8` (evita la verificación previa de CORS). No cambiar a `application/json`.
- **Base de datos**: Google Sheets `BD_SERVICIOS ESCOLARES_2026-2`, con estas pestañas:
  `ALUMNOS_EXPEDIENTE`, `SALUD_EMERGENCIAS`, `CITAS_PREINSCRIPCION`, `CAT_SECUNDARIAS`, `CAT_BACHILLERATOS`, `CAT_BECAS`, `CAT_CARRERAS`, `CAT_MUNICIPIOS`, `CAT_LOCALIDADES`,
  `CONFIG_GENERAL`, `CONFIG_DOCUMENTOS`, `CONFIG_FORMATOS`, `INSCRIPCIONES_PERIODO`.
- **Matrícula del periodo vs. matrícula oficial**: esta base es solo para los trámites del semestre que inicia; la matrícula oficial vive en otro archivo (exportaciones de SISEEMS).
  - `INSCRIPCIONES_PERIODO`: una fila por trámite y periodo. El formulario la escribe con `ESTATUS = PREINSCRITO`; ventanilla la cambia a `INSCRITO` (se anota `FECHA_CONFIRMACION`) o `CANCELADO`. Solo los `INSCRITO` pasan a la matrícula oficial. Un trámite ya registrado se detecta por CURP + periodo en esta pestaña.
  - `MATRICULA_REFERENCIA`: copia mínima (CURP, matrícula, nombre, semestre, grupo, turno, carrera) de la matrícula oficial, que se importa desde el menú **Servicios Escolares** de la hoja usando `CONFIG_GENERAL.MATRICULA_REFERENCIA_ID`. La columna `COTEJO_MATRICULA` de `INSCRIPCIONES_PERIODO` guarda el resultado del cotejo. Código en `apps-script/MatriculaPeriodo.gs`.
  - **Exportación a SISEEMS** (`apps-script/ExportarSISEEMS.gs`, menú *Exportar nuevos ingresos para SISEEMS*): toma los `NUEVO_INGRESO` con `ESTATUS = INSCRITO` del `PERIODO_NUEVO_INGRESO`, los cruza por CURP con `ALUMNOS_EXPEDIENTE` y genera un .xlsx con el layout de SISEEMS (hoja `TODOS`, 22 columnas; la columna A es el CCT). Las opciones de carrera usan `CAT_CARRERAS.CLAVE_SISEEMS`. Los registros incompletos no se exportan y quedan en `REVISION_SISEEMS`. Opcionales en `CONFIG_GENERAL`: `CCT`, `SISEEMS_CARPETA_ID`. La plantilla oficial trae datos reales: **nunca** se sube al repositorio.
- El código de Apps Script vive en `apps-script/` y se sincroniza con `clasp push`. **Para publicar, actualiza la implementación existente** (Implementar → Administrar implementaciones → Editar → Nueva versión) y no crees una nueva, porque eso cambia la URL `/exec`.
- Las columnas se localizan **por nombre de encabezado**, nunca por posición. No renombres encabezados de la hoja sin actualizar el código.

## Reglas de privacidad (obligatorias, LGPDPPSO)
Los datos son de menores de edad e incluyen datos sensibles de salud.
1. El repositorio es público: **nunca** subas datos reales, exportaciones de la hoja, CURP de prueba reales, tokens ni credenciales. Para pruebas usa CURP ficticias.
2. Ningún endpoint público devuelve datos de salud ni la fila completa de un alumno. La precarga solo regresa campos mínimos de identificación.
3. Un registro existente no se sobrescribe desde el formulario público sin verificación. Los cambios quedan como "pendientes de revisión".
4. El consentimiento se guarda tal como lo envió el formulario (casilla marcada, fecha y hora, versión del aviso de privacidad). Nunca se rellena con "SÍ" fijo.
5. Las vistas internas (Control Escolar, Orientación Educativa, Servicios Escolares) **no** se publican en GitHub Pages. Requieren cuenta institucional de Google (Apps Script con acceso restringido o la app de Servicios Escolares). Servicios Escolares, como jefatura, tiene acceso a toda la información.

## Reglas de negocio
- **Periodos**: formato `AAAA-AAAA-N`, por ejemplo `2026-2027-2`, siempre con guion y nunca con diagonal. Se leen de `CONFIG_GENERAL` (`PERIODO_NUEVO_INGRESO`, `PERIODO_REINSCRIPCION`) y no se escriben fijos en el código.
- **Trámites**: `NUEVO_INGRESO`, `REINSCRIPCION`, `REINGRESO` (lista cerrada; el servidor valida contra ella).
- **Semestres de reinscripción**: salen del último dígito de `PERIODO_REINSCRIPCION` y no se escriben fijos en el código.
  - Periodo `-2` (febrero–julio): se reinscribe a **2°, 4° y 6°**.
  - Periodo `-1` (agosto–enero): se reinscribe a **3° y 5°**, y 1° entra por nuevo ingreso.
  - El alumno elige el semestre que le corresponde dentro de esa lista.
- **Reingreso**: el alumno elige un solo semestre (1° a 6°). Entrega solo el "Historial académico original", la carta de Acuerdos de Convivencia y las Autorizaciones (y, en Enfermería, su Acuerdo). Si el alumno tiene baja temporal o más de 4 materias adeudadas, se bloquea el trámite en línea y se le remite a la Oficina de Control Escolar. **El dato de la BD prevalece sobre lo que declare el alumno.**
- **Reinscripción**: es solo para alumnos de este plantel. Se busca la CURP en `ALUMNOS_EXPEDIENTE` y en `MATRICULA_REFERENCIA`; si está en la matrícula, se llenan el nombre, la especialidad (que prevalece sobre la elegida, también en el servidor) y el semestre siguiente. Si no aparece, se avisa y se deja continuar para que Control Escolar lo revise. Nunca se pide escuela de procedencia.
- **Reingreso sin registro**: si la CURP no está en la base ni en la matrícula, se pregunta "¿Estudiaste antes en el CBTis 190?". Solo si contesta que no (`OTRA_ESCUELA`) se piden la escuela de procedencia y el subsistema (`DGETI`, `ESTATAL`, `OTRO_SUBSISTEMA`, `CONALEP`), y si viene de una escuela estatal o de otro subsistema se agrega "Convalidación de estudios". **CONALEP** es un subsistema separado: debe tramitar nuevo ingreso (lo bloquean `app.js` y `Codigo.gs`).
- **Nuevo ingreso**: elige 3 especialidades en orden de preferencia (`OPCION_CARRERA_1..3`, como pide SISEEMS). `CARRERA_ASIGNADA` queda vacía hasta que Control Escolar la asigne. Se guardan también `ID_SECUNDARIA` y `CCT_SECUNDARIA`.
- **Enfermería General**: requiere además el formato de la especialidad (Acuerdo general de Enfermería) en todos los trámites.
- A cada especialidad se le asigna un color de folder en la inscripción. Los formatos oficiales están en la carpeta de Drive "FORMATOS PARA REINSCRIPCIÓN 2025-2".
- La **lista de documentos** tiene una sola fuente: `CONFIG_DOCUMENTOS` y `CONFIG_FORMATOS`, consultada con `action=documentos`. El frontend no lleva una lista propia.
  - `CONFIG_DOCUMENTOS.TRAMITES` y `CONFIG_FORMATOS.TRAMITE`: lista separada por comas de `NUEVO_INGRESO`, `REINSCRIPCION`, `REINGRESO` y `OTRA_ESCUELA` (reingreso de un alumno que viene de otra escuela). Vacío o `TODOS` = todos los trámites.
  - La reinscripción no pide el expediente básico (acta, CURP, certificado de secundaria, domicilio, INE, NSS): solo fotografías, certificado médico y los formatos.
- Los **catálogos** (carreras, secundarias, bachilleratos por subsistema, becas) se cargan con `action=catalogos`. No se escriben en el HTML.
- **Concordancia de CURP**: compara las 4 primeras letras con los apellidos y nombres. Considera partículas (DE, DEL, LA…), MARÍA/JOSÉ, Ñ→X y la falta de segundo apellido (X). Solo genera una alerta y ofrece botones para corregir; no bloquea el registro.
- **Datos para SISEEMS**: estado civil, municipio de nacimiento y municipio y localidad donde vive con **claves INEGI** (de `CAT_MUNICIPIOS` y `CAT_LOCALIDADES`, que llena `cargarCatalogoInegi()` en `CatalogoInegi.gs`), CP, teléfono de casa y NSS, cada uno en su columna. El servidor valida las claves contra el catálogo; si no están, guarda solo el nombre escrito. Claves, CP, teléfonos y NSS se guardan como texto (conservan los ceros).
- **Contactos de emergencia**: 3 obligatorios. El 1 es la madre, padre o tutor que inscribe; el 2 y el 3 son adultos autorizados para que el plantel los llame y para recoger al alumno. Ninguno puede ser el alumno, ni tener su celular, ni repetirse (nombre o celular). El tutor marca la casilla de autorización; se guarda tal cual en `SALUD_EMERGENCIAS.AUTORIZA_CONTACTOS_RECOGER` y `FECHA_AUTORIZA_CONTACTOS`, y también da el valor de `CONSENTIMIENTO_ATENCION_EMERGENCIA`. La validación está en `app.js` y en `validarContactos_` de `Codigo.gs`. El paquete de formatos incluye "Autorización de personas para contactar y recoger al alumno" (plantilla `REC`).
- Los textos se guardan en MAYÚSCULAS y los correos en minúsculas. Los teléfonos llevan 10 dígitos.

## Convenciones de código
- JavaScript sin dependencias. Las funciones privadas de Apps Script terminan en `_`.
- La lógica de CURP está duplicada en `app.js` y en `Codigo.gs`. Si cambias una, cambia la otra (o centralízala en el servidor).
- Para escribir en la hoja usa una sola llamada `setValues` por fila, no `setValue` celda por celda.
- Todo valor capturado por el usuario se sanea antes de escribirlo: si empieza con `= + - @`, se antepone un apóstrofo para que Sheets no lo interprete como fórmula.
- En el DOM, los datos del usuario se insertan con `textContent` o escapados, nunca con `innerHTML` directo.
- La zona horaria del proyecto de Apps Script es `America/Mexico_City`.

## Cómo probar
1. Prueba primero contra una **copia de la hoja**, con su propia implementación de prueba. No pruebes contra la base real.
2. Abre `index.html` con un servidor local (`python3 -m http.server`) y apunta `APPS_SCRIPT_URL` a la implementación de prueba.
3. Casos mínimos: los tres tipos de trámite, CURP con apellidos invertidos, alumno sin segundo apellido, reingreso con 5 materias adeudadas, Enfermería y procedencia estatal.
