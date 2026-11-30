package com.nur.pedidos.restaurant.domain.model;

public record RestaurantSearch(String text, RestaurantCategory category, boolean onlyOpen) {

    public static final int MAX_TEXT_LENGTH = 60;
    public static final RestaurantSearch EVERYTHING = new RestaurantSearch(null, null, false);

    public RestaurantSearch {
        text = text == null || text.isBlank() ? null : text.strip();
    }
}
