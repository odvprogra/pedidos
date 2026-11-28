package com.nur.pedidos.restaurant.domain.port;

import com.nur.pedidos.restaurant.domain.model.Restaurant;
import com.nur.pedidos.restaurant.domain.model.RestaurantModerationSearch;
import com.nur.pedidos.restaurant.domain.model.RestaurantSearch;
import com.nur.pedidos.shared.domain.model.PageResult;
import java.util.Optional;

public interface RestaurantRepository {

    Restaurant save(Restaurant restaurant);

    Optional<Restaurant> findById(Long id);

    Optional<Restaurant> findByIdForUpdate(Long id);

    Optional<Restaurant> findByOwnerId(Long ownerId);

    Optional<Restaurant> findByOwnerIdForUpdate(Long ownerId);

    boolean existsByOwnerId(Long ownerId);

    PageResult<Restaurant> findVisibleOpenFirst(RestaurantSearch search, int page, int size);

    PageResult<Restaurant> findPageInRegistrationOrder(RestaurantModerationSearch search, int page, int size);
}
