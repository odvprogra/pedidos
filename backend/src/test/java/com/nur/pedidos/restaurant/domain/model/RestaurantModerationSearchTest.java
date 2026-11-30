package com.nur.pedidos.restaurant.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class RestaurantModerationSearchTest {

    @Test
    void ignoresAnEmptyTextAndTrimsTheRest() {
        assertThat(new RestaurantModerationSearch("   ", null).text()).isNull();
        assertThat(new RestaurantModerationSearch(" PIZZ ", null).text()).isEqualTo("PIZZ");
    }
}
