# Arquitectura — fase 5

Monorepo con `backend` (Node.js 22, Express, ES Modules) y `frontend` (React, Vite, JavaScript, Bootstrap 5). MongoDB guarda los datos en la base `orquestador_agentes`. El backend usa Mongoose, clona con `isomorphic-git`, cifra con el módulo `crypto` (AES-256-GCM) y escribe el PDF con `pdfkit`. No usamos Docker ni SQL.

## Módulos

Cada funcionalidad vive en su carpeta, con rutas y servicio separados.

| Módulo | Contenido |
| --- | --- |
| `auth` | Correo y contraseña, GitHub OAuth, sesión. |
| `users` | Persona, rol, estado y política de permisos. Colección `users`. |
| `audit` | Quién hizo cada acción. Colección `audit_events`. |
| `crypto` | AES-256-GCM para el token del repositorio. |
| `projects` | URL de GitHub, rama y token cifrado. Colección `projects`. |
| `scans` | Clonado temporal con `isomorphic-git`, lectura y avance por SSE. Colección `scans`. |
| `chat` | Historial por proyecto y citas `archivo:1`. Colección `chat_messages`. |
| `reports` | Informe calculado al consultarlo. Markdown y PDF con `pdfkit`. El historial reutiliza `scans`. |
| `quality` | Auditoría por escaneo, sin el código fuente. Colección `quality_audits`. |
| `developer` | Propuestas del agente Desarrollador sobre una rama aislada. Colección `change_proposals`. |

El resto de agentes y las tareas quedan para las fases siguientes.

Los documentos usan el id asignado por la aplicación. El correo es único. `githubId` también, y el índice es disperso para permitir varias personas sin cuenta de GitHub. No hay transacciones de varios documentos: un MongoDB local en el puerto 27017 no es un replica set.

## Colecciones

| Colección | Qué guarda |
| --- | --- |
| `users` | Persona, rol, estado y hash de la contraseña. |
| `sessions` | Id de la cookie, usuario y caducidad. También el estado temporal de OAuth. |
| `projects` | Repositorio, rama y token cifrado. Sin el token en claro. |
| `scans` | Resumen del escaneo y rutas relativas. Sin el código fuente. |
| `chat_messages` | Pregunta y respuesta por proyecto y agente. |
| `quality_audits` | Puntuación y hallazgos ligados a un escaneo. Sin el código fuente. |
| `change_proposals` | Título, descripción, hallazgo, archivo, parche, estado, rama de trabajo y metadatos de la decisión. Sin el código fuente. |
| `audit_events` | Acción, actor y un detalle corto. |

## Sesión

La sesión es la cookie `orq.session` (`HttpOnly`, `SameSite=Lax`, 8 horas). El id apunta a un documento de `sessions`. El navegador envía el encabezado `X-XSRF-TOKEN`, leído de la cookie `XSRF-TOKEN`, en cada petición que modifica datos. No hay JWT.

La sesión guarda el id del usuario. La respuesta de `/api/auth/me` incluye id, correo, nombre y rol. No incluye el hash de la contraseña ni el token de GitHub.

## Quién puede entrar

Estados: `INVITED`, `ACTIVE`, `DISABLED`. Solo `ACTIVE` inicia sesión.

El primer administrador se crea al arrancar si la colección `users` está vacía y `APP_ADMIN_EMAIL` tiene valor. La contraseña se guarda con `bcryptjs`. El fallo de contraseña, de cuenta inactiva o de usuario desconocido responde con el mismo mensaje. La auditoría sí distingue la causa, con un código corto.

GitHub exige el scope `read:user` y `user:email`. Si el perfil no trae correo, se consulta `/user/emails` y se usa el verificado. Un correo que no está en `users` recibe `not_invited` y no se crea el documento.

## Cifrado y clon temporal

El token del repositorio se guarda cifrado con AES-256-GCM. Cada valor lleva un IV nuevo de 12 bytes. El id del proyecto va como dato asociado. Sin `APP_TOKEN_KEY`, un repositorio público se puede conectar y uno que traiga token se rechaza. Las respuestas solo indican si el token está configurado.

