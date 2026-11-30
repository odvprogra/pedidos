package com.nur.pedidos.restaurant.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

class RestaurantSearchTest {

    @Test
    void trimsTheTextOfTheSearch() {
        assertThat(new RestaurantSearch("  pizza ", null, false).text()).isEqualTo("pizza");
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "   "})
    void ignoresAnEmptyText(String text) {
        assertThat(new RestaurantSearch(text, null, false).text()).isNull();
    }
}
