import org.springframework.security.crypto.bcrypt.BCrypt;

/** Test fixture only; secret arrives via environment, never command arguments. */
class E2ePasswordHash {
    public static void main(String[] args) {
        String password = System.getenv("E2E_FIXTURE_PASSWORD");
        if (password == null || password.isBlank()) throw new IllegalStateException("Missing test fixture password");
        System.out.print(BCrypt.hashpw(password, BCrypt.gensalt(10)));
    }
}
