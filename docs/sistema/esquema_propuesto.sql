-- Esquema de referencia (PostgreSQL 15+) para el sistema interno de Servicios Escolares · CBTis No. 190.
-- Sale del prototipo en Google Sheets (ver BASE_DE_DATOS.md). Es un punto de partida para el equipo de desarrollo, no una migración lista.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ───────── Catálogos y configuración ─────────
CREATE TABLE periodo (
  id                 text PRIMARY KEY CHECK (id ~ '^\d{4}-\d{4}-[12]$'),   -- 2027-2028-1
  ciclo              text NOT NULL,
  semestre_del_ciclo smallint NOT NULL CHECK (semestre_del_ciclo IN (1,2)),
  es_nuevo_ingreso   boolean NOT NULL DEFAULT false,
  es_reinscripcion   boolean NOT NULL DEFAULT false
);

CREATE TABLE carrera (
  id            smallserial PRIMARY KEY,
  nombre        text NOT NULL UNIQUE,
  clave_siseems text,
  color_folder  text,
  activa        boolean NOT NULL DEFAULT true
);

CREATE TABLE escuela_procedencia (
  id           serial PRIMARY KEY,
  cct          text UNIQUE,
  nombre       text NOT NULL,
  nivel        text NOT NULL CHECK (nivel IN ('SECUNDARIA','BACHILLERATO')),
  tipo         text,
  sostenimiento text,
  subsistema   text CHECK (subsistema IN ('DGETI','ESTATAL','OTRO_SUBSISTEMA','CONALEP')),
  municipio    text
);

CREATE TABLE beca (id serial PRIMARY KEY, nombre text NOT NULL, nivel text, activa boolean DEFAULT true);

CREATE TABLE documento_requerido (
  id          serial PRIMARY KEY,
  orden       smallint,
  nombre      text NOT NULL,
  original    boolean, copias smallint,
  especificaciones text,
  obligatorio boolean NOT NULL DEFAULT true,
  tramites    text[] NOT NULL,          -- NUEVO_INGRESO, REINSCRIPCION, REINGRESO, OTRA_ESCUELA
  carreras    smallint[],               -- NULL = todas
  enlace_formato text
);

CREATE TABLE configuracion (clave text PRIMARY KEY, valor text);

-- ───────── Personas ─────────
CREATE TABLE persona (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curp               char(18) NOT NULL UNIQUE,
  apellido_paterno   text NOT NULL,
  apellido_materno   text,
  nombres            text NOT NULL,
  nombre_elegido     text,
  fecha_nacimiento   date NOT NULL,
  sexo               char(1) CHECK (sexo IN ('H','M','X')),
  estado_civil       smallint,          -- código SISEEMS (1 = soltero)
  clave_estado_nac   char(2),
  clave_municipio_nac char(3),
  nss                char(11),
  correo             text CHECK (correo = lower(correo)),
  telefono           char(10),
  telefono_casa      char(10),
  escuela_procedencia_id int REFERENCES escuela_procedencia(id),
  promedio_procedencia numeric(4,2),
  alerta_concordancia text,             -- CONCUERDA | APELLIDOS_INVERTIDOS | NO_CONCUERDA
  creado             timestamptz NOT NULL DEFAULT now(),
  actualizado        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE domicilio (
  persona_id          uuid PRIMARY KEY REFERENCES persona(id) ON DELETE CASCADE,
  calle_numero        text, colonia text, cp char(5),
  clave_estado        char(2), clave_municipio char(3), clave_localidad char(4),
  municipio           text, localidad text
);

CREATE TABLE tutor (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id  uuid NOT NULL REFERENCES persona(id) ON DELETE CASCADE,
  orden       smallint NOT NULL DEFAULT 1,
  nombre      text NOT NULL, parentesco text, telefono char(10), correo text, ocupacion text,
  misma_direccion boolean, direccion text
);

-- Datos sensibles: cifrar en reposo y restringir por rol.
CREATE TABLE salud (
  persona_id   uuid PRIMARY KEY REFERENCES persona(id) ON DELETE CASCADE,
  ciclo_actualizacion text, actualizado timestamptz,
  tiene_condicion boolean, enfermedades_cronicas text, alergias text, medicamentos text,
  restricciones text, discapacidad_condicion_neuro text, protocolo_accion text,
  tipo_sangre text, institucion_afiliacion text, no_afiliacion text, hospital_alterno text,
  consentimiento_datos boolean NOT NULL, consentimiento_emergencia boolean NOT NULL,
  consentimiento_fecha timestamptz NOT NULL, aviso_privacidad_version text NOT NULL,
  firmante_tutor text, firmante_alumno text
);
CREATE TABLE contacto_emergencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id uuid NOT NULL REFERENCES persona(id) ON DELETE CASCADE,
  orden smallint NOT NULL, nombre text NOT NULL, parentesco text, telefono char(10)
);

