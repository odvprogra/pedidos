package com.nur.pedidos.order.infrastructure.persistence;

import com.nur.pedidos.order.domain.model.Order;
import com.nur.pedidos.order.domain.model.OrderStatus;
import com.nur.pedidos.order.domain.model.RejectionReason;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

@Entity
@Table(name = "orders")
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class OrderEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long customerId;

    @Column(nullable = false, length = 100)
    private String customerName;

    @Column(length = 16)
    private String customerPhone;

    @Column(nullable = false)
    private Long restaurantId;

    @Column(nullable = false, length = 120)
    private String restaurantName;

    @Column(nullable = false, length = 200)
    private String restaurantAddress;

    @Column(length = 200)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OrderStatus status;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private RejectionReason rejectionReason;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal total;

    @Column(nullable = false)
    private Instant placedAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "order_id", nullable = false)
    @OrderBy("id")
    @BatchSize(size = 100)
    private List<OrderItemEntity> items = new ArrayList<>();

    static OrderEntity fromDomain(Order order) {
        OrderEntity entity = new OrderEntity();
        entity.setId(order.getId());
        entity.setCustomerId(order.getCustomerId());
        entity.setCustomerName(order.getCustomerName());
        entity.setCustomerPhone(order.getCustomerPhone());
        entity.setRestaurantId(order.getRestaurantId());
        entity.setRestaurantName(order.getRestaurantName());
        entity.setRestaurantAddress(order.getRestaurantAddress());
        entity.setNote(order.getNote());
        entity.setStatus(order.getStatus());
        entity.setRejectionReason(order.getRejectionReason());
        entity.setTotal(order.getTotal());
        entity.setPlacedAt(order.getPlacedAt());
        entity.setUpdatedAt(order.getUpdatedAt());
        entity.setItems(order.getItems().stream()
                .map(OrderItemEntity::fromDomain)
                .collect(Collectors.toCollection(ArrayList::new)));
        return entity;
    }

    Order toDomain() {
        return new Order(
                id,
                customerId,
                customerName,
                customerPhone,
                restaurantId,
                restaurantName,
                restaurantAddress,
                note,
                status,
                rejectionReason,
                total,
                placedAt,
                updatedAt,
                items.stream().map(OrderItemEntity::toDomain).toList());
    }
}
