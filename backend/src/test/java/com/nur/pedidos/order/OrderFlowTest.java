package com.nur.pedidos.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.nur.pedidos.TestcontainersConfiguration;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@Import(TestcontainersConfiguration.class)
class OrderFlowTest {

    private static final String MINE = "/api/v1/restaurants/mine/orders";
    private static final ReasonBody TOO_BUSY = new ReasonBody("TOO_BUSY");

    @Autowired
    private RestTestClient client;

    @Test
    void aCustomerOrdersFromTheMenuOfAnOpenRestaurant() {
        Menu menu = openRestaurantWithMenu("rosa@pedido.com");
        Account customer = registerCustomer("ana@pedido.com");

        var result = customer.post(
                        "/api/v1/orders",
                        new OrderBody(
                                menu.restaurantId(),
                                List.of(new LineBody(menu.silpancho(), 2), new LineBody(menu.lemonade(), 3))))
                .expectStatus()
                .isCreated()
                .expectBody(OrderView.class)
                .returnResult();

        OrderView order = result.getResponseBody();
        assertThat(result.getResponseHeaders().getLocation()).hasToString("/api/v1/orders/" + order.id());
        assertThat(order)
                .extracting(OrderView::restaurantId, OrderView::restaurantName, OrderView::status, OrderView::total)
                .containsExactly(menu.restaurantId(), "La Casona", "PLACED", new BigDecimal("121.50"));
        assertThat(order.placedAt()).isNotNull().isEqualTo(order.updatedAt());
        assertThat(order.items())
                .containsExactly(
                        new ItemView(
                                menu.silpancho(), "Silpancho", new BigDecimal("45.00"), 2, new BigDecimal("90.00")),
                        new ItemView(menu.lemonade(), "Limonada", new BigDecimal("10.50"), 3, new BigDecimal("31.50")));
    }

    @Test
    void theOwnerSeesWhoToHandTheOrderToAndTheCustomerSeesWhereToPickItUp() {
        Menu menu = openRestaurantWithMenu("noemi@pedido.com");
        Account customer = registerCustomer("julia@pedido.com");

        Long orderId = customer.post(
                        "/api/v1/orders",
                        new NotedOrderBody(
                                menu.restaurantId(), List.of(new LineBody(menu.silpancho(), 1)), "  Sin cebolla "))
                .expectStatus()
                .isCreated()
                .expectBody(IdView.class)
                .returnResult()
                .getResponseBody()
                .id();

        menu.owner()
                .get(MINE)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.items[0].id")
                .isEqualTo(orderId)
                .jsonPath("$.items[0].customerName")
                .isEqualTo("Rosa Mamani")
                .jsonPath("$.items[0].customerPhone")
                .isEqualTo("71234567")
                .jsonPath("$.items[0].note")
                .isEqualTo("Sin cebolla");
        customer.get("/api/v1/orders/" + orderId)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.restaurantAddress")
                .isEqualTo("Calle Sucre 245");
    }

    @Test
    void aCustomerAddsTheirPhoneBeforeTheirFirstOrder() {
        Menu menu = openRestaurantWithMenu("ofelia@pedido.com");
        Account customer = register("hector@pedido.com", "CUSTOMER");

        customer.post("/api/v1/orders", silpanchoFrom(menu))
                .expectStatus()
                .isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.phone_required");
        menu.owner().get(MINE).expectBody().jsonPath("$.totalItems").isEqualTo(0);

        customer.put("/api/v1/auth/me/phone", new PhoneBody("+591 765-43210"))
                .expectStatus()
                .isOk();

        customer.post("/api/v1/orders", silpanchoFrom(menu))
                .expectStatus()
                .isCreated()
                .expectBody()
                .jsonPath("$.customerPhone")
                .isEqualTo("+59176543210");
    }

    @Test
    void anOrderKeepsThePhoneItWasPlacedWithWhenTheCustomerChangesIt() {
        Menu menu = openRestaurantWithMenu("rita@pedido.com");
        Account customer = registerCustomer("omar@pedido.com");
        Long orderId = place(customer, menu);

        customer.put("/api/v1/auth/me/phone", new PhoneBody("76543210"))
                .expectStatus()
                .isOk();

        customer.get("/api/v1/orders/" + orderId)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.customerPhone")
                .isEqualTo("71234567");
    }

    @Test
    void theCustomerSeesWhyTheRestaurantRejectedTheirOrder() {
        Menu menu = openRestaurantWithMenu("pia@pedido.com");
        Account customer = registerCustomer("ines@pedido.com");
        Long orderId = place(customer, menu);

        menu.owner()
                .post(MINE + "/" + orderId + "/reject", new ReasonBody("OUT_OF_STOCK"))
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.status")
                .isEqualTo("REJECTED");

        customer.get("/api/v1/orders/" + orderId)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.status")
                .isEqualTo("REJECTED")
                .jsonPath("$.rejectionReason")
                .isEqualTo("OUT_OF_STOCK");
    }

