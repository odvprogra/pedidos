package com.nur.pedidos.restaurant.domain.model;

public record RestaurantModerationSearch(String text, RestaurantState state) {

    public static final RestaurantModerationSearch EVERY_RESTAURANT = new RestaurantModerationSearch(null, null);

    public RestaurantModerationSearch {
        text = text == null || text.isBlank() ? null : text.strip();
    }
}
