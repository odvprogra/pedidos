package com.nur.pedidos.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nur.pedidos.identity.domain.exception.AccountNotFoundException;
import com.nur.pedidos.identity.domain.model.Account;
import com.nur.pedidos.identity.domain.model.Role;
import com.nur.pedidos.identity.domain.port.FakePasswordHasher;
import com.nur.pedidos.shared.domain.exception.DomainException;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ChangePhoneUseCaseTest {

    private static final Instant NOW = Instant.parse("2026-11-04T15:00:00Z");

    private final InMemoryAccountRepository accountRepository = new InMemoryAccountRepository();
    private final ChangePhoneUseCase changePhone = new ChangePhoneUseCase(accountRepository);
    private Account ana;

    @BeforeEach
    void registerAna() {
        ana = accountRepository.save(Account.register(
                "Ana Rojas", "ana@correo.com", "secreta123", Role.CUSTOMER, new FakePasswordHasher(), NOW));
    }

    @Test
    void savesThePhoneOfTheAccount() {
        Account changed = changePhone.execute(ana.getId(), "+591 712-34567");

        assertThat(changed.getPhone()).isEqualTo("+59171234567");
        assertThat(accountRepository.findById(ana.getId()))
                .get()
                .extracting(Account::getPhone)
                .isEqualTo("+59171234567");
    }

    @Test
    void keepsThePhoneItHadWhenTheNewOneIsNotValid() {
        changePhone.execute(ana.getId(), "71234567");

        assertThatThrownBy(() -> changePhone.execute(ana.getId(), "123"))
                .isInstanceOf(DomainException.class)
                .extracting("code")
                .isEqualTo("identity.invalid_phone");
        assertThat(accountRepository.findById(ana.getId()))
                .get()
                .extracting(Account::getPhone)
                .isEqualTo("71234567");
    }

    @Test
    void failsWhenTheAccountDoesNotExist() {
        assertThatThrownBy(() -> changePhone.execute(99L, "71234567"))
                .isInstanceOf(AccountNotFoundException.class)
                .extracting("code")
                .isEqualTo("identity.not_found");
    }
}
