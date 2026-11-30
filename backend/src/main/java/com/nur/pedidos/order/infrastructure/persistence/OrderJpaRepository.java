package com.nur.pedidos.order.infrastructure.persistence;

import com.nur.pedidos.order.domain.model.OrderStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

interface OrderJpaRepository extends JpaRepository<OrderEntity, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<OrderEntity> findForUpdateById(Long id);

    Page<OrderEntity> findAllByStatusIn(Collection<OrderStatus> statuses, Pageable pageable);

    Page<OrderEntity> findAllByCustomerId(Long customerId, Pageable pageable);

    Page<OrderEntity> findAllByRestaurantId(Long restaurantId, Pageable pageable);

    Page<OrderEntity> findAllByRestaurantIdAndStatusIn(
            Long restaurantId, Collection<OrderStatus> statuses, Pageable pageable);
}
