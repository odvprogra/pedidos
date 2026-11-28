package com.nur.pedidos.order.domain.model;

import com.nur.pedidos.order.domain.exception.InvalidOrderTransitionException;
import com.nur.pedidos.shared.domain.exception.DomainException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.Getter;

@Getter
public class Order {

    private final Long id;
    private final Long customerId;
    private final String customerName;
    private final String customerPhone;
    private final Long restaurantId;
    private final String restaurantName;
    private final String restaurantAddress;
    private final String note;
    private OrderStatus status;
    private RejectionReason rejectionReason;
    private final BigDecimal total;
    private final Instant placedAt;
    private Instant updatedAt;
    private final List<OrderItem> items;

    public Order(
            Long id,
            Long customerId,
            String customerName,
            String customerPhone,
            Long restaurantId,
            String restaurantName,
            String restaurantAddress,
            String note,
            OrderStatus status,
            RejectionReason rejectionReason,
            BigDecimal total,
            Instant placedAt,
            Instant updatedAt,
            List<OrderItem> items) {
        this.id = id;
        this.customerId = customerId;
        this.customerName = customerName;
        this.customerPhone = customerPhone;
        this.restaurantId = restaurantId;
        this.restaurantName = restaurantName;
        this.restaurantAddress = restaurantAddress;
        this.note = note;
        this.status = status;
        this.rejectionReason = rejectionReason;
        this.total = total;
        this.placedAt = placedAt;
        this.updatedAt = updatedAt;
        this.items = List.copyOf(items);
    }

    public static Order place(
            CustomerSnapshot customer,
            RestaurantSnapshot restaurant,
            OrderLines lines,
            List<ProductSnapshot> menu,
            String note,
            Instant now) {
        Map<Long, ProductSnapshot> menuById =
                menu.stream().collect(Collectors.toMap(ProductSnapshot::id, Function.identity()));
        List<OrderItem> items = lines.lines().stream()
                .map(line -> OrderItem.of(orderable(menuById.get(line.productId())), line.quantity()))
                .toList();
        return new Order(
                null,
                customer.id(),
                customer.name(),
                customer.phone(),
                restaurant.id(),
                restaurant.name(),
                restaurant.address(),
                stripToNull(note),
                OrderStatus.PLACED,
                null,
                totalOf(items),
                now,
                now,
                items);
    }

    public void accept(Instant now) {
        moveTo(OrderStatus.ACCEPTED, now);
    }

    public void reject(RejectionReason reason, Instant now) {
        if (reason == null) {
            throw new DomainException("order.rejection_reason_required", "Elige por qué rechazas el pedido");
        }
        moveTo(OrderStatus.REJECTED, now);
        this.rejectionReason = reason;
    }

    public void startPreparing(Instant now) {
        moveTo(OrderStatus.IN_PREPARATION, now);
    }

    public void markReady(Instant now) {
        moveTo(OrderStatus.READY, now);
    }

    public void markPickedUp(Instant now) {
        moveTo(OrderStatus.PICKED_UP, now);
    }

    public void cancel(Instant now) {
        moveTo(OrderStatus.CANCELLED, now);
    }

    public boolean isPlacedBy(Long customerId) {
        return this.customerId.equals(customerId);
    }

    public boolean belongsTo(Long restaurantId) {
        return this.restaurantId.equals(restaurantId);
    }

    private void moveTo(OrderStatus next, Instant now) {
        if (!status.canBecome(next)) {
            throw new InvalidOrderTransitionException();
        }
        this.status = next;
        this.updatedAt = now;
    }

    private static ProductSnapshot orderable(ProductSnapshot product) {
        if (product == null || !product.available()) {
            throw new DomainException("order.product_unavailable", "Un producto del pedido ya no está disponible");
        }
        return product;
    }

    private static BigDecimal totalOf(List<OrderItem> items) {
        return items.stream().map(OrderItem::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static String stripToNull(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }
}
