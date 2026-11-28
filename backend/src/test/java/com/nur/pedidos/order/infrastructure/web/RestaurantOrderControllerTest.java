package com.nur.pedidos.order.infrastructure.web;

import static com.nur.pedidos.shared.infrastructure.security.TestSessions.sessionOf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import com.nur.pedidos.order.application.AcceptOrderUseCase;
import com.nur.pedidos.order.application.GetOwnRestaurantIdUseCase;
import com.nur.pedidos.order.application.ListRestaurantOrdersUseCase;
import com.nur.pedidos.order.application.MarkOrderPickedUpUseCase;
import com.nur.pedidos.order.application.MarkOrderReadyUseCase;
import com.nur.pedidos.order.application.RejectOrderUseCase;
import com.nur.pedidos.order.application.StartPreparingOrderUseCase;
import com.nur.pedidos.order.domain.exception.InvalidOrderTransitionException;
import com.nur.pedidos.order.domain.model.Order;
import com.nur.pedidos.order.domain.model.OrderItem;
import com.nur.pedidos.order.domain.model.OrderStatus;
import com.nur.pedidos.order.domain.model.RejectionReason;
import com.nur.pedidos.shared.infrastructure.security.SecurityConfig;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(RestaurantOrderController.class)
@Import(SecurityConfig.class)
class RestaurantOrderControllerTest {

    private static final String REJECT = "/api/v1/restaurants/mine/orders/42/reject";
    private static final String TOO_BUSY = "{\"reason\": \"TOO_BUSY\"}";

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private ListRestaurantOrdersUseCase listRestaurantOrders;

    @MockitoBean
    private AcceptOrderUseCase acceptOrder;

    @MockitoBean
    private RejectOrderUseCase rejectOrder;

    @MockitoBean
    private StartPreparingOrderUseCase startPreparingOrder;

    @MockitoBean
    private MarkOrderReadyUseCase markOrderReady;

    @MockitoBean
    private MarkOrderPickedUpUseCase markOrderPickedUp;

    @MockitoBean
    private GetOwnRestaurantIdUseCase getOwnRestaurantId;

    @MockitoBean
    private OrderChangeStreams orderChangeStreams;

    @Test
    void rejectsTheOrderWithTheReasonTheOwnerChose() {
        when(rejectOrder.execute(9L, 42L, RejectionReason.TOO_BUSY)).thenReturn(rejectedOrder());

        var response = mvc.post()
                .uri(REJECT)
                .with(sessionOf("OWNER", 9L))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(TOO_BUSY);

        assertThat(response).hasStatusOk().bodyJson().satisfies(json -> {
            assertThat(json).extractingPath("$.status").isEqualTo("REJECTED");
            assertThat(json).extractingPath("$.rejectionReason").isEqualTo("TOO_BUSY");
            assertThat(json).extractingPath("$.customerName").isEqualTo("Ana Rojas");
            assertThat(json).extractingPath("$.customerPhone").isEqualTo("71234567");
        });
        verify(rejectOrder).execute(9L, 42L, RejectionReason.TOO_BUSY);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"reason\": null}"})
    void asksForTheReasonOfTheRejection(String body) {
        var response = mvc.post()
                .uri(REJECT)
                .with(sessionOf("OWNER", 9L))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body);

        assertThat(response).hasStatus(HttpStatus.BAD_REQUEST).bodyJson().satisfies(json -> {
            assertThat(json).extractingPath("$.code").isEqualTo("validation_failed");
            assertThat(json).extractingPath("$.errors[0].field").isEqualTo("reason");
        });
        verifyNoInteractions(rejectOrder);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"reason\": \"LOST\"}", ""})
    void refusesAReasonThatIsNotOnTheList(String body) {
        var response = mvc.post()
                .uri(REJECT)
                .with(sessionOf("OWNER", 9L))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body);

        assertThat(response)
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("validation_failed");
        verifyNoInteractions(rejectOrder);
    }

    @Test
    void answersAnOrderThatIsNoLongerPendingWithAConflict() {
        when(rejectOrder.execute(anyLong(), anyLong(), any())).thenThrow(new InvalidOrderTransitionException());

        var response = mvc.post()
                .uri(REJECT)
                .with(sessionOf("OWNER", 9L))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(TOO_BUSY);

        assertThat(response)
                .hasStatus(HttpStatus.CONFLICT)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("order.invalid_transition");
    }

    @Test
    void refusesARejectionWithoutSession() {
        var response = mvc.post()
                .uri(REJECT)
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(TOO_BUSY);

        assertThat(response)
                .hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("unauthenticated");
        verifyNoInteractions(rejectOrder);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CUSTOMER", "ADMIN"})
    void refusesARejectionFromAnotherRole(String role) {
        var response = mvc.post()
                .uri(REJECT)
                .with(sessionOf(role, 7L))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(TOO_BUSY);

        assertThat(response)
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("access_denied");
        verifyNoInteractions(rejectOrder);
    }

    private static Order rejectedOrder() {
        return new Order(
                42L,
                7L,
                "Ana Rojas",
                "71234567",
                4L,
                "La Casona",
                "Calle Sucre 245",
                "Sin cebolla",
                OrderStatus.REJECTED,
                RejectionReason.TOO_BUSY,
                new BigDecimal("90.00"),
                Instant.parse("2026-11-08T15:00:00Z"),
                Instant.parse("2026-11-08T15:05:00Z"),
                List.of(new OrderItem(1L, 10L, "Silpancho", new BigDecimal("45.00"), 2)));
    }
}