-- ───────── Trámites del periodo (antes INSCRIPCIONES_PERIODO) ─────────
CREATE TABLE tramite (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio         text UNIQUE,                       -- INS-00001
  no_ficha      text,
  persona_id    uuid NOT NULL REFERENCES persona(id),
  periodo_id    text NOT NULL REFERENCES periodo(id),
  tipo          text NOT NULL CHECK (tipo IN ('NUEVO_INGRESO','REINSCRIPCION','REINGRESO')),
  semestre_destino smallint CHECK (semestre_destino BETWEEN 1 AND 6),
  turno         text CHECK (turno IN ('MATUTINO','VESPERTINO')),
  estatus       text NOT NULL DEFAULT 'PREINSCRITO' CHECK (estatus IN ('PREINSCRITO','INSCRITO','CANCELADO')),
  etapa         text,                              -- detalle de oficina: Documentos completos, Aceptado…
  origen        text NOT NULL CHECK (origen IN ('FORMULARIO_WEB','VENTANILLA','APP')),
  cotejo_matricula text,
  fecha_solicitud timestamptz NOT NULL DEFAULT now(),
  fecha_confirmacion timestamptz,
  observaciones text,
  pendiente_revision jsonb,                        -- cambios enviados por el público sin aplicar
  UNIQUE (persona_id, periodo_id, tipo)
);
CREATE TABLE tramite_opcion (
  tramite_id uuid REFERENCES tramite(id) ON DELETE CASCADE,
  orden smallint CHECK (orden BETWEEN 1 AND 3),
  carrera_id smallint NOT NULL REFERENCES carrera(id),
  PRIMARY KEY (tramite_id, orden)
);
CREATE TABLE cupo_cita (fecha date, horario text, cupo smallint NOT NULL, activo boolean DEFAULT true, PRIMARY KEY (fecha, horario));
CREATE TABLE cita (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tramite_id uuid NOT NULL REFERENCES tramite(id) ON DELETE CASCADE,
  fecha date NOT NULL, horario text NOT NULL,
  estado text NOT NULL DEFAULT 'AGENDADA', motivo_reprogramacion text,
  creado timestamptz DEFAULT now(),
  FOREIGN KEY (fecha, horario) REFERENCES cupo_cita(fecha, horario)
);
CREATE TABLE documento_entregado (
  tramite_id uuid REFERENCES tramite(id) ON DELETE CASCADE,
  documento_id int REFERENCES documento_requerido(id),
  entregado boolean NOT NULL DEFAULT false, fecha date, observaciones text,
  PRIMARY KEY (tramite_id, documento_id)
);