    @Test
    void aCustomerCannotOrderFromARestaurantThatClosed() {
        Menu menu = openRestaurantWithMenu("luis@pedido.com");
        Account customer = registerCustomer("carla@pedido.com");
        menu.owner().act("/api/v1/restaurants/mine/close").expectStatus().isNoContent();

        customer.post("/api/v1/orders", silpanchoFrom(menu))
                .expectStatus()
                .isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.restaurant_unavailable");
    }

    @Test
    void aCustomerCannotOrderAProductThatSoldOut() {
        Menu menu = openRestaurantWithMenu("eva@pedido.com");
        Account customer = registerCustomer("pablo@pedido.com");
        menu.owner()
                .act("/api/v1/restaurants/mine/products/" + menu.silpancho() + "/mark-sold-out")
                .expectStatus()
                .isNoContent();

        customer.post("/api/v1/orders", silpanchoFrom(menu))
                .expectStatus()
                .isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.product_unavailable");
    }

    @Test
    void aCustomerIsToldThatAnUnknownRestaurantIsNotTakingOrders() {
        Account customer = registerCustomer("diego@pedido.com");

        customer.post("/api/v1/orders", new OrderBody(999_999L, List.of(new LineBody(1L, 1))))
                .expectStatus()
                .isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.restaurant_unavailable");
    }

