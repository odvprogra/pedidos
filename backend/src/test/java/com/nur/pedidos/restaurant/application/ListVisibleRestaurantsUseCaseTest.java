package com.nur.pedidos.restaurant.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.nur.pedidos.restaurant.domain.model.Restaurant;
import com.nur.pedidos.restaurant.domain.model.RestaurantCategory;
import com.nur.pedidos.restaurant.domain.model.RestaurantSearch;
import com.nur.pedidos.shared.domain.model.PageResult;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class ListVisibleRestaurantsUseCaseTest {

    private static final Instant NOW = Instant.parse("2026-11-28T15:00:00Z");

    private final InMemoryRestaurantRepository restaurantRepository = new InMemoryRestaurantRepository();
    private final ListVisibleRestaurantsUseCase listVisibleRestaurants =
            new ListVisibleRestaurantsUseCase(restaurantRepository);

    @Test
    void listsTheVisibleRestaurantsWithTheOpenOnesFirst() {
        save("La Casona", RestaurantCategory.TRADITIONAL, false, false);
        save("Pizzería Napoli", RestaurantCategory.PIZZA, true, false);
        save("Pizzas Ocultas", RestaurantCategory.PIZZA, true, true);

        PageResult<Restaurant> page = listVisibleRestaurants.execute(RestaurantSearch.EVERYTHING, 0, 20);

        assertThat(page.items()).extracting(Restaurant::getName).containsExactly("Pizzería Napoli", "La Casona");
    }

    @Test
    void keepsOnlyTheRestaurantsThatMatchTheSearch() {
        save("Pizzería Napoli", RestaurantCategory.PIZZA, true, false);
        save("Pizza Express", RestaurantCategory.PIZZA, false, false);
        save("Burger Lab", RestaurantCategory.BURGERS, true, false);

        PageResult<Restaurant> page =
                listVisibleRestaurants.execute(new RestaurantSearch("pizz", RestaurantCategory.PIZZA, true), 0, 20);

        assertThat(page.items()).extracting(Restaurant::getName).containsExactly("Pizzería Napoli");
        assertThat(page.totalItems()).isEqualTo(1);
    }

    private void save(String name, RestaurantCategory category, boolean open, boolean suspended) {
        restaurantRepository.save(
                new Restaurant(null, 7L, name, null, "Calle Sucre 245", category, null, open, suspended, NOW));
    }
}
