package com.nur.pedidos.order.application;

import com.nur.pedidos.identity.domain.exception.AccountNotFoundException;
import com.nur.pedidos.order.domain.model.CustomerSnapshot;
import com.nur.pedidos.order.domain.port.CustomerDirectory;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

class InMemoryCustomerDirectory implements CustomerDirectory {

    private final Map<Long, Contact> contacts = new HashMap<>();

    void register(Long customerId, String name, String phone) {
        contacts.put(customerId, new Contact(name, phone));
    }

    @Override
    public CustomerSnapshot customerOf(Long customerId) {
        return Optional.ofNullable(contacts.get(customerId))
                .map(contact -> new CustomerSnapshot(customerId, contact.name(), contact.phone()))
                .orElseThrow(() -> new AccountNotFoundException(customerId));
    }

    private record Contact(String name, String phone) {}
}
