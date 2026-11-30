package com.nur.pedidos.identity.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class AccountSearchTest {

    private static final Instant NOW = Instant.parse("2026-11-28T15:00:00Z");

    @Test
    void ignoresAnEmptyTextAndTrimsTheRest() {
        assertThat(new AccountSearch("   ", null, false).text()).isNull();
        assertThat(new AccountSearch(" ana ", null, false).text()).isEqualTo("ana");
    }

    @Test
    void matchesByPartOfTheNameOrTheEmailIgnoringCase() {
        Account ana = account("Ana Rojas", "ana@correo.com", Role.CUSTOMER, false);

        assertThat(new AccountSearch("ROJAS", null, false).matches(ana)).isTrue();
        assertThat(new AccountSearch("Correo", null, false).matches(ana)).isTrue();
        assertThat(new AccountSearch("luis", null, false).matches(ana)).isFalse();
    }

    @Test
    void keepsOnlyTheRoleAndTheSuspendedAccountsWhenAsked() {
        Account suspendedOwner = account("Luis Pérez", "luis@fogon.com", Role.OWNER, true);
        Account activeOwner = account("Carla Vaca", "carla@napoli.com", Role.OWNER, false);

        AccountSearch search = new AccountSearch(null, Role.OWNER, true);

        assertThat(search.matches(suspendedOwner)).isTrue();
        assertThat(search.matches(activeOwner)).isFalse();
        assertThat(new AccountSearch(null, Role.CUSTOMER, false).matches(activeOwner))
                .isFalse();
    }

    private static Account account(String name, String email, Role role, boolean suspended) {
        return new Account(1L, name, email, "hash", role, null, suspended, NOW);
    }
}
