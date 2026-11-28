package com.nur.pedidos.restaurant.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;

interface RestaurantJpaRepository
        extends JpaRepository<RestaurantEntity, Long>, JpaSpecificationExecutor<RestaurantEntity> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<RestaurantEntity> findForUpdateById(Long id);

    Optional<RestaurantEntity> findByOwnerId(Long ownerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<RestaurantEntity> findForUpdateByOwnerId(Long ownerId);

    boolean existsByOwnerId(Long ownerId);
}
