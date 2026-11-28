package com.nur.pedidos.restaurant.domain.model;

public enum RestaurantState {
    OPEN,
    CLOSED,
    SUSPENDED;

    public boolean describes(Restaurant restaurant) {
        return switch (this) {
            case OPEN -> restaurant.isVisible() && restaurant.isOpen();
            case CLOSED -> restaurant.isVisible() && !restaurant.isOpen();
            case SUSPENDED -> restaurant.isSuspended();
        };
    }
}
