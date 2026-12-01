# Base de datos

## 1. Modelo actual (Google Sheets `BD_SERVICIOS ESCOLARES`)

Cada pestaña es una tabla. La llave natural del alumno es la **CURP**; `ID_ALUMNO` es la llave interna y `MATRICULA_NO_CONTROL` se asigna al inscribir.

```mermaid
erDiagram
  ALUMNOS_EXPEDIENTE ||--o{ INSCRIPCIONES_PERIODO : "CURP"
  ALUMNOS_EXPEDIENTE ||--o| SALUD_EMERGENCIAS : "CURP"
  ALUMNOS_EXPEDIENTE ||--o{ CITAS_PREINSCRIPCION : "CURP / NO_FICHA"
  ALUMNOS_EXPEDIENTE }o--o| CAT_SECUNDARIAS : "ID_SECUNDARIA / CCT_SECUNDARIA"
  ALUMNOS_EXPEDIENTE }o--o{ CAT_CARRERAS : "OPCION_CARRERA_1..3, CARRERA_ASIGNADA"
  INSCRIPCIONES_PERIODO }o--o| MATRICULA_REFERENCIA : "CURP (cotejo)"
  INSCRIPCIONES_PERIODO }o--|| CONFIG_GENERAL : "PERIODO"
  CONFIG_CITAS ||--o{ CITAS_PREINSCRIPCION : "FECHA + HORARIO"
  CONFIG_DOCUMENTOS }o--o{ CAT_CARRERAS : "CARRERAS"
  CONFIG_FORMATOS }o--o{ CAT_CARRERAS : "CARRERAS"

  ALUMNOS_EXPEDIENTE {
    string ID_ALUMNO PK "ALU-0001"
    string NO_FICHA "0001"
    string MATRICULA_NO_CONTROL "al inscribir"
    string CURP UK
    string ETAPA_PROCESO
    string APELLIDO_PATERNO
    string APELLIDO_MATERNO
    string NOMBRE_S
    date FECHA_NACIMIENTO
    string OPCION_CARRERA_1
    string CCT_SECUNDARIA
    string NSS
  }
  INSCRIPCIONES_PERIODO {
    string ID_MOV PK "INS-00001 / MOV-00001"
    string PERIODO "2027-2028-1"
    string CURP FK
    string TIPO "NUEVO_INGRESO | REINSCRIPCION | REINGRESO"
    string SEMESTRE
    string ESTATUS "PREINSCRITO | INSCRITO | CANCELADO"
    string ORIGEN "FORMULARIO_WEB | VENTANILLA | APP"
    string COTEJO_MATRICULA
  }
  SALUD_EMERGENCIAS {
    string ID_SALUD PK
    string CURP FK
    string TIPO_SANGRE
    string ALERGIAS
    string CONSENTIMIENTO_DATOS_PERSONALES
  }
  CITAS_PREINSCRIPCION {
    string ID_CITA PK
    string CURP FK
    date FECHA_CITA
    string HORARIO_CITA
    string ESTADO_CITA
  }
  MATRICULA_REFERENCIA {
    string CURP PK
    string MATRICULA
    string SEMESTRE
    string GRUPO
    string CARRERA
  }
  CAT_CARRERAS {
    string ID_CARRERA PK
    string NOMBRE_CARRERA
    string CLAVE_SISEEMS
    string COLOR_FOLDER
  }
```

### Diccionario de datos

**ALUMNOS_EXPEDIENTE** — un renglón por persona (aspirante o alumno) del proceso de inscripciones.

