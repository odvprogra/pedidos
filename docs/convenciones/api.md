# Convenciones de la API

## Rutas

- REST orientado a recursos, sustantivos en plural y en inglés, bajo `/api/v1`.
- Subrecursos cuando hay pertenencia clara: `/api/v1/restaurants/{id}/products`.
- Acciones que no son CRUD como subrecurso con verbo: `POST /api/v1/orders/{id}/cancel`.
- Rutas en kebab-case; JSON en camelCase.
- La verificación del sistema queda fuera de la versión: `GET /api/health`.
- Si el admin necesita otra vista de una colección que ya tiene una ruta para otro rol, va en
  `/api/v1/admin/<recurso>`: `GET /api/v1/admin/restaurants` (la pública trae solo los visibles) y
  `GET /api/v1/admin/orders` (`/api/v1/orders` es la del cliente). Sus acciones siguen en el recurso
  (`POST /api/v1/restaurants/{id}/suspend`). Una colección que solo ve el admin, como las cuentas, no
  lleva el prefijo.

## Métodos y respuestas

| Operación   | Método          | Respuesta                             |
| ----------- | --------------- | ------------------------------------- |
| Listar      | `GET`           | `200` con la lista o la página        |
| Obtener uno | `GET`           | `200`                                 |
| Crear       | `POST`          | `201` + header `Location` + recurso   |
| Modificar   | `PUT` / `PATCH` | `200` con el recurso actualizado      |
| Eliminar    | `DELETE`        | `204`                                 |
| Acción      | `POST`          | `204`, o `200` si devuelve el recurso |

## Errores

Todas las respuestas de error usan Problem Details ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457))
con un campo `code` estable que el frontend puede usar para decidir qué mostrar.

