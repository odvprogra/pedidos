package com.nur.pedidos.order.domain.port;

import com.nur.pedidos.order.domain.model.CustomerSnapshot;

public interface CustomerDirectory {

    CustomerSnapshot customerOf(Long customerId);
}