| Columna | Tipo | Descripción / regla |
|---|---|---|
| ID_ALUMNO | texto `ALU-0000` | Llave interna, consecutiva. |
| NO_FICHA | texto `0000` | Folio de la ficha de preinscripción. |
| MATRICULA_NO_CONTROL | texto (14 dígitos) | Número de control; se llena al inscribir. |
| CURP | texto (18) | Única. Valida formato y dígito verificador; concordancia con nombre (alerta, no bloquea). |
| ETAPA_PROCESO | texto | `Preinscrito / Ficha`, `Documentos completos`, `Presentó examen`, `Aceptado`, `Inscrito`, `No aceptado`, `Desistió / baja`, `Alumno activo`. |
| ESTATUS_VALIDACION | texto | `Pendiente revisión`, `Capturado en ventanilla`, `Padrón`. |
| ALERTA_CONCORDANCIA_CURP | texto | `CONCUERDA`, `APELLIDOS_INVERTIDOS`, `NO_CONCUERDA`. |
| ESTATUS_DOCUMENTACION | texto | `Pendiente entrega` / `Completa`. |
| APELLIDO_PATERNO, APELLIDO_MATERNO, NOMBRE_S, NOMBRE_COMPLETO_OFICIAL | texto MAYÚSCULAS | Sin segundo apellido: vacío (la CURP lleva X). |
| NOMBRE_ELEGIDO | texto | Nombre con el que pide ser llamado. |
| FECHA_NACIMIENTO, EDAD_ACTUAL, SEXO_CURP, ENTIDAD_NACIMIENTO | | Se derivan de la CURP. |
| SEMESTRE_ACTUAL, TURNO, CARRERA_ASIGNADA | | Se llenan al inscribir. |
| OPCION_CARRERA_1..3 | texto | Nombre de carrera de CAT_CARRERAS. |
| ID_SECUNDARIA, CCT_SECUNDARIA, NOMBRE_SECUNDARIA_CAPTURADO, TIPO_SECUNDARIA, SOSTENIMIENTO_SECUNDARIA, PROMEDIO_SECUNDARIA | | Procedencia. |
| CORREO_ALUMNO (minúsculas), TEL_ALUMNO_10D, TEL_CASA_10D | | Teléfonos de 10 dígitos. |
| CALLE_NUMERO_ALUMNO, COLONIA_FRACC_ALUMNO, CP_ALUMNO, CP_MUNICIPIO_ESTADO_ALUMNO | | Domicilio. |
| ESTADO_CIVIL | texto | `SOLTERO` (= 1 en SISEEMS); demás códigos por confirmar. |
| CLAVE_ESTADO_NAC, CLAVE_MUNICIPIO_NAC, MUNICIPIO_NACIMIENTO, CLAVE_ESTADO_VIVE, CLAVE_MUNICIPIO_VIVE, MUNICIPIO_VIVE, CLAVE_LOCALIDAD_VIVE, LOCALIDAD_VIVE | | Claves INEGI (SISEEMS). |
| NSS | texto (11) | Número de Seguridad Social (IMSS). |
| NOMBRE_TUTOR_1, PARENTESCO_TUTOR_1, TEL_TUTOR_1_10D, CORREO_TUTOR_1, MISMA_DIRECCION_TUTOR, DIRECCION_TUTOR_1 | | Tutor principal. |
| TIENE_BECA, NOMBRE_BECA | | De CAT_BECAS. |
| FECHA_REGISTRO, ULTIMA_ACTUALIZACION, CICLO_INGRESO, PERIODO_ULTIMA_INSCRIPCION | | Control. |

**INSCRIPCIONES_PERIODO** — un renglón por trámite y periodo (la "matrícula del periodo").

| Columna | Descripción |
|---|---|
| ID_MOV | `INS-#####` (formulario) o `MOV-#####` (app). |
| PERIODO, CICLO, SEMESTRE_DEL_CICLO | `2027-2028-1` → ciclo `2027-2028`, semestre del ciclo `1` (agosto–enero) o `2` (febrero–julio). |
| CURP, MATRICULA_NO_CONTROL, NOMBRE_COMPLETO_OFICIAL | Identificación. |
| TIPO | `NUEVO_INGRESO`, `REINSCRIPCION`, `REINGRESO`. |
| SEMESTRE, TURNO, CARRERA, GRUPO | Destino del trámite. |
| ESTATUS | `PREINSCRITO` → `INSCRITO` o `CANCELADO`. |
| FECHA_SOLICITUD, FECHA_CONFIRMACION | Fechas del trámite. |
| ORIGEN | `FORMULARIO_WEB`, `VENTANILLA`, `APP`. |
| OBSERVACIONES, COTEJO_MATRICULA | `COINCIDE`, `DIFERENCIAS`, `NO ESTÁ EN MATRÍCULA`, `NUEVO INGRESO`. |

**SALUD_EMERGENCIAS** (datos sensibles): ID_SALUD, CURP, CICLO_ACTUALIZACION, FECHA_ACTUALIZACION, CONTACTO_EMERG_1..3 (NOMBRE, PARENTESCO, TEL_10D), TIENE_CONDICION_MEDICA, ENFERMEDADES_CRONICAS, ALERGIAS, MEDICAMENTOS_USO_REGULAR, RESTRICCIONES_MEDICAS, DISCAPACIDAD_CONDICION_NEURO, PROTOCOLO_ACCION_INMEDIATA, TIPO_SANGRE, INSTITUCION_AFILIACION, NO_AFILIACION, HOSPITAL_ATENCION_ALTERNA, CONSENTIMIENTO_DATOS_PERSONALES, CONSENTIMIENTO_ATENCION_EMERGENCIA, NOMBRE_FIRMANTE_TUTOR, NOMBRE_FIRMANTE_ALUMNO.

