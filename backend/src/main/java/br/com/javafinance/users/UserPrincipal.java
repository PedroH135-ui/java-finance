package br.com.javafinance.users;
import java.io.Serializable;
import java.util.*;
import org.springframework.security.core.*;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
public record UserPrincipal(UUID id, String password, long credentialVersion, AppUser.Role role) implements UserDetails, Serializable {
    public UserPrincipal(UUID id, String password, long version) { this(id,password,version,AppUser.Role.USER); }
    // The password encoder needs the hash during authentication only, never in a JDBC session.
    @java.io.Serial private Object writeReplace() { return new UserPrincipal(id,null,credentialVersion,role); }
    @Override public String toString() { return "Authenticated user"; }
    @Override public String getUsername() { return id.toString(); }
    @Override public String getPassword() { return password; }
    @Override public Collection<? extends GrantedAuthority> getAuthorities() { return List.of(new SimpleGrantedAuthority("ROLE_"+(role==null ? AppUser.Role.USER : role))); }
}