| Estado | Cuándo                                                                           | `code`                                                |
| ------ | -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `400`  | El request no cumple el formato (Bean Validation, JSON o un id que no es número) | `validation_failed`                                   |
| `401`  | No hay sesión, venció o el login no es válido                                    | `unauthenticated`, `identity.invalid_credentials`     |
| `403`  | Hay sesión pero el rol no alcanza, el recurso es de otro o falta el token CSRF   | `access_denied`, el del dominio, `csrf_invalid`       |
| `404`  | El recurso no existe (`NotFoundException`)                                       | `<modulo>.not_found` o `<modulo>.<recurso>_not_found` |
| `409`  | Conflicto con el estado actual (por ejemplo, un pedido ya entregado)             | el del dominio                                        |
| `422`  | Se rompe una regla del negocio (`DomainException`)                               | el del dominio                                        |

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Datos inválidos",
  "instance": "/api/v1/restaurants",
  "code": "validation_failed",
  "errors": [{ "field": "name", "message": "must not be blank" }]
}
```

## Autenticación

La sesión es una cookie `SESSION` (`HttpOnly`, `SameSite=Lax`) que vence a los 30 minutos sin
actividad ([ADR-0008](../adr/0008-autenticacion-con-sesion-y-roles.md)). El frontend nunca ve ni
guarda credenciales.

| Operación        | Ruta                         | Acceso     | Respuesta                                     |
| ---------------- | ---------------------------- | ---------- | --------------------------------------------- |
| Registrarse      | `POST /api/v1/auth/register` | Público    | `201` + `Location: /api/v1/auth/me` + usuario |
| Iniciar sesión   | `POST /api/v1/auth/login`    | Público    | `200` + usuario                               |
| Cerrar sesión    | `POST /api/v1/auth/logout`   | Con sesión | `204`                                         |
| Usuario actual   | `GET /api/v1/auth/me`        | Con sesión | `200` + usuario                               |
| Guardar teléfono | `PUT /api/v1/auth/me/phone`  | Cliente    | `200` + usuario                               |

```json
{ "id": 7, "name": "Ana Rojas", "email": "ana@correo.com", "role": "CUSTOMER", "phone": "+59171234567" }
```

- `phone` es `null` hasta que el cliente lo guarda; el registro no lo pide. Guardarlo recibe
  `{"phone": "+591 712-34567"}`: falta o en blanco, o con más de 30 caracteres, responde `400` con
  el campo `phone`. Se guarda sin espacios, guiones, puntos ni paréntesis, y lo que queda tiene que
  ser de 7 a 15 dígitos con un `+` opcional adelante; si no, `422` con `identity.invalid_phone`. Un
  dueño o un admin reciben `403` con `access_denied`.

- El registro recibe nombre, correo, contraseña y rol, y acepta los roles `CUSTOMER` y `OWNER`; otro
  rol responde `400`. Las cuentas `ADMIN` solo se crean por configuración.
- Las reglas de la cuenta responden `422`: correo sin formato válido (`identity.invalid_email`),
  contraseña de menos de 8 caracteres (`identity.password_too_short`) o de más de 72 bytes
  (`identity.password_too_long`). El correo se valida después de quitarle los espacios.
- Un login fallido responde lo mismo si el correo no existe que si la contraseña no coincide: `401`
  con `identity.invalid_credentials`. En los dos casos se compara una contraseña con BCrypt, así que
  también tarda lo mismo. Una cuenta suspendida recibe `403` con
  `identity.account_suspended` solo si la contraseña es correcta, y un correo ya registrado, `409`
  con `identity.email_taken`.
- Registrarse o iniciar sesión con una sesión abierta la reemplaza por una nueva.
- Cerrar sesión sin sesión responde `401` con `unauthenticated`.
- Toda petición que modifica (`POST`, `PUT`, `PATCH`, `DELETE`), incluidos el registro y el login,
  lleva el header `X-XSRF-TOKEN` con el valor de la cookie `XSRF-TOKEN`. El `HttpClient` de Angular
  lo hace solo. La primera respuesta del backend, aunque sea un `401`, ya trae esa cookie, así que
  basta con que la app pida `/api/v1/auth/me` al arrancar.
- Cada endpoint declara quién lo puede usar. `GET /api/health`, las rutas de registro e inicio de
  sesión y los `GET` de [restaurantes y menús públicos](#restaurantes-y-menús-públicos) son
  públicos.

## Cuentas

El admin ve todas las cuentas y suspende o reactiva las de clientes y dueños. La cuenta del admin la
crea el backend al arrancar, con `ADMIN_EMAIL` y `ADMIN_PASSWORD` (ver la configuración en el
`README.md`).

| Operación        | Ruta                                    | Acceso | Respuesta          |
| ---------------- | --------------------------------------- | ------ | ------------------ |
| Listar cuentas   | `GET /api/v1/accounts?page=0&size=20`   | Admin  | `200` + una página |
| Suspender cuenta | `POST /api/v1/accounts/{id}/suspend`    | Admin  | `204`              |
| Reactivar cuenta | `POST /api/v1/accounts/{id}/reactivate` | Admin  | `204`              |

La lista acepta `q` (parte del nombre o del correo, hasta 60 caracteres), `role` (`CUSTOMER`,
`OWNER` o `ADMIN`) y `suspended=true` (solo las suspendidas). Un valor que no existe responde `400`.

```json
{
  "items": [
    { "id": 1, "name": "Administrador", "email": "admin@pedidos.com", "role": "ADMIN", "suspended": false },
    { "id": 7, "name": "Ana Rojas", "email": "ana@correo.com", "role": "CUSTOMER", "suspended": true }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 2,
  "totalPages": 1
}
```

- La lista trae todas las cuentas, también las de los admins, en orden de registro (por `id`
  ascendente). Una cuenta nueva cae en la última página, así que las anteriores no se corren.
- Cada cuenta trae id, nombre, correo, rol y si está suspendida. Nunca la contraseña.

- Suspender borra todas las sesiones de la cuenta. La próxima petición con cualquiera de ellas
  responde `401` con `unauthenticated`, y el login, `403` con `identity.account_suspended`.
- Una cuenta de administrador no se suspende, tampoco la propia: `422` con
  `identity.admin_not_suspendable`, y sus sesiones siguen abiertas.
- Un id que no existe responde `404` con `identity.not_found`.
- Las dos acciones son idempotentes: suspender una cuenta suspendida o reactivar una activa responde
  `204` y deja la cuenta como estaba.

## Restaurante del dueño

Cada dueño registra un solo restaurante y lo maneja desde `/mine`. El restaurante sale siempre de la
sesión, así que un dueño nunca ve ni cambia el de otro.

| Operación        | Ruta                                  | Acceso | Respuesta                                                 |
| ---------------- | ------------------------------------- | ------ | --------------------------------------------------------- |
| Registrar        | `POST /api/v1/restaurants`            | Dueño  | `201` + `Location: /api/v1/restaurants/mine` + el recurso |
| Ver el propio    | `GET /api/v1/restaurants/mine`        | Dueño  | `200` + el recurso                                        |
| Editar el propio | `PUT /api/v1/restaurants/mine`        | Dueño  | `200` + el recurso                                        |
| Abrir el propio  | `POST /api/v1/restaurants/mine/open`  | Dueño  | `204`                                                     |
| Cerrar el propio | `POST /api/v1/restaurants/mine/close` | Dueño  | `204`                                                     |

```json
{
  "id": 4,
  "name": "La Casona",
  "description": "Comida criolla",
  "address": "Calle Sucre 245",
  "category": "TRADITIONAL",
  "imageUrl": "https://fotos.pedidos.test/casona.jpg",
  "open": false,
  "suspended": false
}
```

- El registro recibe `name` (hasta 120 caracteres), `description` (opcional, hasta 300), `address`
  (hasta 200), `category` (obligatoria: `TRADITIONAL`, `GRILL`, `CHICKEN`, `PIZZA`, `BURGERS`,
  `SUSHI`, `CAFE` u `OTHER`) e `imageUrl` (opcional, hasta 500). Una categoría que falta responde
  `400` con el campo `category`; una que no está en la lista, `400` con `validation_failed`. Una
  imagen que no es una dirección `http` o `https` responde `422` con `restaurant.invalid_image_url`. Un nombre o una dirección en blanco, o un campo más largo, responde `400` con
  `validation_failed` y el campo en `errors[].field`. Los tres se guardan sin espacios a los
  costados, y una descripción vacía queda en `null`.
- Un restaurante nuevo empieza cerrado y sin suspender. Un segundo registro del mismo dueño responde
  `409` con `restaurant.already_registered`.
- Editar recibe los mismos campos que el registro, con las mismas reglas, y responde el recurso. No
  cambia si está abierto ni si está suspendido.
- Si el dueño todavía no registró su restaurante, `GET`, `PUT`, `open` y `close` responden `404` con
  `restaurant.not_found`. El frontend usa ese código para mostrar el formulario de registro.
- Abrir y cerrar son idempotentes: abrir uno abierto o cerrar uno cerrado responde `204` y lo deja
  como estaba.
- Un restaurante suspendido no se abre: `409` con `restaurant.suspended`. Cerrarlo sí responde
  `204`. El dueño lo sigue viendo en `/mine`, con `suspended: true`. Lo suspende y lo reactiva el
  admin ([Restaurantes del admin](#restaurantes-del-admin)).

## Menú del dueño

El dueño arma el menú de su restaurante con categorías y productos. Como en `/mine`, el restaurante
sale siempre de la sesión.

| Operación               | Ruta                                                         | Acceso | Respuesta                         |
| ----------------------- | ------------------------------------------------------------ | ------ | --------------------------------- |
| Ver el menú propio      | `GET /api/v1/restaurants/mine/catalog`                       | Dueño  | `200` + el menú                   |
| Crear una categoría     | `POST /api/v1/restaurants/mine/categories`                   | Dueño  | `201` + `Location` + la categoría |
| Renombrar una categoría | `PUT /api/v1/restaurants/mine/categories/{id}`               | Dueño  | `200` + la categoría              |
| Borrar una categoría    | `DELETE /api/v1/restaurants/mine/categories/{id}`            | Dueño  | `204`                             |
| Crear un producto       | `POST /api/v1/restaurants/mine/products`                     | Dueño  | `201` + `Location` + el producto  |
| Editar un producto      | `PUT /api/v1/restaurants/mine/products/{id}`                 | Dueño  | `200` + el producto               |
| Borrar un producto      | `DELETE /api/v1/restaurants/mine/products/{id}`              | Dueño  | `204`                             |
| Marcar agotado          | `POST /api/v1/restaurants/mine/products/{id}/mark-sold-out`  | Dueño  | `204`                             |
| Marcar disponible       | `POST /api/v1/restaurants/mine/products/{id}/mark-available` | Dueño  | `204`                             |

```json
{
  "categories": [
    {
      "id": 3,
      "name": "Platos fuertes",
      "products": [
        {
          "id": 10,
          "categoryId": 3,
          "name": "Silpancho",
          "description": "Con arroz y huevo",
          "price": 45.00,
          "available": true,
          "imageUrl": null
        }
      ]
    },
    { "id": 5, "name": "Bebidas", "products": [] }
  ]
}
```

- El menú trae las categorías en el orden en que se crearon, cada una con sus productos también en
  orden de creación. No se pagina: un menú tiene un tamaño acotado y se muestra entero.
- Crear y renombrar una categoría reciben `{"name": "Bebidas"}`, hasta 60 caracteres. Crear y editar
  un producto reciben `categoryId`, `name` (hasta 120), `description` (opcional, hasta 300),
  `price` (mayor que 0, con hasta 10 dígitos enteros y 2 decimales) e `imageUrl` (opcional, hasta
  500; una dirección que no es `http` o `https` responde `422` con `catalog.invalid_image_url`). Si un campo falta o no cumple,
  responde `400` con `validation_failed` y el campo en `errors[].field`. Los textos se guardan sin
  espacios a los costados, una descripción vacía queda en `null` y el precio vuelve con dos
  decimales (`45` se guarda como `45.00`).
- Un nombre de categoría que el restaurante ya usa, sin distinguir mayúsculas, responde `409` con
  `catalog.category_name_taken`. Cambiar solo las mayúsculas del propio nombre sí se puede, y otro
  restaurante puede usar el mismo nombre.
- Una categoría con productos no se borra, aunque estén agotados: `409` con
  `catalog.category_not_empty`. Primero se mueven o se borran sus productos.
- Un producto nuevo está disponible. Editar reemplaza la categoría, el nombre, la descripción, el
  precio y la imagen, y no cambia si está agotado. Marcar agotado o disponible es idempotente.
- El `Location` de una categoría o un producto creado (`/mine/categories/{id}`,
  `/mine/products/{id}`) es la ruta donde se edita y se borra; no tiene `GET`, porque el menú se lee
  entero en `/mine/catalog`.
- Un id que no existe responde `404` con `catalog.category_not_found` o `catalog.product_not_found`.
  Una categoría o un producto de otro restaurante, también el `categoryId` del body, responde `403`
  con `catalog.not_owner`.
- Si el dueño todavía no registró su restaurante, todas responden `404` con `restaurant.not_found`,
  igual que `/mine`.
- El menú se edita igual con el restaurante abierto, cerrado o suspendido. Un cambio de precio solo
  afecta a los pedidos que se confirmen después.

## Restaurantes y menús públicos

Cualquiera, con o sin sesión, explora los restaurantes y lee sus menús. Solo son públicas para
`GET`; registrar un restaurante y todo lo que está bajo `/mine` sigue exigiendo sesión.

| Operación           | Ruta                                     | Acceso  | Respuesta          |
| ------------------- | ---------------------------------------- | ------- | ------------------ |
| Listar restaurantes | `GET /api/v1/restaurants?page=0&size=20` | Público | `200` + una página |
| Ver un restaurante  | `GET /api/v1/restaurants/{id}`           | Público | `200` + el recurso |
| Ver el menú de uno  | `GET /api/v1/restaurants/{id}/catalog`   | Público | `200` + el menú    |

La lista acepta tres filtros opcionales que se combinan:

- `q`: parte del nombre, sin distinguir mayúsculas, hasta 60 caracteres (`%` y `_` se buscan como
  texto, no como comodines).
- `category`: una categoría de cocina (`PIZZA`, `BURGERS`…).
- `open=true`: solo los que reciben pedidos ahora.

Un filtro que no existe, como `category=LOST`, o una búsqueda más larga responden `400` con
`validation_failed`. Los abiertos siguen primero.

```json
{
  "items": [
    {
      "id": 4,
      "name": "La Casona",
      "description": "Comida criolla",
      "address": "Calle Sucre 245",
      "category": "TRADITIONAL",
      "imageUrl": "https://fotos.pedidos.test/casona.jpg",
      "open": true
    }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 1,
  "totalPages": 1
}
```

- El listado trae solo los restaurantes visibles, los que no están suspendidos. Primero los
  abiertos y después los cerrados, y dentro de cada grupo en orden de registro (por `id`
  ascendente). Un restaurante que abre o cierra cambia de lugar en la lista.
- El listado y el detalle traen `id`, `name`, `description`, `address`, `category`, `imageUrl` y
  `open`. No traen
  `suspended`, que en público siempre sería `false`, ni el dueño.
- Un restaurante recién registrado ya aparece, cerrado y con el menú vacío: la visibilidad depende
  solo de la suspensión.
- El menú tiene la misma forma que el del dueño (`/mine/catalog`), en el mismo orden y con los
  productos agotados en su lugar con `available: false`. Las categorías sin productos no aparecen,
  así que un menú sin productos responde `{"categories": []}`. Un restaurante cerrado muestra su
  menú igual.
- Un restaurante suspendido o un id que no existe responden lo mismo en el detalle y en el menú:
  `404` con `restaurant.not_found` y el mensaje neutro "No encontramos el restaurante". Así no se
  distingue un local suspendido de uno que no existe. Un id que no es número responde `400` con
  `validation_failed`.
- En `SecurityConfig`, `/api/v1/restaurants/mine/**` se declara antes que las rutas públicas, porque
  `/api/v1/restaurants/*` y `/*/catalog` también coincidirían con `/mine` y `/mine/catalog`.

## Restaurantes del admin

El admin ve todos los restaurantes, también los suspendidos, y los suspende o los reactiva.
Suspender saca un local de la plataforma sin borrar sus datos.

| Operación             | Ruta                                           | Acceso | Respuesta          |
| --------------------- | ---------------------------------------------- | ------ | ------------------ |
| Listar restaurantes   | `GET /api/v1/admin/restaurants?page=0&size=20` | Admin  | `200` + una página |
| Suspender restaurante | `POST /api/v1/restaurants/{id}/suspend`        | Admin  | `200` + el recurso |
| Reactivar restaurante | `POST /api/v1/restaurants/{id}/reactivate`     | Admin  | `200` + el recurso |

La lista acepta `q` (parte del nombre) y `state` (`OPEN`, `CLOSED` o `SUSPENDED`). A diferencia de la
pública, incluye los suspendidos.

```json
{
  "items": [
    {
      "id": 4,
      "name": "La Casona",
      "description": "Comida criolla",
      "address": "Calle Sucre 245",
      "category": "TRADITIONAL",
      "imageUrl": "https://fotos.pedidos.test/casona.jpg",
      "open": true,
      "suspended": false
    },
    {
      "id": 5,
      "name": "Pizzería Napoli",
      "description": null,
      "address": "Av. Banzer 120",
      "category": "PIZZA",
      "imageUrl": null,
      "open": false,
      "suspended": true
    }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 2,
  "totalPages": 1
}
```

- La lista va en `/admin/restaurants` porque `GET /api/v1/restaurants` es público y trae solo los
  visibles, con otra forma y otro orden: es la vista del admin sobre una colección que también tiene
  vista pública, como `/admin/orders` lo es sobre los pedidos del cliente. No se abre en `SecurityConfig`; la protege su
  `@PreAuthorize`. Las acciones van en el recurso, como en las cuentas.
- La lista trae todos los restaurantes en orden de registro (por `id` ascendente), con la forma del
  restaurante del dueño. Un local que abre, cierra o se suspende no cambia de lugar. No trae el
  dueño: `restaurant` solo guarda su id.
- Suspender también cierra el restaurante. Reactivarlo lo deja cerrado, y el dueño decide cuándo
  abrir.
- Las dos acciones responden `200` con el restaurante como quedó, no `204` como las cuentas.
  Suspender cambia `suspended` y `open`, y así la interfaz muestra lo que guardó el backend sin
  repetir la regla.
- Son idempotentes: suspender uno suspendido o reactivar uno activo responde `200` y lo deja como
  estaba. Uno activo y abierto sigue abierto.
- Un id que no existe responde `404` con `restaurant.not_found`; uno que no es número, `400` con
  `validation_failed` y el campo `id`. Un cliente o un dueño reciben `403` con `access_denied`.
- Mientras está suspendido:
  - el listado público no lo trae, y el detalle y el menú responden `404`
    ([Restaurantes y menús públicos](#restaurantes-y-menús-públicos));
  - un pedido nuevo responde `422` con `order.restaurant_unavailable`. Confirmar un pedido no bloquea
    el restaurante, así que uno que llega en el mismo instante que la suspensión puede quedar
    pendiente; el dueño lo atiende o lo rechaza como cualquier pedido en curso;
  - el dueño lo ve en `/mine`, edita su menú y termina sus pedidos en curso, pero no lo abre;
  - el cliente sigue viendo sus pedidos y puede cancelar uno pendiente.
- Suspender el restaurante no toca la cuenta del dueño ni sus sesiones, y suspender la cuenta no
  toca el restaurante.
- Si el dueño abre o cierra mientras el admin suspende, el segundo cambio espera al primero
  ([ADR-0011](../adr/0011-cambios-de-estado-del-restaurante-con-bloqueo-de-fila.md)): una suspensión
  confirmada no se deshace.

## Pedidos

El cliente confirma el carrito y el pedido queda pendiente en el restaurante. No hay envío ni pago:
lo retira en el local. Después sigue sus pedidos y puede cancelar uno mientras está pendiente.

| Operación           | Ruta                                | Acceso  | Respuesta                                           |
| ------------------- | ----------------------------------- | ------- | --------------------------------------------------- |
| Confirmar un pedido | `POST /api/v1/orders`               | Cliente | `201` + `Location: /api/v1/orders/{id}` + el pedido |
| Listar los propios  | `GET /api/v1/orders?page=0&size=20` | Cliente | `200` + una página de pedidos                       |
| Ver uno propio      | `GET /api/v1/orders/{id}`           | Cliente | `200` + el pedido                                   |
| Cancelar uno propio | `POST /api/v1/orders/{id}/cancel`   | Cliente | `200` + el pedido cancelado                         |
| Seguir los cambios  | `GET /api/v1/orders/events`         | Cliente | `200` + un stream `text/event-stream`               |

```json
{
  "restaurantId": 4,
  "items": [{ "productId": 10, "quantity": 2 }, { "productId": 12, "quantity": 1 }],
  "note": "Sin cebolla"
}
```

```json
{
  "id": 42,
  "restaurantId": 4,
  "restaurantName": "La Casona",
  "restaurantAddress": "Calle Sucre 245",
  "customerName": "Ana Rojas",
  "customerPhone": "+59171234567",
  "note": "Sin cebolla",
  "status": "PLACED",
  "rejectionReason": null,
  "total": 100.50,
  "placedAt": "2026-11-08T15:00:00Z",
  "updatedAt": "2026-11-08T15:00:00Z",
  "items": [
    { "productId": 10, "productName": "Silpancho", "unitPrice": 45.00, "quantity": 2, "subtotal": 90.00 },
    { "productId": 12, "productName": "Limonada", "unitPrice": 10.50, "quantity": 1, "subtotal": 10.50 }
  ]
}
```

- El body trae el restaurante, por cada producto su id y la cantidad, y `note`, opcional y de hasta
  200 caracteres. Cualquier otro campo, como un precio, un total, un cliente o un teléfono, se
  ignora: los precios salen del menú, y el cliente, su nombre y su teléfono, de la cuenta de la
  sesión.
- Si falta `restaurantId` o `items`, si un ítem es `null` o le falta `productId` o `quantity`,
  responde `400` con `validation_failed` y el campo en `errors[].field` (`items[0].quantity`). Un
  valor que no es número también responde `400`. Una nota de más de 200 caracteres responde `400`
  con el campo `note`; una en blanco se guarda como `null`.
- Las reglas del pedido responden `422` con el código de
  [modelo-de-datos.md](../modelo-de-datos.md#confirmar-un-pedido): `order.empty`,
  `order.invalid_quantity`, `order.duplicate_product`, `order.phone_required` (la cuenta todavía no
  tiene teléfono), `order.restaurant_unavailable` y `order.product_unavailable`. Una lista vacía o una cantidad fuera de 1 a 99 son reglas del pedido,
  no del formato. Se revisan en ese orden y responde la primera que falla; ante cualquiera, no se
  guarda nada.
- Un restaurante que no existe, está suspendido o está cerrado responde lo mismo,
  `order.restaurant_unavailable`, y un producto que no existe, es de otro restaurante o está agotado,
  `order.product_unavailable`. El mensaje no dice cuál de los casos fue.
- El pedido nace en `PLACED`, con `placedAt` y `updatedAt` iguales y en UTC. Cada línea copia el
  nombre y el precio que el producto tiene al confirmar, y `subtotal` y `total` los calcula el
  backend. También copia el nombre y el teléfono de la cuenta y el nombre y la dirección del
  restaurante: cambiarlos después no cambia el pedido.
- `rejectionReason` es `null` salvo en un pedido rechazado. `customerPhone` puede venir en `null`
  en los pedidos confirmados antes de que el teléfono fuera obligatorio.
- Un dueño o un admin reciben `403` con `access_denied` en todas las rutas de esta tabla. El
  `Location` apunta a `GET /api/v1/orders/{id}`.

### Historial del cliente

- La lista trae solo los pedidos del cliente de la sesión, con sus ítems y la misma forma que el
  pedido de arriba. Van los más nuevos primero (por `placedAt` descendente y, si coinciden, por `id`
  descendente), así un pedido recién confirmado aparece arriba de la primera página.
- `updatedAt` es la hora del último cambio de estado; mientras el pedido está pendiente, es igual a
  `placedAt`.
- Ver o cancelar un pedido que no existe responde `404` con `order.not_found`; uno de otro cliente,
  `403` con `order.not_owner`. Se revisa en ese orden, y recién después el estado: un pedido aceptado
  de otro cliente responde `403`, no `409`. Un id que no es número responde `400` con
  `validation_failed` y el campo `id`.
- Cancelar solo se puede con el pedido en `PLACED`. En cualquier otro estado, también si ya estaba
  cancelado, responde `409` con `order.invalid_transition` y el pedido no cambia. Los nombres y las
  transiciones de cada estado están en
  [modelo-de-datos.md](../modelo-de-datos.md#estados).
- Cancelar responde `200` con el pedido actualizado, no `204`: así la interfaz muestra el estado y la
  hora que guardó el backend sin calcularlos. La interfaz oculta "Cancelar pedido" cuando el estado
  ya no lo permite, pero quien decide es el backend.

## Pedidos del restaurante

El dueño recibe los pedidos de su restaurante y los lleva hasta que el cliente los retira. Como en
`/mine`, el restaurante sale siempre de la sesión.

| Operación          | Ruta                                                        | Acceso | Respuesta                     |
| ------------------ | ----------------------------------------------------------- | ------ | ----------------------------- |
| Listar los pedidos | `GET /api/v1/restaurants/mine/orders?status=PLACED&page=0`  | Dueño  | `200` + una página de pedidos |
| Aceptar            | `POST /api/v1/restaurants/mine/orders/{id}/accept`          | Dueño  | `200` + el pedido             |
| Rechazar           | `POST /api/v1/restaurants/mine/orders/{id}/reject`          | Dueño  | `200` + el pedido             |
| Empezar a preparar | `POST /api/v1/restaurants/mine/orders/{id}/start-preparing` | Dueño  | `200` + el pedido             |
| Marcar listo       | `POST /api/v1/restaurants/mine/orders/{id}/mark-ready`      | Dueño  | `200` + el pedido             |
| Entregar           | `POST /api/v1/restaurants/mine/orders/{id}/mark-picked-up`  | Dueño  | `200` + el pedido             |
| Seguir los cambios | `GET /api/v1/restaurants/mine/orders/events`                | Dueño  | `200` + un stream             |

- La lista trae los pedidos del restaurante del dueño con la forma del pedido del cliente, ítems
  incluidos, y en el mismo orden: los más nuevos primero. `status` es opcional y se puede repetir
  (`?status=PLACED&status=ACCEPTED&status=IN_PREPARATION&status=READY`): sin él vienen todos. Un estado que no existe
  responde `400` con `validation_failed` y el campo `status`. La paginación es la de siempre.
- Cada acción hace una sola transición: aceptar y rechazar desde `PLACED`, empezar a preparar desde
  `ACCEPTED`, marcar listo desde `IN_PREPARATION` y entregar desde `READY`. En cualquier otro estado, también si el cliente ya canceló o
  si la acción se repite, responde `409` con `order.invalid_transition` y el pedido no cambia.
- Rechazar recibe el motivo: `{"reason": "TOO_BUSY"}`, uno de `OUT_OF_STOCK`, `CLOSING` o
  `TOO_BUSY` ([modelo-de-datos.md](../modelo-de-datos.md#estados)). Sin motivo responde `400` con el
  campo `reason`, y un motivo que no está en la lista o un body que no se puede leer, `400` con
  `validation_failed`. El pedido rechazado vuelve con `rejectionReason`.
- Un pedido que no existe responde `404` con `order.not_found`; uno de otro restaurante, `403` con
  `order.not_owner`. Si el dueño todavía no registró su restaurante, todas responden `404` con
  `restaurant.not_found`, antes de mirar el pedido, igual que `/mine`.
- El dueño atiende y termina sus pedidos con el restaurante abierto, cerrado o suspendido: cerrar
  solo corta los pedidos nuevos.
- Un cliente o un admin reciben `403` con `access_denied`.
- Si el cliente cancela mientras el dueño acepta, uno de los dos recibe `409`
  ([ADR-0010](../adr/0010-cambios-de-estado-del-pedido-con-bloqueo-de-fila.md)).

## Pedidos en vivo

Los dos canales `.../events` avisan cuando se confirma o cambia un pedido, sin que la interfaz
recargue ([ADR-0015](../adr/0015-pedidos-en-vivo-con-server-sent-events.md)). Son Server-Sent
Events: la respuesta es `text/event-stream` y queda abierta.

```text
event:ready
retry:3000
data:

event:order
data:{"orderId":42,"status":"ACCEPTED"}

:keep-alive
```

- Al conectarse llega `ready`, que también le dice al navegador que espere 3 segundos antes de
  reconectarse si se corta.
- Cada `order` trae solo el id y el estado nuevo. La interfaz vuelve a pedir el pedido o la lista
  por la ruta de siempre.
- El dueño recibe los pedidos de su restaurante: los nuevos, cada paso y las cancelaciones del
  cliente. El cliente recibe los suyos. Un pedido llega a todas las pestañas abiertas de esa cuenta.
- Solo se avisa lo que ya se guardó: un cambio que se deshace no llega.
- No se guardan avisos. Lo que pasa mientras el navegador está desconectado se recupera recargando
  la lista al reconectarse.
- Cada 25 segundos llega un comentario (`:keep-alive`) para que ningún proxy corte la conexión por
  inactividad. La conexión dura hasta 30 minutos y el navegador se reconecta solo.
- Los permisos son los de las otras rutas de cada tabla: sin sesión `401`, otro rol `403` con
  `access_denied`, y un dueño sin restaurante `404` con `restaurant.not_found`.

## Pedidos de la plataforma

El admin consulta todos los pedidos, de cualquier cliente y restaurante, sin cambiarlos.

| Operación          | Ruta                                      | Acceso | Respuesta                     |
| ------------------ | ----------------------------------------- | ------ | ----------------------------- |
| Listar los pedidos | `GET /api/v1/admin/orders?page=0&size=20` | Admin  | `200` + una página de pedidos |

Acepta `status` repetido (`?status=PICKED_UP&status=REJECTED&status=CANCELLED`) para ver solo esos
estados, como la lista del dueño.

- Cada pedido tiene la forma del pedido del cliente, ítems incluidos, y van los más nuevos primero
  (`placed_at desc, id desc`). La paginación es la de siempre.
- Un cliente o un dueño reciben `403` con `access_denied`; sin sesión, `401`.

## Paginación

Las listas que pueden crecer se paginan con `?page=0&size=20` y responden:

```json
{ "items": [], "page": 0, "size": 20, "totalItems": 0, "totalPages": 0 }
```

- `page` empieza en 0 y va hasta 1.000.000; por defecto es 0. `size` va de 1 a 100; por defecto
  es 20. Fuera de esos límites, o con un valor que no es número, responde `400` con
  `validation_failed` y el parámetro en `errors[].field`. El valor no se recorta en silencio.
- Una página después de la última responde `200` con `items` vacío y los totales reales, no `404`.
- Cada lista paginada documenta su orden, y el orden es estable: dos pedidos iguales devuelven lo
  mismo en el mismo orden.
- En el backend, el puerto devuelve un `PageResult` (`shared.domain.model`) y el controller responde
  con `PageResponse.from(...)` (`shared.infrastructure.web`). En el frontend, la forma es `Page<T>`
  (`core/http`).

## Datos

- Fechas en ISO-8601 y UTC: `"2026-10-14T21:30:00Z"`.
- Dinero como número con dos decimales en bolivianos: `"price": 45.00`.
- El total de un pedido lo calcula el backend. El frontend puede mostrar el total del carrito, que
  es una estimación, pero el valor que vale es el que devuelve la API al crear el pedido.
