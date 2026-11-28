package com.nur.pedidos.order.infrastructure.web;

import com.nur.pedidos.order.domain.model.Order;
import com.nur.pedidos.order.domain.model.OrderStatus;
import com.nur.pedidos.order.domain.model.RejectionReason;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

record OrderResponse(
        Long id,
        Long restaurantId,
        String restaurantName,
        String restaurantAddress,
        String customerName,
        String customerPhone,
        String note,
        OrderStatus status,
        RejectionReason rejectionReason,
        BigDecimal total,
        Instant placedAt,
        Instant updatedAt,
        List<OrderItemResponse> items) {

    static OrderResponse from(Order order) {
        return new OrderResponse(
                order.getId(),
                order.getRestaurantId(),
                order.getRestaurantName(),
                order.getRestaurantAddress(),
                order.getCustomerName(),
                order.getCustomerPhone(),
                order.getNote(),
                order.getStatus(),
                order.getRejectionReason(),
                order.getTotal(),
                order.getPlacedAt(),
                order.getUpdatedAt(),
                order.getItems().stream().map(OrderItemResponse::from).toList());
    }
}