-- ───────── Alumnos, inscripciones y expediente ─────────
CREATE TABLE grupo (
  id serial PRIMARY KEY, periodo_id text REFERENCES periodo(id),
  semestre smallint NOT NULL, letra text, turno text NOT NULL, carrera_id smallint REFERENCES carrera(id),
  UNIQUE (periodo_id, semestre, letra, turno)
);
CREATE TABLE alumno (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id uuid NOT NULL UNIQUE REFERENCES persona(id),
  numero_control char(14) NOT NULL UNIQUE,
  generacion text,
  estatus text NOT NULL DEFAULT 'ACTIVO' CHECK (estatus IN ('ACTIVO','BAJA_TEMPORAL','BAJA_DEFINITIVA','EGRESADO')),
  materias_adeudadas smallint DEFAULT 0
);
-- Materias adeudadas (app v120: expedientes/<control>.ce.adeudadas). Fuente única; alumno.materias_adeudadas se calcula de aquí.
CREATE TABLE plan_estudios (
  id serial PRIMARY KEY, nombre text NOT NULL,          -- p. ej. MCCEMS 2023
  generacion_desde text, generacion_hasta text           -- generaciones a las que aplica
);
CREATE TABLE asignatura (
  id serial PRIMARY KEY, plan_id int REFERENCES plan_estudios(id),
  semestre smallint NOT NULL CHECK (semestre BETWEEN 1 AND 6), carrera_id smallint REFERENCES carrera(id), -- NULL = tronco común
  nombre text NOT NULL, UNIQUE (plan_id, semestre, carrera_id, nombre)
);
CREATE TABLE materia_adeudada (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_id uuid NOT NULL REFERENCES alumno(id),
  asignatura_id int REFERENCES asignatura(id), asignatura_texto text, -- texto mientras no exista el catálogo
  semestre smallint, periodo_reprobada text,             -- notación SISEEMS, p. ej. 2-2025
  via text CHECK (via IN ('Pendiente de definir','Examen extraordinario','Curso intersemestral','Recursamiento','Asesorías / regularización')),
  estado text NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','En curso','Acreditada','No acreditada')),
  fecha date, calificacion text,
  actualizado timestamptz NOT NULL DEFAULT now(), actualizado_por text
);
CREATE TABLE inscripcion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_id uuid NOT NULL REFERENCES alumno(id),
  periodo_id text NOT NULL REFERENCES periodo(id),
  tramite_id uuid REFERENCES tramite(id),
  semestre smallint NOT NULL, grupo_id int REFERENCES grupo(id), turno text, carrera_id smallint REFERENCES carrera(id),
  tipo text NOT NULL,              -- NUEVO_INGRESO, REINSCRIPCION, REINGRESO, PORTABILIDAD, REVALIDACION, REPETIDOR
  fecha timestamptz NOT NULL DEFAULT now(),
  UNIQUE (alumno_id, periodo_id)
);
CREATE TABLE movimiento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_id uuid NOT NULL REFERENCES alumno(id),
  tipo text NOT NULL,              -- BAJA_TEMPORAL, BAJA_DEFINITIVA, CAMBIO_GRUPO, CAMBIO_TURNO…
  fecha date NOT NULL, motivo text, autor uuid
);
CREATE TABLE expediente (
  alumno_id uuid PRIMARY KEY REFERENCES alumno(id),
  carpeta_archivos text,           -- ruta en el almacenamiento del servidor
  situacion_academica text, beca_id int REFERENCES beca(id),
  creado timestamptz DEFAULT now()
);
CREATE TABLE nota_oficina (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumno_id uuid NOT NULL REFERENCES alumno(id),
  oficina text NOT NULL CHECK (oficina IN ('SERVICIOS_ESCOLARES','CONTROL_ESCOLAR','ORIENTACION','PSICOPEDAGOGICO')),
  texto text NOT NULL, autor uuid, creado timestamptz DEFAULT now()
);

-- ───────── Usuarios y bitácora ─────────
CREATE TABLE rol (id text PRIMARY KEY);   -- JEFATURA, CONTROL_ESCOLAR, ORIENTACION, PSICOPEDAGOGICO, VINCULACION, CONSULTA
CREATE TABLE usuario (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), correo text UNIQUE NOT NULL, nombre text, rol_id text REFERENCES rol(id), activo boolean DEFAULT true);
CREATE TABLE bitacora (
  id bigserial PRIMARY KEY, usuario_id uuid REFERENCES usuario(id), tabla text NOT NULL, registro_id text NOT NULL,
  accion text NOT NULL, antes jsonb, despues jsonb, creado timestamptz DEFAULT now()
);

