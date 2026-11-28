package com.nur.pedidos.restaurant.domain.model;

import java.util.Locale;

public record RestaurantModerationSearch(String text, RestaurantState state) {

    public static final RestaurantModerationSearch EVERY_RESTAURANT = new RestaurantModerationSearch(null, null);

    public RestaurantModerationSearch {
        text = text == null || text.isBlank() ? null : text.strip();
    }

    public boolean matches(Restaurant restaurant) {
        return (state == null || state.describes(restaurant))
                && (text == null
                        || restaurant.getName().toLowerCase(Locale.ROOT).contains(text.toLowerCase(Locale.ROOT)));
    }
}
