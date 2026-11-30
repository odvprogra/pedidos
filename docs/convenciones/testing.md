# Estrategia de tests

Se prueba comportamiento, no líneas. Cada cambio lleva tests en la capa donde vive la lógica.

## Backend

| Capa                         | Tipo de test | Herramientas                                     | Reglas                                                 |
| ---------------------------- | ------------ | ------------------------------------------------ | ------------------------------------------------------ |
| `domain`                     | Unitario     | JUnit + AssertJ                                  | Sin Spring, sin mocks                                  |
| `application`                | Unitario     | JUnit + fakes en memoria de los puertos          | Sin Spring. Se escribe un fake, no se mockea el puerto |
| `infrastructure.persistence` | Integración  | `@DataJpaTest` + Testcontainers                  | PostgreSQL real con el esquema de Flyway, nunca H2     |
| `infrastructure.web`         | Slice        | `@WebMvcTest` + `MockMvcTester` + `@MockitoBean` | Estados HTTP, validación, permisos y Problem Details   |
| `infrastructure.security`    | Unitario     | JUnit + AssertJ                                  | Sin Spring, con la librería real (BCrypt)              |
| Sesiones en `shared`         | Unitario     | JUnit + AssertJ                                  | Sin Spring; Spring Session real se prueba en el flujo  |
| Adaptador a otro módulo      | Unitario     | JUnit + mock del caso de uso del otro módulo     | Qué devuelve y qué error deja pasar, sin Spring        |
| Arquitectura                 | ArchUnit     | `ArchitectureTest`                               | No se desactivan reglas                                |
| Aplicación completa          | Contexto     | `@SpringBootTest` + Testcontainers               | Solo flujos críticos, como la sesión                   |

- Un bloqueo de la base, como el de `findByIdForUpdate` en los pedidos, los restaurantes y las
  cuentas, se prueba con dos transacciones reales en un `@SpringBootTest` (`OrderLockingTest`,
  `RestaurantLockingTest`, `AccountLockingTest`): una toma la fila y espera un `CountDownLatch`, y
  la otra tiene que quedar esperando hasta que la primera termina. Sin el bloqueo el test falla,
  porque la segunda no espera o pisa lo que guardó la primera.
- El proyecto conserva los tests de la rúbrica y los de lo que se agregó después; los demás se
  quitaron a propósito para que cada punto del checklist lleve a pocos archivos. Por eso algunos
  controllers del dueño (`RestaurantController`, `CategoryController`, `CatalogController`) no tienen
  su matriz de roles: los permisos de la sección Seguridad se prueban en los controllers que nombra
  [rubrica.md](../rubrica.md) y, por la interfaz, en el E2E 05. Un endpoint nuevo sí la lleva.
- Nombre del método: describe el comportamiento en inglés, en camelCase:
  `rejectsAnOrderWithoutItems`, `returnsNotFoundWhenTheRestaurantDoesNotExist`.
- Una conducta por test. Preparación, acción y verificación separadas por líneas en blanco.
- Los tests de persistencia y de contexto necesitan Docker encendido.
- El ejemplo de cada tipo está en
  [.claude/skills/backend-feature/reference.md](../../.claude/skills/backend-feature/reference.md).

### Seguridad

Las reglas de [ADR-0008](../adr/0008-autenticacion-con-sesion-y-roles.md) se prueban en tres
niveles:

- **Caso de uso:** la pertenencia (el recurso es de otro usuario) se prueba con fakes, sin Spring,
  porque el caso de uso recibe el id del usuario en el command.
- **Controller:** `@WebMvcTest(XxxController.class)` lleva `@Import(SecurityConfig.class)`, así
  aplica las rutas públicas, los `@PreAuthorize` y las respuestas 401 y 403 reales. Cada endpoint
  protegido tiene tres casos: sin sesión (`401` con `unauthenticated`), con el rol incorrecto
  (`403` con `access_denied`) y con el rol correcto (la respuesta esperada). La matriz de roles se
  escribe con `@ParameterizedTest`. El usuario se simula con el helper
  `TestSessions.sessionOf(rol, id)` de los tests de `shared`, que arma el mismo `CurrentUser` que la
  app: `.with(sessionOf("OWNER", 7L))`. Las peticiones que modifican agregan `.with(csrf())`, y un
  test de `AuthController` verifica que sin el token se responde `403` con `csrf_invalid`. La cookie
  `XSRF-TOKEN` no se prueba en el slice: `csrf()` cambia el repositorio de tokens del contexto
  cacheado, y desde ahí ningún test de ese contexto la recibe. La prueba el flujo completo.
- **Flujo completo:** un `@SpringBootTest` con Testcontainers usa la cookie real y Spring Session.
  Recorre registro, `/me`, logout (después responde 401) y suspensión (la sesión que estaba abierta
  responde 401 en la próxima petición). Arranca con `ADMIN_EMAIL` y `ADMIN_PASSWORD` en
  `properties`, así el admin que suspende es el que creó el backend al arrancar. También cubre los
  adaptadores que solo delegan, como `SpringSessionAccountSessions`, que no tienen test propio, y la
  creación del primer admin al arrancar (`infrastructure.startup`).
  `RestaurantSuspensionFlowTest` usa las mismas `properties` para que el admin suspenda y reactive
  un restaurante, y recorre lo que pasa con el listado, el menú, los pedidos y el dueño.

Ningún test desactiva la seguridad (`addFilters = false` o excluir su autoconfiguración) para que
algo pase.

### Migraciones

