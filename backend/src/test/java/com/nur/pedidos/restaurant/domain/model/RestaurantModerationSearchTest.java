package com.nur.pedidos.restaurant.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class RestaurantModerationSearchTest {

    private static final Instant NOW = Instant.parse("2026-11-28T15:00:00Z");

    private final Restaurant open = restaurant("Pizzería Napoli", true, false);
    private final Restaurant closed = restaurant("Pizza Express", false, false);
    private final Restaurant suspended = restaurant("Pizzas Ocultas", true, true);

    @Test
    void tellsEachStateOfARestaurantApart() {
        assertThat(RestaurantState.OPEN.describes(open)).isTrue();
        assertThat(RestaurantState.OPEN.describes(suspended)).isFalse();
        assertThat(RestaurantState.CLOSED.describes(closed)).isTrue();
        assertThat(RestaurantState.SUSPENDED.describes(suspended)).isTrue();
        assertThat(RestaurantState.SUSPENDED.describes(open)).isFalse();
    }

    @Test
    void findsEveryRestaurantByNameIncludingTheSuspendedOnes() {
        RestaurantModerationSearch search = new RestaurantModerationSearch(" PIZZ ", null);

        assertThat(search.matches(open)).isTrue();
        assertThat(search.matches(suspended)).isTrue();
        assertThat(search.matches(restaurant("La Casona", true, false))).isFalse();
    }

    @Test
    void keepsOnlyTheRestaurantsInTheRequestedState() {
        RestaurantModerationSearch search = new RestaurantModerationSearch(null, RestaurantState.CLOSED);

        assertThat(search.matches(closed)).isTrue();
        assertThat(search.matches(open)).isFalse();
        assertThat(search.matches(suspended)).isFalse();
    }

    private static Restaurant restaurant(String name, boolean open, boolean suspended) {
        return new Restaurant(
                1L, 7L, name, null, "Calle Sucre 245", RestaurantCategory.PIZZA, null, open, suspended, NOW);
    }
}
