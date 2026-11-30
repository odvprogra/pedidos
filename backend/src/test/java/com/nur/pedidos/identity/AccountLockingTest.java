package com.nur.pedidos.identity;

import static java.util.concurrent.TimeUnit.MILLISECONDS;
import static java.util.concurrent.TimeUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nur.pedidos.TestcontainersConfiguration;
import com.nur.pedidos.identity.application.ChangePhoneUseCase;
import com.nur.pedidos.identity.application.ReactivateAccountUseCase;
import com.nur.pedidos.identity.application.SuspendAccountUseCase;
import com.nur.pedidos.identity.domain.model.Account;
import com.nur.pedidos.identity.domain.model.Role;
import com.nur.pedidos.identity.domain.port.AccountRepository;
import java.time.Instant;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeoutException;
import java.util.function.Consumer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class AccountLockingTest {

    private static final Instant NOW = Instant.parse("2026-11-30T15:00:00Z");

    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private final CountDownLatch release = new CountDownLatch(1);

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private ChangePhoneUseCase changePhone;

    @Autowired
    private SuspendAccountUseCase suspendAccount;

    @Autowired
    private ReactivateAccountUseCase reactivateAccount;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @AfterEach
    void stopTheThreads() {
        release.countDown();
        executor.shutdownNow();
    }

    @Test
    void aNewPhoneWaitsForTheSuspensionInProgressAndKeepsTheAccountSuspended() throws Exception {
        Long accountId = save("ana.telefono@correo.com", false);

        startWhileHolding(accountId, Account::suspend, () -> changePhone.execute(accountId, "76543210"))
                .get(5, SECONDS);

        assertThat(accountRepository.findById(accountId))
                .get()
                .extracting(Account::getPhone, Account::isSuspended)
                .containsExactly("76543210", true);
    }

    @Test
    void aSuspensionWaitsForTheNewPhoneInProgressAndKeepsIt() throws Exception {
        Long accountId = save("ana.suspension@correo.com", false);

        startWhileHolding(
                        accountId, account -> account.changePhone("76543210"), () -> suspendAccount.execute(accountId))
                .get(5, SECONDS);

        assertThat(accountRepository.findById(accountId))
                .get()
                .extracting(Account::getPhone, Account::isSuspended)
                .containsExactly("76543210", true);
    }

    @Test
    void aReactivationWaitsForTheNewPhoneInProgressAndKeepsIt() throws Exception {
        Long accountId = save("ana.reactivacion@correo.com", true);

        startWhileHolding(
                        accountId,
                        account -> account.changePhone("76543210"),
                        () -> reactivateAccount.execute(accountId))
                .get(5, SECONDS);

        assertThat(accountRepository.findById(accountId))
                .get()
                .extracting(Account::getPhone, Account::isSuspended)
                .containsExactly("76543210", false);
    }

    private Future<?> startWhileHolding(Long accountId, Consumer<Account> change, Runnable competitor)
            throws Exception {
        CountDownLatch locked = new CountDownLatch(1);
        Future<?> holder = executor.submit(() -> transactionTemplate.executeWithoutResult(status -> {
            Account account = accountRepository.findByIdForUpdate(accountId).orElseThrow();
            locked.countDown();
            awaitQuietly(release);
            change.accept(account);
            accountRepository.save(account);
        }));
        assertThat(locked.await(5, SECONDS)).isTrue();
        Future<?> competing = executor.submit(competitor);

        assertThatThrownBy(() -> competing.get(500, MILLISECONDS)).isInstanceOf(TimeoutException.class);
        release.countDown();
        holder.get(5, SECONDS);
        return competing;
    }

    private Long save(String email, boolean suspended) {
        return accountRepository
                .save(new Account(null, "Ana Rojas", email, "hash", Role.CUSTOMER, "71234567", suspended, NOW))
                .getId();
    }

    private static void awaitQuietly(CountDownLatch latch) {
        try {
            latch.await(5, SECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }
}
