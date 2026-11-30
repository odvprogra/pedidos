# Arquitectura

Pedidos es un monolito modular: un backend Spring Boot, un frontend Angular y una base PostgreSQL.
La razón de la elección está en [ADR-0002](adr/0002-arquitectura-hexagonal-por-modulos.md).

```mermaid
flowchart LR
    cliente[Cliente] --> web[Frontend Angular]
    restaurante[Restaurante] --> web
    admin[Administrador] --> web
    web -- "/api" --> api[Backend Spring Boot]
    api --> db[(PostgreSQL)]
```

## Backend: hexagonal por módulos

Cada módulo representa una parte del negocio y tiene la misma forma por dentro. Los módulos previstos
son una guía, no una lista cerrada; un módulo se crea cuando la primera historia lo necesita.

| Módulo       | Responsabilidad                                         |
| ------------ | ------------------------------------------------------- |
| `identity`   | Cuentas, registro, inicio de sesión, roles y suspensión |
| `restaurant` | Registro, datos y suspensión de los restaurantes        |
| `catalog`    | Productos y categorías del menú de cada local           |
| `order`      | Carrito confirmado, pedidos y su ciclo de estado        |

```text
com.nur.pedidos
├── <modulo>/
│   ├── domain/
│   │   ├── model/          Entidades y value objects en Java puro
│   │   ├── port/           Interfaces que el dominio necesita (RestaurantRepository)
│   │   └── exception/      Errores de negocio del módulo
│   ├── application/        Un caso de uso por clase + commands
│   └── infrastructure/
│       ├── events/         Publica los cambios de un pedido para los canales en vivo
│       ├── persistence/    @Entity, repositorios Spring Data y adaptadores de los puertos
│       ├── security/       El hash de contraseñas y el adaptador de sesiones, que delega en shared
│       ├── startup/        Lo que corre al arrancar la aplicación (el primer admin)
│       ├── <otro-modulo>/  Adaptadores de los puertos hacia otro módulo (catalog/infrastructure/restaurant)
│       └── web/            Controllers, requests y responses
└── shared/
    ├── domain/exception/   DomainException y sus subclases por estado HTTP (404, 409, 403, 401)
    ├── domain/model/       PageResult (una página de resultados) e ImageUrls (valida una imagen), en Java puro
    └── infrastructure/
        ├── web/            GlobalExceptionHandler, HealthController, PageResponse
        ├── security/       SecurityConfig, CurrentUser, SecuritySessions, SessionRevoker, 401 y 403
        ├── scheduling/     Activa las tareas periódicas (@Scheduled)
        └── time/           El Clock del que sale la hora actual
```

### Recorrido de una petición

```mermaid
flowchart LR
    controller[RestaurantController] --> usecase[RegisterRestaurantUseCase]
    usecase --> model[Restaurant]
    usecase --> port[[RestaurantRepository]]
    adapter[RestaurantPersistenceAdapter] -. implementa .-> port
    adapter --> jpa[RestaurantJpaRepository] --> db[(PostgreSQL)]
```

El controller convierte el request en un command y llama al caso de uso. El caso de uso aplica las
reglas del dominio y guarda a través del puerto. El adaptador traduce entre el modelo de dominio y la
entidad JPA. El dominio no sabe que existen Spring, JPA ni HTTP.

### Reglas de dependencia

Están verificadas por `ArchitectureTest` (ArchUnit). Si una falla, `./mvnw verify` falla.

1. `domain` no depende de Spring, JPA, Hibernate ni Jackson.
2. `domain` no depende de `application` ni de `infrastructure`.
3. `application` no depende de `infrastructure`.
4. La `infrastructure` de un módulo no usa la `infrastructure` de otro.
5. `shared` no depende de ningún módulo.
6. Las clases `@Entity` viven en `infrastructure.persistence` y terminan en `Entity`.
7. Los repositorios de Spring Data viven en `infrastructure.persistence`.
8. Los `@RestController` viven en `infrastructure.web` y terminan en `Controller`.
9. Los `@Service` de `application` terminan en `UseCase`.

Con la autenticación ([ADR-0008](adr/0008-autenticacion-con-sesion-y-roles.md)) se suman tres
reglas:

10. `application` no depende de Spring Security.
11. `@PreAuthorize` solo se usa en `infrastructure.web`.
12. Solo `shared.infrastructure.security` toca el contexto de seguridad y las sesiones.

### Comunicación entre módulos