Las migraciones de Flyway ([ADR-0009](../adr/0009-modelo-de-datos-y-migraciones-con-flyway.md)) no
tienen tests propios; las prueban los tests que ya usan Testcontainers:

| Qué se verifica                                      | Dónde                                            | Cómo falla                              |
| ---------------------------------------------------- | ------------------------------------------------ | --------------------------------------- |
| Todas las migraciones corren sobre una base vacía    | Todo test con Testcontainers                     | El contexto no levanta                  |
| Cada entidad coincide con su tabla                   | Todo `@SpringBootTest`, por `ddl-auto: validate` | `Schema validation: missing column ...` |
| El nombre de cada archivo                            | Al arrancar, por `validate-migration-naming`     | `Invalid SQL filenames found`           |
| Las restricciones que sostienen una regla de negocio | `@DataJpaTest` del adaptador                     | `DataIntegrityViolationException`       |

- `validate` revisa tablas, columnas y tipos, pero no los `check`, los únicos ni los nulos. Por eso
  el test del adaptador guarda una fila que rompe la restricción y espera
  `DataIntegrityViolationException`: el correo repetido en otra capitalización, el segundo
  restaurante de un dueño, un precio en cero, una categoría repetida, una cantidad fuera de rango.
  Solo las restricciones que respaldan una regla, no cada columna.
- Los tests nunca crean el esquema con `ddl-auto: create` ni con scripts propios: usan el que dejan
  las migraciones. Los datos de cada test se arman con el adaptador.

## Frontend

| Qué                         | Cómo                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------- |
| Páginas                     | `TestBed` + `HttpTestingController`; se verifican los cuatro estados               |
| Componentes de presentación | Se les pasan inputs y se revisa el DOM y los outputs                               |
| Stores y funciones puras    | Tests unitarios directos, sin `TestBed` si no hace falta                           |
| Sesión (`core/auth`)        | `SessionStore`, guards e interceptor: sin sesión, con sesión, rol incorrecto y 401 |

- Vitest. El archivo `xxx.spec.ts` va al lado del archivo que prueba.
- Se prueba lo que ve el usuario (texto, atributos, estados), no detalles internos del componente.
- Descripciones en inglés: `it('shows an empty message when the restaurant has no products')`.

## End-to-End

Los E2E recorren la app completa con un navegador, como un usuario: backend, frontend y base de
datos reales. Viven en `e2e/`, con Playwright
([ADR-0013](../adr/0013-pruebas-e2e-con-playwright.md)).

| Archivo                     | Flujo del enunciado                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `01-place-order.spec.ts`    | E2E 01: ingresar, elegir el restaurante, agregar, cambiar cantidades, ver el total y confirmar; el listado y el menú con categoría, logo y fotos |
| `02-manage-order.spec.ts`   | E2E 02: el dueño acepta, prepara, marca listo y entrega; no puede saltear un paso; edita los datos de su local                                   |
| `03-order-history.spec.ts`  | E2E 03: Mis pedidos, el detalle con productos, total y estado; un pedido ajeno no se ve                                                          |
| `04-cart-rules.spec.ts`     | E2E 04: carrito de un solo restaurante, producto agotado, local cerrado y carrito vacío                                                          |
| `05-access-control.spec.ts` | E2E 05: sin sesión, rol incorrecto en la interfaz y en la API, y el admin que entra y ve los pedidos                                             |
| `06-live-orders.spec.ts`    | Fuera del enunciado: el dueño y el cliente ven los cambios del pedido sin recargar                                                               |
| `07-order-contact.spec.ts`  | Fuera del enunciado: teléfono del cliente, nota, motivo de rechazo y "Cómo llegar"                                                               |

- `cd e2e && npm test` recrea la base `pedidos_e2e`, levanta el backend en el 8090 y el frontend en
  el 4210 y corre todo. Necesita Docker, Java 21 y Chrome. La primera vez: `npm ci` en `e2e/`.
- Cada test crea sus datos por la API (`support/seed.ts`), con un nombre de restaurante que no se
  repite, y después usa la interfaz para lo que prueba. Ningún test depende de lo que dejó otro: se
  pueden repetir sobre la misma base (`npm test -- --repeat-each=2`).
- Para actuar con dos cuentas a la vez se usa el fixture `signedIn` (`support/fixtures.ts`), que abre
  una ventana por cuenta y la cierra al terminar el test.
- El Chrome de las pruebas solo resuelve `localhost`, así que no dependen de internet. El backend de
  las pruebas arranca con el reinicio de devtools apagado: si el editor vuelve a compilar mientras
  corren, no se cae.
- Los selectores son los de un usuario: `getByRole` con el nombre accesible y `getByLabel`. Un
  `data-*` solo cuando el texto no alcanza, como el total o la insignia de estado.
- Descripciones en inglés, con el número del flujo del enunciado: `test('E2E 02 · ...')`.
- Si un test falla, `npm run report` abre el reporte con la traza y la captura.
- La CI los corre en cada pull request, en el job `E2E`: construye el backend, instala el frontend y
  Chrome, y ejecuta el mismo `npm test`. El reporte queda como artefacto `playwright-report`.
- `scripts/reset-database.mjs` espera a que PostgreSQL acepte conexiones antes de recrear la base,
  porque en la CI el contenedor recién arranca.

## Qué no se hace

- Tests que llaman a servicios externos reales.
- `@Disabled` o `it.skip` sin un issue que explique por qué.
- Bajar una regla de ArchUnit o ESLint para que un test pase.