-- ───────── Bitácora de Orientación (v125) ─────────
CREATE TABLE orientacion_registro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('CONTACTO','EMERGENTE','ACCION','PENDIENTE','CITA','RECORDATORIO','ATENCION')),
  estado_cita text CHECK (estado_cita IN ('PROGRAMADA','ASISTIO','NO_ASISTIO','REPROGRAMADA','CANCELADA')), -- solo CITA (fecha/hora = de la cita)
  origen_tipo text, origen_id text,                    -- CANALIZACION | REPORTE | CITA (reprogramación)
  alumno_control text, alumno_nombre text,            -- opcional en PENDIENTE
  fecha date NOT NULL, hora time,
  caso_id uuid REFERENCES orientacion_registro(id),   -- contactos y pendientes de un caso emergente
  asunto text, notas text,
  medio text, persona text, telefono text, resultado text, intento boolean DEFAULT false,
  limite date, hecho_fecha date, hecho_hora time, hecho_nota text, hecho_por uuid REFERENCES usuario(id),
  registro_por uuid REFERENCES usuario(id), creado timestamptz DEFAULT now(), editado timestamptz
);
CREATE INDEX orientacion_registro_alumno ON orientacion_registro(alumno_control, fecha);
CREATE INDEX orientacion_registro_pend ON orientacion_registro(tipo) WHERE tipo='PENDIENTE' AND hecho_fecha IS NULL;

-- ───────── Agenda de eventos (Servicios Escolares y Vinculación) ─────────
CREATE TABLE area_plantel (id serial PRIMARY KEY, nombre text UNIQUE NOT NULL, activo boolean DEFAULT true);
CREATE TABLE evento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), titulo text NOT NULL, fecha date NOT NULL, hora_inicio time, hora_fin time,
  lugar text, area_id int REFERENCES area_plantel(id), area_texto text, responsable text, -- texto unido; detalle en evento_responsable
  descripcion text,
  departamento text NOT NULL CHECK (departamento IN ('SERVICIOS_ESCOLARES','VINCULACION','AMBOS')),
  turno text NOT NULL DEFAULT 'AMBOS' CHECK (turno IN ('MATUTINO','VESPERTINO','AMBOS')),
  estado text NOT NULL DEFAULT 'PROGRAMADO' CHECK (estado IN ('PROGRAMADO','HECHO','CANCELADO')),
  motivo_cancelacion text, hecho_en timestamptz, creado_por uuid REFERENCES usuario(id),
  creado timestamptz DEFAULT now(), actualizado timestamptz DEFAULT now(),
  CHECK (hora_fin IS NULL OR hora_inicio IS NULL OR hora_fin >= hora_inicio)
);
CREATE TABLE evento_requerimiento (id bigserial PRIMARY KEY, evento_id uuid REFERENCES evento(id) ON DELETE CASCADE, orden smallint, descripcion text NOT NULL, listo boolean DEFAULT false);
CREATE TABLE pendiente (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), texto text NOT NULL, fecha_limite date, departamento text NOT NULL, turno text NOT NULL DEFAULT 'AMBOS', hecho boolean DEFAULT false, creado_por uuid REFERENCES usuario(id), creado timestamptz DEFAULT now(), actualizado timestamptz DEFAULT now());
CREATE TABLE evento_responsable (evento_id uuid REFERENCES evento(id) ON DELETE CASCADE, tipo text NOT NULL CHECK (tipo IN ('DEPARTAMENTO','DOCENTE','OTRO')), nombre text NOT NULL, PRIMARY KEY (evento_id, nombre));
CREATE TABLE pendiente_recurrente (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), texto text NOT NULL,
  frecuencia text NOT NULL CHECK (frecuencia IN ('diaria','semanal','quincenal','mensual')), dias_semana smallint[], dia_mes smallint CHECK (dia_mes BETWEEN 1 AND 31),
  desde date NOT NULL, turno text, departamento text NOT NULL, activo boolean NOT NULL DEFAULT true,
  creado_por uuid REFERENCES usuario(id), creado timestamptz DEFAULT now(), actualizado timestamptz DEFAULT now());