Un módulo no toca la base de datos ni las clases de infraestructura de otro. Si `order` necesita
datos de `catalog`, define un puerto propio (`order/domain/port/ProductCatalog`) y un adaptador en
`order/infrastructure` que llama a los casos de uso de `catalog`. Así cada módulo puede cambiar por
dentro sin romper a los demás.

El primer caso es `catalog`, que necesita el restaurante del dueño. Su puerto
`RestaurantDirectory.restaurantIdOf(ownerId)` lo implementa `RestaurantDirectoryAdapter`, en
`catalog/infrastructure/restaurant`, llamando a `GetOwnRestaurantUseCase`. Si el dueño no tiene
restaurante, el adaptador deja pasar `RestaurantNotFoundException` en lugar de convertirla en un
`Optional` vacío: una excepción que sale de un caso de uso transaccional ya marcó la transacción
para rollback, así que atraparla y seguir terminaría en `UnexpectedRollbackException`. Por eso los
endpoints del menú responden el mismo `404` con `restaurant.not_found` que `/mine`.

El menú público usa el mismo puerto: `RestaurantDirectory.ensureVisible(restaurantId)` llama a
`GetVisibleRestaurantUseCase` y deja pasar su `RestaurantNotFoundException` si el restaurante no
existe o está suspendido. Así la regla de visibilidad vive en `restaurant` (`Restaurant.isVisible()`)
y `catalog` no lee ni repite el estado del restaurante. La única copia es la consulta paginada del
listado (`visibleMatching` en `RestaurantPersistenceAdapter`), que la traduce a SQL porque una página no se puede filtrar en
memoria: si la regla cambia, cambian las dos juntas.

`order` tiene dos puertos propios. `RestaurantDirectory.restaurantTakingOrders(restaurantId)` lo
implementa `OrderRestaurantDirectoryAdapter`, en `order/infrastructure/restaurant`: llama a
`GetVisibleRestaurantUseCase` y pregunta `Restaurant.acceptsOrders()`. Si el restaurante no existe o
está suspendido, atrapa `RestaurantNotFoundException` y lanza `RestaurantUnavailableException`, porque
para un pedido es un `422` con `order.restaurant_unavailable`, no un `404`. Traducir así es seguro: la
transacción ya quedó marcada para rollback, pero la nueva excepción la termina igual, sin intentar el
commit. Lo que no se hace es atraparla y seguir. `ProductCatalog.productsOf(restaurantId)` lo
implementa `ProductCatalogAdapter`, en `order/infrastructure/catalog`, con los productos de
`GetVisibleCatalogUseCase`: un producto de otro restaurante no está en ese menú, así que no se puede
pedir. Si el restaurante se suspende entre las dos lecturas, traduce la `RestaurantNotFoundException`
de la misma forma, y el pedido nunca responde `404`. Los dos adaptadores devuelven copias de
`order.domain.model` (`RestaurantSnapshot`, `ProductSnapshot`), y el dominio de `order` no conoce
los modelos de los otros módulos.

Los pedidos del dueño usan el mismo puerto: `RestaurantDirectory.restaurantIdOf(ownerId)` llama a
`GetOwnRestaurantUseCase`, igual que en `catalog`, y deja pasar su `RestaurantNotFoundException`. Acá
no se traduce, porque para el dueño "todavía no registraste tu restaurante" es el mismo `404` que en
`/mine`. El caso de uso compara ese id con el del pedido (`Order.belongsTo`) y, si no coincide,
responde `order.not_owner`. No mira si el restaurante está abierto: los pedidos en curso se terminan
igual.

El tercer puerto de `order` es `CustomerDirectory.customerOf(customerId)`, que trae el nombre y el
teléfono que el pedido copia al confirmar. Lo implementa `CustomerDirectoryAdapter`, en
`order/infrastructure/identity`, con `GetAccountUseCase`, y devuelve un `CustomerSnapshot`. El
snapshot no se arma sin teléfono (`order.phone_required`), así que la regla vive en el dominio de
`order` y se revisa antes de consultar el restaurante. `identity` no depende de nadie, así que la
dependencia nueva no arma un ciclo.

Los adaptadores son beans de Spring, y el nombre del bean sale del de la clase. Por eso el de `order`
se llama `OrderRestaurantDirectoryAdapter` y no `RestaurantDirectoryAdapter`, que ya usa `catalog`.

