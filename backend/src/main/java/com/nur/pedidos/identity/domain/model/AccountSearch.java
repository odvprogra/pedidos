package com.nur.pedidos.identity.domain.model;

public record AccountSearch(String text, Role role, boolean onlySuspended) {

    public static final int MAX_TEXT_LENGTH = 60;
    public static final AccountSearch EVERYONE = new AccountSearch(null, null, false);

    public AccountSearch {
        text = text == null || text.isBlank() ? null : text.strip();
    }
}
