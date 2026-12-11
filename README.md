# Orquestador de agentes

Aplicación web para que tres agentes (Analista, Desarrollador y QA) analicen un proyecto, trabajen en cadena y reporten avance y calidad.

Esta entrega es la **fase 0**: esqueleto del monorepo, MongoDB, integración continua, inicio de sesión y roles. Todavía no hay proyectos, escaneo, chat, tareas ni gestión de usuarios.

## Requisitos

- JDK 21
- Node.js 22
- MongoDB en `localhost:27017`

No hace falta Docker.

## Configuración

```bash
copy .env.example .env
```

Edita `.env` antes de arrancar:

| Variable | Uso |
| --- | --- |
| `MONGODB_URI` | Conexión. Por defecto `mongodb://localhost:27017/orquestador_agentes`. |
| `APP_ADMIN_EMAIL` | Correo del primer administrador. |
| `APP_ADMIN_PASSWORD` | Contraseña de al menos 12 caracteres. No se escribe en logs ni en respuestas. |
| `APP_ADMIN_DISPLAY_NAME` | Nombre visible. Si se omite, queda `Administrador`. |
| `GITHUB_CLIENT_ID` | Opcional. Vacío desactiva el botón de GitHub. |
| `GITHUB_CLIENT_SECRET` | Opcional. Se usa solo para el flujo OAuth. |

El administrador se crea al arrancar solo si la colección `users` está vacía. Si ya hay personas, el arranque no cambia contraseñas ni roles.

## Arranque

1. Deja MongoDB escuchando en el puerto 27017.
2. En `backend`, con las variables de `.env` en el entorno:

```bash
mvnw.cmd spring-boot:run
```

3. En `frontend`:

```bash
npm install
npm run dev
```

4. Abre [http://localhost:5173](http://localhost:5173). Vite reenvía `/api` y el callback de GitHub al puerto 8080 conservando el host, para que la cookie de sesión quede en el mismo origen.

## GitHub OAuth

Crea una OAuth App en GitHub y pon el Client ID y el Client Secret en `.env`. La URL de callback es `http://localhost:5173/login/oauth2/code/github`.

Solo entra una persona cuyo correo de GitHub ya esté en la colección `users` y con estado `ACTIVE`. Esta fase no crea usuarios desde GitHub y no activa invitaciones pendientes. El token de acceso de GitHub se usa para leer el correo y se retira de la sesión; no se guarda.

## Pruebas

```bash
cd backend
mvnw.cmd verify

cd ../frontend
npm test
npm run build
```

En Windows el comando es `mvnw.cmd`. En Linux es `./mvnw`.

Las pruebas de servicios usan JUnit 5 y Mockito. El flujo de inicio de sesión arranca un MongoDB en memoria y no necesita Docker ni un servidor MongoDB instalado.

## Roles

| Rol | Puede |
| --- | --- |
| `ADMIN` | Gestionar usuarios, proyectos y conexiones. También aprueba cambios y usa el chat. |
| `MEMBER` | Crear tareas, aprobar cambios y usar el chat. |
| `READONLY` | Ver informes, calidad y registros. No cambia nada. |

La pantalla para invitar y cambiar roles llega en la fase 6. El enlace «¿Olvidaste tu contraseña?» se muestra deshabilitado: el acceso lo da un administrador.

## API

Con el backend en marcha, la documentación queda en [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html). Los errores de la API usan `application/problem+json` (RFC 7807).

Salud del proceso: `GET /actuator/health`. No se publican `env` ni otras rutas que puedan mostrar configuración.

## Qué queda fuera de esta fase

Proyectos, escaneo, chat con citas, informes, PDF, calidad, pipeline, agentes y la administración de usuarios. Los tokens de repositorio se cifrarán con AES-GCM cuando se guarden; esta fase no los almacena.
