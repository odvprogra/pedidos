package com.nur.pedidos.order.domain.model;

import com.nur.pedidos.shared.domain.exception.DomainException;

public record CustomerSnapshot(Long id, String name, String phone) {

    public CustomerSnapshot {
        if (phone == null) {
            throw new DomainException("order.phone_required", "Agrega tu teléfono para confirmar el pedido");
        }
    }
}