CREATE TABLE pendiente_recurrente_hecho (recurrente_id uuid REFERENCES pendiente_recurrente(id) ON DELETE CASCADE, fecha date NOT NULL,
  hecho_por uuid REFERENCES usuario(id), hecho timestamptz DEFAULT now(), PRIMARY KEY (recurrente_id, fecha));
CREATE TABLE bitacora_diaria (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), fecha date NOT NULL, hora time,
  quien text CHECK (quien IN ('padre','alumno','docente','directivo','personal','externo')), medio text, persona text, parentesco text,
  alumno_control text, alumno_nombre text, asunto text NOT NULL, detalle text, acuerdos text,
  estado text NOT NULL DEFAULT 'atendido' CHECK (estado IN ('atendido','pendiente','canalizado')), canalizado_a text, pendiente_id uuid,
  creado_por uuid REFERENCES usuario(id), creado timestamptz DEFAULT now(), actualizado timestamptz DEFAULT now());
CREATE TABLE bitacora_seguimiento (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bitacora_id uuid NOT NULL REFERENCES bitacora_diaria(id) ON DELETE CASCADE,
  fecha date NOT NULL, hora time, texto text NOT NULL, pendiente_texto text, creado_por uuid REFERENCES usuario(id), creado timestamptz DEFAULT now());
-- pendiente.bitacora_id uuid REFERENCES bitacora_diaria(id): liga un pendiente de la agenda con su entrada de la bitácora.
CREATE INDEX bitacora_diaria_fecha ON bitacora_diaria(fecha); CREATE INDEX bitacora_diaria_alumno ON bitacora_diaria(alumno_control);
CREATE TABLE anotacion (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), texto text NOT NULL, departamento text NOT NULL, creado_por uuid REFERENCES usuario(id), creado timestamptz DEFAULT now(), actualizado timestamptz DEFAULT now());
CREATE INDEX evento_fecha_idx ON evento (fecha);

-- ───────── Exportación SISEEMS (nuevo ingreso inscrito del periodo) ─────────
CREATE VIEW v_siseems_nuevo_ingreso AS
SELECT (SELECT valor FROM configuracion WHERE clave = 'CCT')      AS cct,
       p.nombres AS "NOMBRE", p.apellido_paterno AS "APATERNO", p.apellido_materno AS "AMATERNO",
       p.fecha_nacimiento AS "FECHA_NACIMIENTO", p.curp AS "CURP", p.estado_civil AS "ECIVIL",
       p.clave_estado_nac AS "CLAVE_ESTADO_NAC", p.clave_municipio_nac AS "CLAVE_MUNICIPIO_NAC",
       d.clave_estado AS "CLAVE_ESTADO_VIVE", d.clave_municipio AS "CLAVE_MUNICIPIO_VIVE",
       lpad(ltrim(d.clave_localidad,'0'),3,'0') AS "CLAVE_LOCALIDAD_VIVE",
       d.colonia AS "COLONIA_VIVE", d.calle_numero AS "CALLE_VIVE", d.cp AS "CP_VIVE",
       p.telefono_casa AS "TEL_CASA", p.telefono AS "CELULAR", p.correo AS "CORREO",
       c1.clave_siseems AS "1RA OPCION", c2.clave_siseems AS "2DA OPCION", c3.clave_siseems AS "3RA OPCION",
       p.nss AS "NUMERO SEGURIDAD SOCIAL (NSS)", t.periodo_id
FROM tramite t
JOIN persona p ON p.id = t.persona_id
LEFT JOIN domicilio d ON d.persona_id = p.id
LEFT JOIN tramite_opcion o1 ON o1.tramite_id = t.id AND o1.orden = 1 LEFT JOIN carrera c1 ON c1.id = o1.carrera_id
LEFT JOIN tramite_opcion o2 ON o2.tramite_id = t.id AND o2.orden = 2 LEFT JOIN carrera c2 ON c2.id = o2.carrera_id
LEFT JOIN tramite_opcion o3 ON o3.tramite_id = t.id AND o3.orden = 3 LEFT JOIN carrera c3 ON c3.id = o3.carrera_id
WHERE t.tipo = 'NUEVO_INGRESO' AND t.estatus = 'INSCRITO';
