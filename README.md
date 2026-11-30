# Pedidos

Plataforma de pedidos de comida: registro de restaurantes, carga de catálogos y compra por parte de
los usuarios. Sin envío ni pagos.

## Stack

| Capa          | Tecnología                                  |
| ------------- | ------------------------------------------- |
| Backend       | Spring Boot 4.1 · Java 21 · Spring Data JPA |
| Frontend      | Angular 21 · Tailwind CSS 4                 |
| Base de datos | PostgreSQL 17 (Docker)                      |

## Estructura

```text
backend/             API REST (Spring Boot, arquitectura hexagonal por módulos)
frontend/            Cliente web (Angular, una carpeta por feature)
e2e/                 Pruebas de punta a punta (Playwright)
docs/                Arquitectura, convenciones y decisiones (ADRs)
.claude/             Skills, agentes y hooks para Claude Code
AGENTS.md            Contexto para asistentes de IA
docker-compose.yml   Base de datos para desarrollo
```

## Requisitos

- JDK 21 o superior
- Node.js 20.19 o superior
- Docker Desktop
- Google Chrome (para los E2E)

## Primera vez

```bash
npm ci                   # en la raíz: activa el hook que valida los commits
cd frontend
npm ci
cd ../e2e
npm ci                   # Playwright, para los E2E
```

`npm ci` instala exactamente lo que dice cada `package-lock.json` y nunca lo cambia.

## Levantar el proyecto

Cada paso va en su propia terminal, con Docker Desktop encendido.

**1. Base de datos** (en la raíz)

```bash
docker compose up -d
```

