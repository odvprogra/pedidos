package com.nur.pedidos.order.infrastructure.identity;

import com.nur.pedidos.identity.application.GetAccountUseCase;
import com.nur.pedidos.identity.domain.model.Account;
import com.nur.pedidos.order.domain.model.CustomerSnapshot;
import com.nur.pedidos.order.domain.port.CustomerDirectory;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
class CustomerDirectoryAdapter implements CustomerDirectory {

    private final GetAccountUseCase getAccount;

    @Override
    public CustomerSnapshot customerOf(Long customerId) {
        Account account = getAccount.execute(customerId);
        return new CustomerSnapshot(account.getId(), account.getName(), account.getPhone());
    }
}
