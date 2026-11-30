package com.nur.pedidos.order.infrastructure.web;

import com.nur.pedidos.order.domain.model.RejectionReason;
import jakarta.validation.constraints.NotNull;

record RejectOrderRequest(@NotNull RejectionReason reason) {}
