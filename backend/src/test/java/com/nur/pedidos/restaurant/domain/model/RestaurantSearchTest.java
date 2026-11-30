package com.nur.pedidos.restaurant.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

class RestaurantSearchTest {

    private static final Instant NOW = Instant.parse("2026-11-28T15:00:00Z");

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

    @Test
    void matchesAVisibleRestaurantByPartOfItsNameIgnoringCase() {
        RestaurantSearch search = new RestaurantSearch("NAPO", null, false);

        assertThat(search.matches(restaurant("Pizzería Napoli", RestaurantCategory.PIZZA, true, false)))
                .isTrue();
        assertThat(search.matches(restaurant("La Casona", RestaurantCategory.PIZZA, true, false)))
                .isFalse();
    }

    @Test
    void leavesOutTheRestaurantsOfAnotherCategoryOrClosedWhenAsked() {
        RestaurantSearch search = new RestaurantSearch(null, RestaurantCategory.PIZZA, true);

        assertThat(search.matches(restaurant("Napoli", RestaurantCategory.PIZZA, true, false)))
                .isTrue();
        assertThat(search.matches(restaurant("Express", RestaurantCategory.PIZZA, false, false)))
                .isFalse();
        assertThat(search.matches(restaurant("Burger Lab", RestaurantCategory.BURGERS, true, false)))
                .isFalse();
    }

    @Test
    void neverMatchesASuspendedRestaurant() {
        assertThat(RestaurantSearch.EVERYTHING.matches(restaurant("Napoli", RestaurantCategory.PIZZA, true, true)))
                .isFalse();
    }

    private static Restaurant restaurant(String name, RestaurantCategory category, boolean open, boolean suspended) {
        return new Restaurant(1L, 7L, name, null, "Calle Sucre 245", category, null, open, suspended, NOW);
    }
}