**CITAS_PREINSCRIPCION**: ID_CITA, CURP, NO_FICHA, FECHA_CITA, HORARIO_CITA, ESTADO_CITA, MOTIVO_REPROGRAMACION, FECHA_CREACION. Cupos en **CONFIG_CITAS** (FECHA, HORARIO, CUPO, ACTIVO).

**MATRICULA_REFERENCIA** (copia mínima de la matrícula oficial): CURP, MATRICULA, APELLIDO_PATERNO, APELLIDO_MATERNO, NOMBRE_S, SEMESTRE, GRUPO, TURNO, CARRERA, HOJA_ORIGEN, FECHA_IMPORTACION.

**Catálogos**: CAT_CARRERAS (ID_CARRERA, NOMBRE_CARRERA, ACTIVA, COLOR_FOLDER, CLAVE_SISEEMS) · CAT_SECUNDARIAS (ID_SECUNDARIA, CCT, NOMBRE_OFICIAL_SECUNDARIA, TIPO_SECUNDARIA, SOSTENIMIENTO, MUNICIPIO) · CAT_BACHILLERATOS (NOMBRE_ESCUELA, SUBSISTEMA, ACTIVO, CCT, VERIFICACION) · CAT_BECAS (NOMBRE_BECA, NIVEL, ACTIVO, VERIFICACION).

**Configuración**: CONFIG_GENERAL (CLAVE, VALOR: PERIODO_NUEVO_INGRESO, PERIODO_REINSCRIPCION, LUGAR, INDICACIONES, ENVIAR_CORREO, INCLUIR_FORMATOS, MATRICULA_REFERENCIA_ID, CCT, SISEEMS_CARPETA_ID…) · CONFIG_DOCUMENTOS (ORDEN, DOCUMENTO, ORIGINAL, COPIAS, ESPECIFICACIONES, OBLIGATORIO, CLAVE_APP, CARRERAS, TIPO, ENLACE_FORMATO, TRAMITES) · CONFIG_FORMATOS (ORDEN, CLAVE, FORMATO, ID_DOC, ENLACE, TRAMITE, CARRERAS, ACTIVO).

## 2. Layout SISEEMS (matrícula oficial)

Hoja `TODOS`, 22 columnas, en este orden. La primera columna no lleva encabezado y contiene la CCT del plantel (`30DCT0002Z`).

| # | Encabezado | Origen en la base | Formato |
|---|---|---|---|
| 1 | *(vacío)* | CONFIG_GENERAL.CCT | texto |
| 2 | NOMBRE | NOMBRE_S | texto MAYÚSCULAS |
| 3 | APATERNO | APELLIDO_PATERNO | texto |
| 4 | AMATERNO | APELLIDO_MATERNO | texto |
| 5 | FECHA_NACIMIENTO | FECHA_NACIMIENTO (o CURP) | fecha dd/mm/aaaa |
| 6 | CURP | CURP | texto |
| 7 | ECIVIL | ESTADO_CIVIL | número (SOLTERO = 1) |
| 8 | CLAVE_ESTADO_NAC | CLAVE_ESTADO_NAC | número |
| 9 | CLAVE_MUNICIPIO_NAC | CLAVE_MUNICIPIO_NAC | número |
| 10 | CLAVE_ESTADO_VIVE | CLAVE_ESTADO_VIVE | número |
| 11 | CLAVE_MUNICIPIO_VIVE | CLAVE_MUNICIPIO_VIVE | número |
| 12 | CLAVE_LOCALIDAD_VIVE | CLAVE_LOCALIDAD_VIVE | texto 3 dígitos (`001`) |
| 13 | COLONIA_VIVE | COLONIA_FRACC_ALUMNO | texto |
| 14 | CALLE_VIVE | CALLE_NUMERO_ALUMNO | texto |
| 15 | CP_VIVE | CP_ALUMNO | número |
| 16 | TEL_CASA | TEL_CASA_10D | número |
| 17 | CELULAR | TEL_ALUMNO_10D | número |
| 18 | CORREO | CORREO_ALUMNO | minúsculas |
| 19–21 | 1RA / 2DA / 3RA OPCION | OPCION_CARRERA_1..3 → CAT_CARRERAS.CLAVE_SISEEMS | texto (`3092100001-22_25`) |
| 22 | NUMERO SEGURIDAD SOCIAL (NSS) | NSS | texto |

Obligatorios para exportar: NOMBRE, APATERNO, FECHA_NACIMIENTO, CURP, ECIVIL, claves INEGI (5), CP_VIVE, 1RA OPCION. Solo se exportan nuevos ingresos con `ESTATUS = INSCRITO` del `PERIODO_NUEVO_INGRESO`; los incompletos quedan en `REVISION_SISEEMS` (Apps Script) o en la lista "Por completar" (app).

