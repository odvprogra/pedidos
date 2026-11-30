package com.nur.pedidos.order.application;

import com.nur.pedidos.order.domain.exception.RestaurantUnavailableException;
import com.nur.pedidos.order.domain.model.RestaurantSnapshot;
import com.nur.pedidos.order.domain.port.RestaurantDirectory;
import com.nur.pedidos.restaurant.domain.exception.RestaurantNotFoundException;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

class InMemoryRestaurantDirectory implements RestaurantDirectory {

    private final Map<Long, RestaurantSnapshot> restaurantsTakingOrders = new HashMap<>();
    private final Map<Long, Long> restaurantIdsByOwner = new HashMap<>();

    void takeOrders(Long restaurantId, String name, String address) {
        restaurantsTakingOrders.put(restaurantId, new RestaurantSnapshot(restaurantId, name, address));
    }

    void register(Long ownerId, Long restaurantId) {
        restaurantIdsByOwner.put(ownerId, restaurantId);
    }

    @Override
    public RestaurantSnapshot restaurantTakingOrders(Long restaurantId) {
        return Optional.ofNullable(restaurantsTakingOrders.get(restaurantId))
                .orElseThrow(RestaurantUnavailableException::new);
    }

    @Override
    public Long restaurantIdOf(Long ownerId) {
        return Optional.ofNullable(restaurantIdsByOwner.get(ownerId)).orElseThrow(RestaurantNotFoundException::new);
    }
}
