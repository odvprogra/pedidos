package com.nur.pedidos.restaurant.infrastructure.persistence;

import com.nur.pedidos.restaurant.domain.model.Restaurant;
import com.nur.pedidos.restaurant.domain.model.RestaurantModerationSearch;
import com.nur.pedidos.restaurant.domain.model.RestaurantSearch;
import com.nur.pedidos.restaurant.domain.port.RestaurantRepository;
import com.nur.pedidos.shared.domain.model.PageResult;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
class RestaurantPersistenceAdapter implements RestaurantRepository {

    private static final Sort OPEN_FIRST = Sort.by(Sort.Order.desc("open"), Sort.Order.asc("id"));
    private static final Sort REGISTRATION_ORDER = Sort.by("id");
    private static final char LIKE_ESCAPE = '!';

    private final RestaurantJpaRepository jpaRepository;

    @Override
    public Restaurant save(Restaurant restaurant) {
        return jpaRepository.save(RestaurantEntity.fromDomain(restaurant)).toDomain();
    }

    @Override
    public Optional<Restaurant> findById(Long id) {
        return jpaRepository.findById(id).map(RestaurantEntity::toDomain);
    }

    @Override
    public Optional<Restaurant> findByIdForUpdate(Long id) {
        return jpaRepository.findForUpdateById(id).map(RestaurantEntity::toDomain);
    }

    @Override
    public Optional<Restaurant> findByOwnerId(Long ownerId) {
        return jpaRepository.findByOwnerId(ownerId).map(RestaurantEntity::toDomain);
    }

    @Override
    public Optional<Restaurant> findByOwnerIdForUpdate(Long ownerId) {
        return jpaRepository.findForUpdateByOwnerId(ownerId).map(RestaurantEntity::toDomain);
    }

    @Override
    public boolean existsByOwnerId(Long ownerId) {
        return jpaRepository.existsByOwnerId(ownerId);
    }

    @Override
    public PageResult<Restaurant> findVisibleOpenFirst(RestaurantSearch search, int page, int size) {
        return toPageResult(
                jpaRepository.findAll(visibleMatching(search), PageRequest.of(page, size, OPEN_FIRST)), page, size);
    }

    private static Specification<RestaurantEntity> visibleMatching(RestaurantSearch search) {
        return (root, query, builder) -> {
            List<Predicate> rules = new ArrayList<>();
            rules.add(builder.isFalse(root.get("suspended")));
            if (search.onlyOpen()) {
                rules.add(builder.isTrue(root.get("open")));
            }
            if (search.category() != null) {
                rules.add(builder.equal(root.get("category"), search.category()));
            }
            if (search.text() != null) {
                String pattern = "%" + escapeLike(search.text().toLowerCase(Locale.ROOT)) + "%";
                rules.add(builder.like(builder.lower(root.get("name")), pattern, LIKE_ESCAPE));
            }
            return builder.and(rules.toArray(Predicate[]::new));
        };
    }

    private static String escapeLike(String text) {
        return text.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }

    @Override
    public PageResult<Restaurant> findPageInRegistrationOrder(RestaurantModerationSearch search, int page, int size) {
        return toPageResult(
                jpaRepository.findAll(moderatedMatching(search), PageRequest.of(page, size, REGISTRATION_ORDER)),
                page,
                size);
    }

    private static Specification<RestaurantEntity> moderatedMatching(RestaurantModerationSearch search) {
        return (root, query, builder) -> {
            List<Predicate> rules = new ArrayList<>();
            if (search.state() != null) {
                switch (search.state()) {
                    case OPEN -> {
                        rules.add(builder.isFalse(root.get("suspended")));
                        rules.add(builder.isTrue(root.get("open")));
                    }
                    case CLOSED -> {
                        rules.add(builder.isFalse(root.get("suspended")));
                        rules.add(builder.isFalse(root.get("open")));
                    }
                    case SUSPENDED -> rules.add(builder.isTrue(root.get("suspended")));
                }
            }
            if (search.text() != null) {
                String pattern = "%" + escapeLike(search.text().toLowerCase(Locale.ROOT)) + "%";
                rules.add(builder.like(builder.lower(root.get("name")), pattern, LIKE_ESCAPE));
            }
            return builder.and(rules.toArray(Predicate[]::new));
        };
    }

    private static PageResult<Restaurant> toPageResult(Page<RestaurantEntity> entities, int page, int size) {
        return new PageResult<>(
                entities.map(RestaurantEntity::toDomain).getContent(), page, size, entities.getTotalElements());
    }
}
