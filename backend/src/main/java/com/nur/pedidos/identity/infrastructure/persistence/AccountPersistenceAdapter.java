package com.nur.pedidos.identity.infrastructure.persistence;

import com.nur.pedidos.identity.domain.model.Account;
import com.nur.pedidos.identity.domain.model.AccountSearch;
import com.nur.pedidos.identity.domain.model.Role;
import com.nur.pedidos.identity.domain.port.AccountRepository;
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
class AccountPersistenceAdapter implements AccountRepository {

    private static final char LIKE_ESCAPE = '!';

    private final AccountJpaRepository jpaRepository;

    private static Specification<AccountEntity> matching(AccountSearch search) {
        return (root, query, builder) -> {
            List<Predicate> rules = new ArrayList<>();
            if (search.role() != null) {
                rules.add(builder.equal(root.get("role"), search.role()));
            }
            if (search.onlySuspended()) {
                rules.add(builder.isTrue(root.get("suspended")));
            }
            if (search.text() != null) {
                String pattern = "%" + escapeLike(search.text().toLowerCase(Locale.ROOT)) + "%";
                rules.add(builder.or(
                        builder.like(builder.lower(root.get("name")), pattern, LIKE_ESCAPE),
                        builder.like(builder.lower(root.get("email")), pattern, LIKE_ESCAPE)));
            }
            return builder.and(rules.toArray(Predicate[]::new));
        };
    }

    private static String escapeLike(String text) {
        return text.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }

    @Override
    public Account save(Account account) {
        return jpaRepository.save(AccountEntity.fromDomain(account)).toDomain();
    }

    @Override
    public Optional<Account> findById(Long id) {
        return jpaRepository.findById(id).map(AccountEntity::toDomain);
    }

    @Override
    public Optional<Account> findByIdForUpdate(Long id) {
        return jpaRepository.findForUpdateById(id).map(AccountEntity::toDomain);
    }

    @Override
    public PageResult<Account> findPageInRegistrationOrder(AccountSearch search, int page, int size) {
        Page<AccountEntity> entities =
                jpaRepository.findAll(matching(search), PageRequest.of(page, size, Sort.by("id")));
        return new PageResult<>(
                entities.map(AccountEntity::toDomain).getContent(), page, size, entities.getTotalElements());
    }

    @Override
    public Optional<Account> findByEmail(String email) {
        return jpaRepository.findByEmail(email).map(AccountEntity::toDomain);
    }

    @Override
    public boolean existsByEmail(String email) {
        return jpaRepository.existsByEmail(email);
    }

    @Override
    public boolean existsByRole(Role role) {
        return jpaRepository.existsByRole(role);
    }
}