    @Test
    void aCustomerFollowsTheirPendingOrderAndCancelsIt() {
        Menu menu = openRestaurantWithMenu("marta@pedido.com");
        Account customer = registerCustomer("sofia@pedido.com");
        Long orderId = place(customer, menu);

        customer.get("/api/v1/orders")
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.totalItems")
                .isEqualTo(1)
                .jsonPath("$.items[0].id")
                .isEqualTo(orderId)
                .jsonPath("$.items[0].status")
                .isEqualTo("PLACED");
        customer.act("/api/v1/orders/" + orderId + "/cancel")
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.status")
                .isEqualTo("CANCELLED");
        customer.act("/api/v1/orders/" + orderId + "/cancel")
                .expectStatus()
                .isEqualTo(HttpStatus.CONFLICT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.invalid_transition");

        customer.get("/api/v1/orders/" + orderId)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.status")
                .isEqualTo("CANCELLED");
    }

    @Test
    void aCustomerCannotSeeNorCancelTheOrderOfAnotherCustomer() {
        Menu menu = openRestaurantWithMenu("hugo@pedido.com");
        Long orderId = place(registerCustomer("vale@pedido.com"), menu);
        Account intruder = registerCustomer("tomas@pedido.com");

        intruder.get("/api/v1/orders/" + orderId)
                .expectStatus()
                .isForbidden()
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.not_owner");
        intruder.act("/api/v1/orders/" + orderId + "/cancel")
                .expectStatus()
                .isForbidden()
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.not_owner");
        intruder.get("/api/v1/orders")
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.totalItems")
                .isEqualTo(0);
    }

    @Test
    void anOrderGoesFromPlacedToPickedUpEvenAfterTheRestaurantCloses() {
        Menu menu = openRestaurantWithMenu("nora@pedido.com");
        Account customer = registerCustomer("leo@pedido.com");
        Long orderId = place(customer, menu);

        menu.owner()
                .get(MINE + "?status=PLACED")
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.totalItems")
                .isEqualTo(1)
                .jsonPath("$.items[0].id")
                .isEqualTo(orderId);
        expectStatus(menu.owner().act(MINE + "/" + orderId + "/accept"), "ACCEPTED");
        customer.act("/api/v1/orders/" + orderId + "/cancel")
                .expectStatus()
                .isEqualTo(HttpStatus.CONFLICT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.invalid_transition");
        menu.owner().act("/api/v1/restaurants/mine/close").expectStatus().isNoContent();
        expectStatus(menu.owner().act(MINE + "/" + orderId + "/start-preparing"), "IN_PREPARATION");
        expectStatus(menu.owner().act(MINE + "/" + orderId + "/mark-ready"), "READY");
        expectStatus(menu.owner().act(MINE + "/" + orderId + "/mark-picked-up"), "PICKED_UP");

        expectStatus(customer.get("/api/v1/orders/" + orderId), "PICKED_UP");
        menu.owner()
                .get(MINE + "?status=PLACED&status=ACCEPTED&status=IN_PREPARATION&status=READY")
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.totalItems")
                .isEqualTo(0);
    }

    @Test
    void anOrderKeepsThePriceOfTheMomentItWasPlacedWhenTheOwnerChangesIt() {
        Menu menu = openRestaurantWithMenu("vera@pedido.com");
        Long majadito = createProduct(menu.owner(), menu.categoryId(), "Majadito", "35");
        Account customer = registerCustomer("irene@pedido.com");
        Long orderId = customer.post(
                        "/api/v1/orders", new OrderBody(menu.restaurantId(), List.of(new LineBody(majadito, 2))))
                .expectStatus()
                .isCreated()
                .expectBody(IdView.class)
                .returnResult()
                .getResponseBody()
                .id();

        menu.owner()
                .put(
                        "/api/v1/restaurants/mine/products/" + majadito,
                        new ProductBody(menu.categoryId(), "Majadito", null, new BigDecimal("40")))
                .expectStatus()
                .isOk();

        OrderView order = customer.get("/api/v1/orders/" + orderId)
                .expectStatus()
                .isOk()
                .expectBody(OrderView.class)
                .returnResult()
                .getResponseBody();
        assertThat(order.total()).isEqualTo(new BigDecimal("70.00"));
        assertThat(order.items())
                .containsExactly(
                        new ItemView(majadito, "Majadito", new BigDecimal("35.00"), 2, new BigDecimal("70.00")));
        client.get()
                .uri("/api/v1/restaurants/" + menu.restaurantId() + "/catalog")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.categories[0].products[?(@.name == 'Majadito')].price")
                .isEqualTo(List.of(40.0));
    }

    @Test
    void theOwnerCannotAcceptAnOrderTheCustomerAlreadyCancelled() {
        Menu menu = openRestaurantWithMenu("olga@pedido.com");
        Account customer = registerCustomer("mateo@pedido.com");
        Long orderId = place(customer, menu);
        expectStatus(customer.act("/api/v1/orders/" + orderId + "/cancel"), "CANCELLED");

        menu.owner()
                .act(MINE + "/" + orderId + "/accept")
                .expectStatus()
                .isEqualTo(HttpStatus.CONFLICT)
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.invalid_transition");

        expectStatus(customer.get("/api/v1/orders/" + orderId), "CANCELLED");
    }

    @Test
    void anOwnerCannotSeeNorChangeTheOrdersOfAnotherRestaurant() {
        Menu menu = openRestaurantWithMenu("gina@pedido.com");
        Long orderId = place(registerCustomer("raul@pedido.com"), menu);
        Menu other = openRestaurantWithMenu("ivan@pedido.com");

        other.owner()
                .post(MINE + "/" + orderId + "/reject", TOO_BUSY)
                .expectStatus()
                .isForbidden()
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("order.not_owner");
        other.owner()
                .get(MINE)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.totalItems")
                .isEqualTo(0);
        menu.owner()
                .get(MINE)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.items[0].status")
                .isEqualTo("PLACED");
    }

    @ParameterizedTest
    @ValueSource(strings = {"accept", "reject", "start-preparing", "mark-ready", "mark-picked-up"})
    void aCustomerCannotChangeTheStatusOfTheirOwnOrder(String action) {
        Menu menu = openRestaurantWithMenu("owner-" + action + "@pedido.com");
        Account customer = registerCustomer("customer-" + action + "@pedido.com");
        Long orderId = place(customer, menu);

        customer.post(MINE + "/" + orderId + "/" + action, TOO_BUSY)
                .expectStatus()
                .isForbidden()
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("access_denied");

        expectStatus(customer.get("/api/v1/orders/" + orderId), "PLACED");
    }

    @Test
    void aVisitorWithoutSessionCannotOrderNorReadOrders() {
        Menu menu = openRestaurantWithMenu("elsa@pedido.com");
        Long orderId = place(registerCustomer("bruno@pedido.com"), menu);
        String csrfToken = csrfToken();

        client.post()
                .uri("/api/v1/orders")
                .cookie("XSRF-TOKEN", csrfToken)
                .header("X-XSRF-TOKEN", csrfToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(silpanchoFrom(menu))
                .exchange()
                .expectStatus()
                .isUnauthorized()
                .expectBody()
                .jsonPath("$.code")
                .isEqualTo("unauthenticated");
        client.get().uri("/api/v1/orders").exchange().expectStatus().isUnauthorized();
        client.get().uri("/api/v1/orders/" + orderId).exchange().expectStatus().isUnauthorized();
        client.get().uri(MINE).exchange().expectStatus().isUnauthorized();
        client.get().uri("/api/v1/admin/orders").exchange().expectStatus().isUnauthorized();

        menu.owner()
                .get(MINE)
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.totalItems")
                .isEqualTo(1);
    }

    private static void expectStatus(RestTestClient.ResponseSpec response, String status) {
        response.expectStatus().isOk().expectBody().jsonPath("$.status").isEqualTo(status);
    }

    private Long place(Account customer, Menu menu) {
        return customer.post("/api/v1/orders", silpanchoFrom(menu))
                .expectStatus()
                .isCreated()
                .expectBody(IdView.class)
                .returnResult()
                .getResponseBody()
                .id();
    }

    private static OrderBody silpanchoFrom(Menu menu) {
        return new OrderBody(menu.restaurantId(), List.of(new LineBody(menu.silpancho(), 1)));
    }

    private Menu openRestaurantWithMenu(String ownerEmail) {
        Account owner = register(ownerEmail, "OWNER");
        owner.post("/api/v1/restaurants", new RestaurantBody("La Casona", "Calle Sucre 245", "TRADITIONAL"))
                .expectStatus()
                .isCreated();
        Long restaurantId = owner.get("/api/v1/restaurants/mine")
                .expectBody(IdView.class)
                .returnResult()
                .getResponseBody()
                .id();
        Long mainDishes = owner.post("/api/v1/restaurants/mine/categories", new CategoryBody("Platos fuertes"))
                .expectBody(IdView.class)
                .returnResult()
                .getResponseBody()
                .id();
        Long silpancho = createProduct(owner, mainDishes, "Silpancho", "45");
        Long lemonade = createProduct(owner, mainDishes, "Limonada", "10.5");
        owner.act("/api/v1/restaurants/mine/open").expectStatus().isNoContent();
        return new Menu(owner, restaurantId, mainDishes, silpancho, lemonade);
    }

    private Long createProduct(Account owner, Long categoryId, String name, String price) {
        return owner.post(
                        "/api/v1/restaurants/mine/products",
                        new ProductBody(categoryId, name, null, new BigDecimal(price)))
                .expectStatus()
                .isCreated()
                .expectBody(IdView.class)
                .returnResult()
                .getResponseBody()
                .id();
    }

    private Account register(String email, String role) {
        String csrfToken = csrfToken();
        String session = client.post()
                .uri("/api/v1/auth/register")
                .cookie("XSRF-TOKEN", csrfToken)
                .header("X-XSRF-TOKEN", csrfToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new RegistrationBody("Rosa Mamani", email, "secreta123", role))
                .exchange()
                .expectStatus()
                .isCreated()
                .returnResult()
                .getResponseCookies()
                .getFirst("SESSION")
                .getValue();
        return new Account(client, session, csrfToken);
    }

    private Account registerCustomer(String email) {
        Account customer = register(email, "CUSTOMER");
        customer.put("/api/v1/auth/me/phone", new PhoneBody("71234567"))
                .expectStatus()
                .isOk();
        return customer;
    }

    private String csrfToken() {
        return client.get()
                .uri("/api/health")
                .exchange()
                .returnResult()
                .getResponseCookies()
                .getFirst("XSRF-TOKEN")
                .getValue();
    }

    private record Menu(Account owner, Long restaurantId, Long categoryId, Long silpancho, Long lemonade) {}

    private record Account(RestTestClient client, String session, String csrfToken) {

        RestTestClient.ResponseSpec get(String uri) {
            return client.get().uri(uri).cookie("SESSION", session).exchange();
        }

        RestTestClient.ResponseSpec post(String uri, Object body) {
            return client.post()
                    .uri(uri)
                    .cookie("SESSION", session)
                    .cookie("XSRF-TOKEN", csrfToken)
                    .header("X-XSRF-TOKEN", csrfToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .exchange();
        }

        RestTestClient.ResponseSpec put(String uri, Object body) {
            return client.put()
                    .uri(uri)
                    .cookie("SESSION", session)
                    .cookie("XSRF-TOKEN", csrfToken)
                    .header("X-XSRF-TOKEN", csrfToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .exchange();
        }

        RestTestClient.ResponseSpec act(String uri) {
            return client.post()
                    .uri(uri)
                    .cookie("SESSION", session)
                    .cookie("XSRF-TOKEN", csrfToken)
                    .header("X-XSRF-TOKEN", csrfToken)
                    .exchange();
        }
    }

    private record RegistrationBody(String name, String email, String password, String role) {}

    private record RestaurantBody(String name, String address, String category) {}

    private record CategoryBody(String name) {}

    private record ProductBody(Long categoryId, String name, String description, BigDecimal price) {}

    private record IdView(Long id) {}

    private record OrderBody(Long restaurantId, List<LineBody> items) {}

    private record NotedOrderBody(Long restaurantId, List<LineBody> items, String note) {}

    private record PhoneBody(String phone) {}

    private record ReasonBody(String reason) {}

    private record LineBody(Long productId, int quantity) {}

    private record ItemView(
            Long productId, String productName, BigDecimal unitPrice, int quantity, BigDecimal subtotal) {}

    private record OrderView(
            Long id,
            Long restaurantId,
            String restaurantName,
            String status,
            BigDecimal total,
            Instant placedAt,
            Instant updatedAt,
            List<ItemView> items) {}
}
