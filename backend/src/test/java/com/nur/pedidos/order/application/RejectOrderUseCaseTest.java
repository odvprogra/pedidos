package com.nur.pedidos.order.application;

import static com.nur.pedidos.order.application.OrderFixtures.PLACED_AT;
import static com.nur.pedidos.order.application.OrderFixtures.order;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nur.pedidos.order.domain.exception.InvalidOrderTransitionException;
import com.nur.pedidos.order.domain.exception.OrderNotOwnerException;
import com.nur.pedidos.order.domain.model.Order;
import com.nur.pedidos.order.domain.model.OrderStatus;
import com.nur.pedidos.order.domain.model.RejectionReason;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

class RejectOrderUseCaseTest {

    private static final Instant NOW = Instant.parse("2026-11-08T15:10:00Z");
    private static final Long OWNER = 3L;
    private static final Long LA_CASONA = 4L;
    private static final Long EL_FOGON = 5L;

    private final InMemoryRestaurantDirectory restaurantDirectory = new InMemoryRestaurantDirectory();
    private final InMemoryOrderRepository orderRepository = new InMemoryOrderRepository();
    private final RecordingOrderChangePublisher orderChanges = new RecordingOrderChangePublisher();
    private final RejectOrderUseCase rejectOrder = new RejectOrderUseCase(
            restaurantDirectory, orderRepository, orderChanges, Clock.fixed(NOW, ZoneOffset.UTC));

    @BeforeEach
    void registerRestaurant() {
        restaurantDirectory.register(OWNER, LA_CASONA);
    }

    @ParameterizedTest
    @EnumSource(RejectionReason.class)
    void savesTheReasonTheOwnerChose(RejectionReason reason) {
        Order saved = orderRepository.save(order(7L, LA_CASONA, OrderStatus.PLACED));

        Order rejected = rejectOrder.execute(OWNER, saved.getId(), reason);

        assertThat(rejected.getRejectionReason()).isEqualTo(reason);
        assertThat(orderRepository.get(saved.getId()))
                .extracting(Order::getStatus, Order::getRejectionReason, Order::getUpdatedAt)
                .containsExactly(OrderStatus.REJECTED, reason, NOW);
        assertThat(orderRepository.lockedIds()).containsExactly(saved.getId());
    }

    @Test
    void keepsNoReasonWhenTheOrderWasAlreadyAccepted() {
        Order saved = orderRepository.save(order(7L, LA_CASONA, OrderStatus.ACCEPTED));

        assertThatThrownBy(() -> rejectOrder.execute(OWNER, saved.getId(), RejectionReason.TOO_BUSY))
                .isInstanceOf(InvalidOrderTransitionException.class);
        assertThat(orderRepository.get(saved.getId()))
                .extracting(Order::getStatus, Order::getRejectionReason, Order::getUpdatedAt)
                .containsExactly(OrderStatus.ACCEPTED, null, PLACED_AT);
        assertThat(orderChanges.published()).isEmpty();
    }

    @Test
    void refusesAnOrderOfAnotherRestaurant() {
        Order foreign = orderRepository.save(order(7L, EL_FOGON, OrderStatus.PLACED));

        assertThatThrownBy(() -> rejectOrder.execute(OWNER, foreign.getId(), RejectionReason.CLOSING))
                .isInstanceOf(OrderNotOwnerException.class)
                .extracting("code")
                .isEqualTo("order.not_owner");
        assertThat(orderRepository.get(foreign.getId()).getRejectionReason()).isNull();
    }
}