En la base pasa lo mismo: cada tabla es de un módulo, y entre tablas de módulos distintos solo se
guarda el id, sin clave foránea. Las tablas y las referencias están en
[modelo-de-datos.md](modelo-de-datos.md).

### Pedidos en vivo

Cada caso de uso que confirma o cambia un pedido publica un `OrderChange` por el puerto
`OrderChangePublisher` (`order/domain/port`), después de guardarlo. Su adaptador,
`SpringOrderChangePublisher` en `order/infrastructure/events`, lo pasa al `ApplicationEventPublisher`
de Spring. `OrderChangeStreams`, en `order/infrastructure/web`, guarda las conexiones Server-Sent
Events abiertas por restaurante y por cliente, y escucha el evento después del commit
(`@TransactionalEventListener(phase = AFTER_COMMIT)`): un cambio que se deshace no se anuncia. Los
casos de uso se prueban con un fake que registra lo publicado, y los canales con `MockMvc`
leyendo el stream mientras sigue abierto. La decisión y sus límites están en
[ADR-0015](adr/0015-pedidos-en-vivo-con-server-sent-events.md).

### Autenticación y permisos

La sesión vive en PostgreSQL (Spring Session) y el navegador solo guarda la cookie `SESSION`. Cada
petición pasa por cuatro controles:

1. `SecurityConfig` deja pasar las rutas públicas y exige sesión en el resto. Si no hay sesión,
   responde 401.
2. `@PreAuthorize` en el método del controller exige el rol. Si el rol es otro, responde 403.
3. El controller recibe `@AuthenticationPrincipal CurrentUser user` y pasa `user.id()` en el
   command.
4. El caso de uso valida la pertenencia (el restaurante es de ese dueño, el pedido es de ese
   cliente) y, si no se cumple, lanza una `ForbiddenException` del módulo.

Los casos de uso y el dominio nunca leen el contexto de seguridad: reciben ids. Por eso la regla de
pertenencia se prueba con fakes. `CurrentUser` está en `shared`, así que ningún módulo depende de
`identity` para saber quién hace la petición. Si un módulo necesita datos de la cuenta, define un
puerto propio hacia los casos de uso de `identity`, como en cualquier otra comunicación entre
módulos.

Suspender una cuenta borra todas sus sesiones. `SuspendAccountUseCase` usa el puerto
`AccountSessions`, y su adaptador en `identity.infrastructure.security` delega en `SessionRevoker`,
que busca las sesiones por `principal_name` con `FindByIndexNameSessionRepository` y las borra. Así
`shared` no conoce a `identity` (regla 5) y solo `shared.infrastructure.security` toca las sesiones
(regla 12). `SessionRevoker` es un `@Component` aparte de `SecuritySessions` porque los tests
`@WebMvcTest` importan `SecurityConfig` sin un repositorio de sesiones.

### Cuándo el dominio tiene lógica

Las reglas del negocio viven en el modelo de dominio: un pedido calcula su total y decide qué cambios
de estado son válidos; un restaurante sabe si puede recibir pedidos. En módulos que son casi CRUD el
modelo es simple, pero las capas se mantienen igual en todos los módulos para que el código sea
predecible.

## Frontend: features aisladas

```text
src/app/
├── core/          Servicios únicos de toda la app: autenticación, carrito, interceptores, errores
├── shared/
│   ├── ui/        Componentes visuales reutilizables sin lógica de negocio, y lo que los
│   │              acompaña: ConfirmationSlot, NoticeSlot y el Announcer (ADR-0012)
│   └── utils/     Funciones puras y pipes
├── layout/        Estructura de la app: header, navegación, footer
└── features/
    └── <feature>/
        ├── <feature>.routes.ts
        ├── pages/        Componentes enrutados: cargan datos y manejan estado
        ├── components/   Componentes de presentación: reciben inputs y emiten outputs
        ├── data-access/  Clientes HTTP (XxxApi), estado compartido (XxxStore) y la lógica que
        │                 repiten varias páginas de la feature (ModerationList en admin)
        └── models/       Interfaces y tipos
```

| Feature            | Contenido                                                |
| ------------------ | -------------------------------------------------------- |
| `auth`             | Registro e inicio de sesión                              |
| `restaurants`      | Explorar restaurantes y ver su menú                      |
| `cart`             | Carrito y confirmación del pedido                        |
| `orders`           | Historial y estado de los pedidos del cliente            |
| `account`          | Datos de la cuenta, teléfono del cliente y salida        |
| `restaurant-admin` | Panel del restaurante: datos, catálogo, pedidos          |
| `admin`            | Panel del administrador: cuentas, restaurantes y pedidos |

