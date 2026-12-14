using EnthCollab.Data.Constants;

namespace EnthCollab.Data.Helpers;

public static class PasswordHasher
{  
    public static string HashPassword(string password)
    {
        return BCrypt.Net.BCrypt.HashPassword(password, AuthConstants.BcryptWorkFactor);
    }
}