El escaneo clona la rama en un directorio temporal. Al terminar, haya éxito o fallo, `fs.rm(path, { recursive: true, force: true })` corre dentro de `finally` y borra ese directorio. El contenido de los archivos no se escribe en MongoDB.

## Errores

El cuerpo es `application/problem+json` (RFC 7807): `type` `about:blank`, `title`, `status`, `detail`, `instance` y `code`. La validación añade `errors[]` con `field` y `message`. El cuerpo ilegible no se copia a la respuesta.

## Endpoints

Todas las rutas bajo `/api`, salvo las de CSRF, proveedores, login y logout, exigen sesión.

| Método y ruta | Uso |
| --- | --- |
| `GET /api/auth/csrf` | Entrega la cookie `XSRF-TOKEN`. |
| `GET /api/auth/providers` | Indica si GitHub está configurado. |
| `GET /api/auth/me` | Usuario de la sesión. |
| `POST /api/auth/login` | Entrar con correo y contraseña. |
| `POST /api/auth/logout` | Cerrar la sesión. |
| `GET /oauth2/authorization/github` | Inicia OAuth. |
| `GET /login/oauth2/code/github` | Callback de GitHub. |
| `GET /api/projects` | Lista los proyectos. |
| `POST /api/projects` | Conecta un repositorio. |
| `DELETE /api/projects/:id` | Borra el proyecto, sus escaneos, el chat, la auditoría y las propuestas. |
| `POST /api/projects/:id/scans` | Inicia un escaneo. |
| `GET /api/projects/:id/scans` | Historial de escaneos. |
| `GET /api/projects/:id/scans/latest` | Último escaneo. |
| `GET /api/projects/:id/scans/:scanId/events` | Avance en vivo por SSE. |
| `GET /api/projects/:id/quality` | Auditoría de calidad del proyecto. |
| `GET /api/projects/:id/chat` | Historial del chat. |
| `POST /api/projects/:id/chat` | Envía una pregunta. |
| `GET /api/projects/:id/report` | Informe en JSON. |
| `GET /api/projects/:id/report/markdown` | El mismo informe en Markdown. |
| `GET /api/projects/:id/report/pdf` | El mismo informe en PDF. |
| `GET /api/projects/:id/proposals` | Lista las propuestas del proyecto. |
| `POST /api/projects/:id/proposals/generate` | Genera propuestas desde la última auditoría. `ADMIN` o `MEMBER`. |
| `PATCH /api/projects/:id/proposals/:proposalId` | Aprueba o rechaza una propuesta. `ADMIN` o `MEMBER`. |
| `POST /api/projects/:id/proposals/:proposalId/apply` | Aplica una propuesta aprobada en una rama distinta de `main` y de la rama base. |

## Pruebas

Backend y frontend usan Vitest. El backend arranca MongoDB en memoria con `mongodb-memory-server` y llama a la API con Supertest. El frontend usa React Testing Library. Las pruebas no usan Docker.

## Avance

El avance general es Análisis × 0,25 + Desarrollo × 0,50 + QA × 0,25. Análisis copia el porcentaje del último escaneo. Desarrollo es la proporción de propuestas `APPROVED` o `APPLIED` sobre el total generado, o 0 si todavía no hay propuestas. QA copia la puntuación de `quality_audits` del último escaneo completado: empieza en 100 y resta 15, 8 o 3 por hallazgo alto, medio o bajo. El escaneo persiste el resumen y las rutas relativas. Las métricas de calidad viven en `quality_audits`. El contenido de los archivos se descarta al borrar la carpeta temporal.

El agente Desarrollador crea cada propuesta en una rama `fix/qa-…` o `agent/dev-…`. No hace commit ni push de `main` ni de la rama base del proyecto. Sin token, aplicar solo marca la propuesta como `APPLIED` con esa rama. Con token, clona en un directorio temporal, publica esa rama y borra el directorio en un `finally`.

El Markdown y el PDF salen del mismo texto del informe. La descarga queda auditada como `REPORT_EXPORTED`, con el formato y sin el cuerpo del archivo.

El chat usa esas rutas y cita cada archivo en la línea 1. La respuesta de esta fase es simulada y no llama a un modelo externo. El servicio descarta cualquier cita cuya ruta no esté en el escaneo o cuya línea no sea 1. El historial vive en `chat_messages` y se borra con el proyecto.
