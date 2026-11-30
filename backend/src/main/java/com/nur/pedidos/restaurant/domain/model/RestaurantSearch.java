package com.nur.pedidos.restaurant.domain.model;

import java.util.Locale;

public record RestaurantSearch(String text, RestaurantCategory category, boolean onlyOpen) {

    public static final int MAX_TEXT_LENGTH = 60;
    public static final RestaurantSearch EVERYTHING = new RestaurantSearch(null, null, false);

    public RestaurantSearch {
        text = text == null || text.isBlank() ? null : text.strip();
    }

    public boolean matches(Restaurant restaurant) {
        return restaurant.isVisible()
                && (!onlyOpen || restaurant.isOpen())
                && (category == null || category == restaurant.getCategory())
                && (text == null || lowerCase(restaurant.getName()).contains(lowerCase(text)));
    }

    private static String lowerCase(String value) {
        return value.toLowerCase(Locale.ROOT);
    }
}