### Sesión

`core/auth` concentra la sesión del lado del frontend:

- `SessionStore` pide `GET /api/v1/auth/me` al arrancar la app y expone el usuario actual como
  señal, con tres estados: cargando, sin sesión y con sesión. Un `provideAppInitializer` espera esa
  respuesta antes de la primera navegación, así los guards nunca ven el estado cargando. Si `/me`
  falla por cualquier motivo, la app arranca sin sesión.
- Cada rol tiene su inicio, que da `homeFor(role)`: `/` para el cliente, `/mi-restaurante` para el
  dueño y `/admin` para el admin. El header le da a cada rol un enlace propio: "Mis pedidos"
  (`/pedidos`) al cliente, "Mi restaurante" al dueño y "Panel" al admin.
- Los pedidos del cliente (`/pedidos` y `/pedidos/:id`, de la feature `orders`) llevan
  `roleGuard('CUSTOMER')`. Sus rutas están en `core/orders` (`ORDERS_PATH`, `orderPath(id)`) porque
  también las usan el header y la confirmación del carrito, que enlaza al pedido recién creado. El
  tipo `OrderStatus` y el nombre de cada estado están en `@shared/utils/order-status`, y la insignia
  en `app-order-status-badge`, para que `cart`, `orders`, `restaurant-admin` y `admin` los muestren
  igual sin importarse entre sí. La interfaz `Order`, en cambio, está en cada feature que la usa: es
  la forma del JSON que esa feature lee, como `Restaurant` en `restaurants` y en `restaurant-admin`,
  o `PlatformOrder` en `admin`, y un campo nuevo de la API se agrega en cada una.
- La portada `/` lleva a `/restaurantes`, la lista de la feature `restaurants`, que se ve con o sin
  sesión, igual que el menú de cada restaurante (`/restaurantes/:id`). El estado de los servicios
  quedó en `/estado`, sin enlace en la interfaz.
- `authGuard` y `roleGuard(...)` protegen las rutas por sesión y por rol. Sin sesión llevan a
  `/ingresar?returnUrl=<ruta>`; con otro rol, `roleGuard` lleva al inicio de ese rol. `guestGuard`
  saca de `/ingresar` y `/registro` a quien ya tiene sesión y lo lleva a su inicio.
- `unauthorizedInterceptor` atiende los 401 de las rutas fuera de `/api/v1/auth/`: limpia la sesión
  y lleva a `/ingresar?returnUrl=<ruta actual>`, con `sessionExpired=true` si había sesión para que
  la pantalla avise que terminó. Los 401 de `/me`, `/login` y `/logout` los maneja quien hizo la
  petición.
- Después de ingresar o registrarse se vuelve a `returnUrl` solo si `safeReturnUrl` lo acepta (una
  ruta interna que no es `/ingresar` ni `/registro`); si no, al inicio del rol.
- El CSRF lo resuelve el `HttpClient` de Angular por defecto: lee la cookie `XSRF-TOKEN` y manda el
  header `X-XSRF-TOKEN`.
- El carrito (`CartStore`, en `core/cart`) se ve con o sin sesión, igual que `/carrito`, que no lleva
  guard: la página decide qué ofrece a cada uno. El visitante ve "Ingresar para confirmar", con
  `returnUrl=/carrito`; el cliente, "Confirmar pedido"; el dueño y el admin, un aviso de que solo los
  clientes piden. Ellos tampoco ven "Agregar" en el menú ni el carrito en el header.
- `SessionStore.logOut()` vacía el carrito cuando el backend cierra la sesión. `clear()` no lo
  toca, porque también lo llaman la sesión vencida y el arranque sin sesión: así el carrito sobrevive
  al paso por `/ingresar`.

### Reglas de importación

Están verificadas por ESLint (`eslint-plugin-boundaries`). Si una falla, `npm run lint` falla.

| Desde          | Puede importar                                       |
| -------------- | ---------------------------------------------------- |
| `features/<x>` | `core`, `shared`, `environments` y su propia feature |
| `layout`       | `core`, `shared`, `environments`                     |
| `core`         | `core`, `environments`                               |
| `shared`       | `shared`                                             |
| `app.*` (raíz) | todo                                                 |

Una feature nunca importa de otra. Si dos features necesitan lo mismo, se mueve a `shared` (si es
visual o una utilidad) o a `core` (si es un servicio global).
