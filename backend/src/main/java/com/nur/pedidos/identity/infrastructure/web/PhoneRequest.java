package com.nur.pedidos.identity.infrastructure.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

record PhoneRequest(@NotBlank @Size(max = 30) String phone) {}