## 3. Modelo propuesto para el sistema interno

Normaliza la hoja en entidades y separa lo que hoy está repetido entre la hoja y la app. DDL de referencia en [esquema_propuesto.sql](esquema_propuesto.sql).

```mermaid
erDiagram
  PERSONA ||--o{ TUTOR : "tiene"
  PERSONA ||--o| DOMICILIO : "vive en"
  PERSONA ||--o| SALUD : "datos sensibles"
  PERSONA ||--o{ CONTACTO_EMERGENCIA : ""
  PERSONA ||--o{ TRAMITE : "solicita"
  PERSONA ||--o| ALUMNO : "al inscribirse"
  TRAMITE }o--|| PERIODO : "en"
  TRAMITE ||--o{ TRAMITE_OPCION : "opciones de carrera"
  TRAMITE_OPCION }o--|| CARRERA : ""
  TRAMITE ||--o| CITA : "aparta"
  CITA }o--|| CUPO_CITA : ""
  TRAMITE ||--o{ DOCUMENTO_ENTREGADO : ""
  DOCUMENTO_ENTREGADO }o--|| DOCUMENTO_REQUERIDO : ""
  TRAMITE ||--o{ BITACORA : "cambios de estatus"
  ALUMNO ||--|| EXPEDIENTE : ""
  ALUMNO ||--o{ INSCRIPCION : "por periodo"
  INSCRIPCION }o--|| PERIODO : ""
  INSCRIPCION }o--o| GRUPO : ""
  GRUPO }o--|| CARRERA : ""
  EXPEDIENTE ||--o{ NOTA_OFICINA : "Control Escolar, Orientación, Psicopedagógico"
  ALUMNO ||--o{ MOVIMIENTO : "bajas, cambios"
  PERSONA }o--o| ESCUELA_PROCEDENCIA : ""
  USUARIO ||--o{ BITACORA : "autor"
  USUARIO }o--|| ROL : ""

  PERSONA {
    uuid id PK
    char18 curp UK
    text apellido_paterno
    text apellido_materno
    text nombres
    date fecha_nacimiento
    char1 sexo
    smallint estado_civil
    char2 clave_estado_nac
    char3 clave_municipio_nac
    text nss
  }
  TRAMITE {
    uuid id PK
    uuid persona_id FK
    text periodo_id FK
    text tipo "NUEVO_INGRESO|REINSCRIPCION|REINGRESO"
    text estatus "PREINSCRITO|INSCRITO|CANCELADO"
    text origen "FORMULARIO_WEB|VENTANILLA|APP"
    text no_ficha
    smallint semestre_destino
  }
  ALUMNO {
    uuid id PK
    uuid persona_id FK
    char14 numero_control UK
    text estatus "ACTIVO|BAJA_TEMPORAL|BAJA_DEFINITIVA|EGRESADO"
  }
  PERIODO {
    text id PK "2027-2028-1"
    text ciclo
    smallint semestre_del_ciclo
  }
  CARRERA {
    smallint id PK
    text nombre
    text clave_siseems
    text color_folder
  }
```

Correspondencia hoja → tablas propuestas:

| Hoja (columna) | Tabla propuesta |
|---|---|
| ALUMNOS_EXPEDIENTE (identificación, INEGI, NSS, estado civil) | `persona` |
| ALUMNOS_EXPEDIENTE (calle, colonia, CP, claves INEGI vive) | `domicilio` |
| ALUMNOS_EXPEDIENTE (tutor 1) | `tutor` |
| ALUMNOS_EXPEDIENTE (opciones de carrera) | `tramite_opcion` |
| ALUMNOS_EXPEDIENTE (secundaria) | `escuela_procedencia` + `persona.escuela_procedencia_id` |
| INSCRIPCIONES_PERIODO | `tramite` (preinscripción) e `inscripcion` (al confirmar) |
| SALUD_EMERGENCIAS | `salud` + `contacto_emergencia` (cifrada) |
| CITAS_PREINSCRIPCION / CONFIG_CITAS | `cita` / `cupo_cita` |
| CONFIG_DOCUMENTOS / CONFIG_FORMATOS | `documento_requerido` |
| Casillas de documentos de la app | `documento_entregado` |
| Base interna de la app: `expedientes` | `expediente` + `nota_oficina` |
| Base interna: `alumnos` (padrón) | `alumno` + `inscripcion` + `grupo` |
| Base interna: `movimientos`, `bajas` | `movimiento` |
| MATRICULA_REFERENCIA | Desaparece: la matrícula vive en `alumno` + `inscripcion`; SISEEMS se genera con una consulta. |
