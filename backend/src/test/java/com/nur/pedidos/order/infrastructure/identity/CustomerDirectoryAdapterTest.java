package com.nur.pedidos.order.infrastructure.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.nur.pedidos.identity.application.GetAccountUseCase;
import com.nur.pedidos.identity.domain.exception.AccountNotFoundException;
import com.nur.pedidos.identity.domain.model.Account;
import com.nur.pedidos.identity.domain.model.Role;
import com.nur.pedidos.order.domain.model.CustomerSnapshot;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class CustomerDirectoryAdapterTest {

    private static final Instant NOW = Instant.parse("2026-11-29T15:00:00Z");

    private final GetAccountUseCase getAccount = mock(GetAccountUseCase.class);
    private final CustomerDirectoryAdapter customers = new CustomerDirectoryAdapter(getAccount);

    @Test
    void givesTheIdTheNameAndThePhoneOfTheCustomer() {
        when(getAccount.execute(7L))
                .thenReturn(new Account(
                        7L, "Ana Rojas", "ana@correo.com", "hash", Role.CUSTOMER, "+59171234567", false, NOW));

        assertThat(customers.customerOf(7L)).isEqualTo(new CustomerSnapshot(7L, "Ana Rojas", "+59171234567"));
    }

    @Test
    void letsThroughThatTheAccountDoesNotExist() {
        when(getAccount.execute(99L)).thenThrow(new AccountNotFoundException(99L));

        assertThatThrownBy(() -> customers.customerOf(99L))
                .isInstanceOf(AccountNotFoundException.class)
                .extracting("code")
                .isEqualTo("identity.not_found");
    }
}
