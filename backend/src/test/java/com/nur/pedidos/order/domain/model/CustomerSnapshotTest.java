package com.nur.pedidos.order.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nur.pedidos.shared.domain.exception.DomainException;
import org.junit.jupiter.api.Test;

class CustomerSnapshotTest {

    @Test
    void keepsTheNameAndThePhoneTheRestaurantNeedsToHandOverTheOrder() {
        CustomerSnapshot customer = new CustomerSnapshot(7L, "Ana Rojas", "71234567");

        assertThat(customer)
                .extracting(CustomerSnapshot::name, CustomerSnapshot::phone)
                .containsExactly("Ana Rojas", "71234567");
    }

    @Test
    void refusesACustomerWithoutAPhone() {
        assertThatThrownBy(() -> new CustomerSnapshot(7L, "Ana Rojas", null))
                .isInstanceOf(DomainException.class)
                .extracting("code")
                .isEqualTo("order.phone_required");
    }
}