**2. Backend** (http://localhost:8080)

```bash
cd backend
./mvnw spring-boot:run
```

En Windows con PowerShell: `.\mvnw.cmd spring-boot:run`. La primera vez, con las variables del
administrador ([Configuración](#configuración)).

**3. Frontend** (http://localhost:4200)

```bash
cd frontend
npm start
```

Al abrir el frontend se muestran los restaurantes. El estado de los tres servicios está en
http://localhost:4200/estado; si todo está en verde, el entorno está listo.

## Verificar antes de un pull request

```bash
cd backend
./mvnw verify                  # en PowerShell: .\mvnw.cmd verify
cd ../frontend
npm run lint
npm test -- --watch=false
npm run build
```

`./mvnw verify` revisa formato, reglas de arquitectura y tests (necesita Docker encendido). La CI
corre lo mismo en cada pull request, más los E2E.

## Correr todas las pruebas

Con Docker Desktop encendido. Cada bloque arranca desde cero y no depende de datos cargados a mano:

| Qué                               | Carpeta     | macOS, Linux o Git Bash     | PowerShell                  | Resultado | Tarda |
| --------------------------------- | ----------- | --------------------------- | --------------------------- | --------- | ----- |
| Unitarios e integración (backend) | `backend/`  | `./mvnw verify`             | `.\mvnw.cmd verify`         | 749 tests | 3 min |
| Componentes y páginas (frontend)  | `frontend/` | `npm test -- --watch=false` | `npm test -- --watch=false` | 468 specs | 40 s  |
| E2E en Chrome                     | `e2e/`      | `npm test`                  | `npm test`                  | 21 tests  | 2 min |

En PowerShell, de corrido desde la raíz:

```powershell
cd backend
.\mvnw.cmd verify
cd ..\frontend
npm test -- --watch=false
cd ..\e2e
npm test
```

Los E2E recrean la base `pedidos_e2e` y levantan su propio backend (puerto 8090) y frontend (4210),
así que no tocan la base `pedidos` ni la app de desarrollo. Para verlos en una ventana de Chrome:
`npm run test:headed`. Para abrir el reporte: `npm run report`. Detalle en
[docs/convenciones/testing.md](docs/convenciones/testing.md).

Qué test prueba cada punto del checklist de evaluación, y cómo correr uno solo, está en
[docs/rubrica.md](docs/rubrica.md).

## La defensa

### Antes de empezar

1. **Docker Desktop encendido**: `docker info` responde sin error. Sin Docker no corren ni la app ni
   las pruebas.
2. Las dependencias instaladas ([Primera vez](#primera-vez)) y las pruebas corridas una vez con
   internet en esa máquina: así quedan descargadas las imágenes de Docker y las librerías de Maven.
   Después, las pruebas no necesitan internet.
3. Los puertos 5432, 8080, 4200, 8090 y 4210 libres. En PowerShell, esto muestra quién los usa:

   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort 5432,8080,4200,8090,4210 -ErrorAction SilentlyContinue
   ```

   El 5432 lo usa Docker cuando la base está levantada; eso está bien.

### Levantar y mostrar la app

```powershell
docker compose up -d
cd backend
$env:SPRING_DEVTOOLS_RESTART_ENABLED = 'false'
.\mvnw.cmd spring-boot:run
```

En otra terminal:

```powershell
cd frontend
npm start
```

Con `SPRING_DEVTOOLS_RESTART_ENABLED` en `false`, el backend no se reinicia en medio de la
presentación si el editor vuelve a compilar.

- **Dueño y cliente, en ventanas distintas:** uno en la ventana normal y el otro en una de
  **incógnito**. La sesión es una cookie del navegador: en dos pestañas de la misma ventana, el
  segundo ingreso reemplaza al primero. Todas las ventanas de incógnito comparten la sesión; para una
  tercera cuenta (el admin), otro navegador, como Edge.
- **Una sola pestaña del panel del dueño.** Cada una abre dos conexiones en vivo y el navegador
  permite seis por servidor: con tres pestañas la app se queda cargando.
- **El sonido de los pedidos nuevos** puede arrancar apagado hasta que se toca la página: lo decide el
  navegador. Se enciende con el botón "Sonido".
- **El restaurante tiene que estar abierto** ("Recibir pedidos") para que el cliente pueda pedir, y el
  cliente necesita un teléfono: si no lo tiene, el carrito se lo pide al confirmar.
- **La sesión dura 30 minutos sin uso.** Si vence, la app lleva al ingreso con un aviso.

### Correr las pruebas en vivo

Los comandos están en [Correr todas las pruebas](#correr-todas-las-pruebas). Mientras corren:

- **Un bloque a la vez.** `mvnw verify` y los E2E comparten `backend/target/`: nunca los dos juntos.
- **Con la app de desarrollo detenida antes de `mvnw verify`**, que vuelve a compilar el backend. Los
  E2E sí pueden correr con la app levantada: usan otros puertos y otra base.
- **Sin editar archivos del proyecto.** El editor compila en `backend/target/`, y `ng serve` recarga
  la página con cada cambio.

### Si algo falla

| Qué se ve                                                                           | Qué hacer                                                                                             |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `Could not find a valid Docker environment` o `failed to connect to the docker API` | Encender Docker Desktop, esperar a que diga "Engine running" y repetir                                |
| `Connection to localhost:5432 refused` al arrancar el backend                       | `docker compose up -d` en la raíz                                                                     |
| `http://localhost:8090/api/health is already used` (o `4210`) en los E2E            | Quedó un proceso de una corrida cortada: cerrarlo con el comando de abajo                             |
| `Port 8080 was already in use` o `Port 4200 is already in use`                      | Ya hay una app levantada en otra terminal: cerrarla                                                   |
| `El token '&&' no es un separador de instrucciones válido`                          | Es PowerShell: correr un comando por línea                                                            |
| `./mvnw` abre un archivo o no hace nada                                             | En PowerShell es `.\mvnw.cmd`                                                                         |
| `npm.ps1 ... la ejecución de scripts está deshabilitada`                            | Usar `npm.cmd` en lugar de `npm`                                                                      |
| Falla un solo E2E                                                                   | Repetirlo: `npm test -- tests/06-live-orders.spec.ts`; `npm run report` muestra la captura y la traza |
| La app queda cargando sin fin                                                       | Cerrar las pestañas de más del dueño y dejar una                                                      |
| `No se creó la cuenta de administrador` en el log                                   | Es un aviso: arrancó sin `ADMIN_EMAIL`. Si la cuenta ya existía, sigue ahí                            |

Para cerrar lo que quedó en los puertos de los E2E:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 8090,4210 -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

## Configuración

El backend lee estas variables de entorno, con valores por defecto para desarrollo local:

| Variable         | Por defecto                                |
| ---------------- | ------------------------------------------ |
| `DB_URL`         | `jdbc:postgresql://localhost:5432/pedidos` |
| `DB_USER`        | `pedidos`                                  |
| `DB_PASSWORD`    | `pedidos`                                  |
| `PORT`           | `8080`                                     |
| `ADMIN_EMAIL`    | vacío                                      |
| `ADMIN_PASSWORD` | vacío                                      |

Al arrancar, si todavía no hay ninguna cuenta de administrador, el backend la crea ("Administrador")
con `ADMIN_EMAIL` y `ADMIN_PASSWORD`:

- Si ya hay un admin, no hace nada: cambiar las variables después no crea otro admin ni cambia la
  contraseña. Así nunca queda un admin de más, que no se podría suspender.
- Si falta una de las dos, el correo no es válido o es de un cliente o un dueño, o la contraseña no
  cumple las reglas (de 8 caracteres a 72 bytes), el backend no arranca y muestra el motivo.
- Sin las dos variables arranca sin crear el admin y lo avisa en el log.

En desarrollo:

```bash
ADMIN_EMAIL=admin@pedidos.com ADMIN_PASSWORD=<clave> ./mvnw spring-boot:run
```

En PowerShell:

```powershell
$env:ADMIN_EMAIL = 'admin@pedidos.com'
$env:ADMIN_PASSWORD = '<clave>'
.\mvnw.cmd spring-boot:run
```

Para empezar con la base de desarrollo vacía, `docker compose down -v` y `docker compose up -d`:
**borra todos los datos** de `pedidos`. Las migraciones crean el esquema al arrancar el backend.

En desarrollo, Angular redirige las peticiones a `/api` hacia el backend usando
`frontend/proxy.conf.json`.

## Documentación

- [Arquitectura](docs/arquitectura.md)
- Convenciones: [backend](docs/convenciones/backend.md), [frontend](docs/convenciones/frontend.md),
  [API](docs/convenciones/api.md), [tests](docs/convenciones/testing.md),
  [Git y pull requests](docs/convenciones/git.md)
- [Decisiones de arquitectura](docs/adr/README.md)
- [Rúbrica: qué test prueba cada punto](docs/rubrica.md)
- [Pendientes: limitaciones conocidas y mejoras futuras](docs/pendientes.md)
- [Contexto para asistentes de IA](AGENTS.md)
