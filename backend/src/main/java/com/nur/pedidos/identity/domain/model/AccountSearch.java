package com.nur.pedidos.identity.domain.model;

import java.util.Locale;

public record AccountSearch(String text, Role role, boolean onlySuspended) {

    public static final int MAX_TEXT_LENGTH = 60;
    public static final AccountSearch EVERYONE = new AccountSearch(null, null, false);

    public AccountSearch {
        text = text == null || text.isBlank() ? null : text.strip();
    }

    public boolean matches(Account account) {
        return (role == null || role == account.getRole())
                && (!onlySuspended || account.isSuspended())
                && (text == null
                        || lowerCase(account.getName()).contains(lowerCase(text))
                        || account.getEmail().contains(lowerCase(text)));
    }

    private static String lowerCase(String value) {
        return value.toLowerCase(Locale.ROOT);
    }
}
