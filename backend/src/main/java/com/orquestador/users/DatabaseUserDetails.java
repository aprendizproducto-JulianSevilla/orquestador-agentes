package com.orquestador.users;

import java.util.Collection;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * Used only while checking a password. The hash never goes into the HTTP session.
 */
public final class DatabaseUserDetails implements UserDetails {

    private final UserPrincipal principal;
    private final String passwordHash;

    public DatabaseUserDetails(User user) {
        this.principal = new UserPrincipal(user);
        this.passwordHash = user.getPasswordHash();
    }

    public UserPrincipal principal() {
        return principal;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return principal.getAuthorities();
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return principal.getUsername();
    }
}
