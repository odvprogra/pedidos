package com.nur.pedidos.identity.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AccountSearchTest {

    @Test
    void ignoresAnEmptyTextAndTrimsTheRest() {
        assertThat(new AccountSearch("   ", null, false).text()).isNull();
        assertThat(new AccountSearch(" ana ", null, false).text()).isEqualTo("ana");
    }
}
