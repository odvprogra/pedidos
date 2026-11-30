package com.nur.pedidos.identity.infrastructure.persistence;

import com.nur.pedidos.identity.domain.model.Role;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;

interface AccountJpaRepository extends JpaRepository<AccountEntity, Long>, JpaSpecificationExecutor<AccountEntity> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<AccountEntity> findForUpdateById(Long id);

    Optional<AccountEntity> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByRole(Role role);
}
