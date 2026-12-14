using EnthCollab.Api.Dtos;
using EnthCollab.Api.Exceptions;
using EnthCollab.Api.Services;
using EnthCollab.Data;
using EnthCollab.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace EnthCollab.Tests.Unit;

public class AuthServiceUnitTests
{
  private static (AuthService Service, EnthCollabDbContext Db, ITokenService Tokens) CreateSut()
  {
    var dbOptions = new DbContextOptionsBuilder<EnthCollabDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString())
        .Options;

    var config = new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
          ["Jwt:Key"] = "unit-test-signing-key-must-be-at-least-32-chars!!",
          ["Jwt:Issuer"] = "EnthCollab",
          ["Jwt:Audience"] = "EnthCollabClient"
        })
        .Build();

    var db = new EnthCollabDbContext(dbOptions);
    var tokens = new TokenService(config);
    var service = new AuthService(db, tokens, NullLogger<AuthService>.Instance);
    return (service, db, tokens);
  }

  [Fact]
  public async Task RegisterAsync_CreatesUserAndReturnsTokens_WhenUnique()
  {
    var (service, db, tokens) = CreateSut();
    var dto = new RegisterDto
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      Password = "Password123!"
    };

    var result = await service.RegisterAsync(dto);
    
    Assert.Equal("alice.fw", result.Username);
    Assert.False(string.IsNullOrWhiteSpace(result.Token));
    Assert.False(string.IsNullOrWhiteSpace(result.RefreshToken));
    Assert.Equal(1, await db.Users.CountAsync());

    var storedToken = await db.RefreshTokens.SingleAsync();
    Assert.Equal(tokens.Hash(result.RefreshToken), storedToken.TokenHash);
  }

  [Fact]
  public async Task RegisterAsync_ThrowsConflict_WhenEmailAlreadyExists()
  {
    var (service, db, _) = CreateSut();
    db.Users.Add(new User
    {
      Username = "existing",
      Email = "alice.fw@example.com",
      PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!")
    });
    await db.SaveChangesAsync();

    var dto = new RegisterDto
    {
      Username = "alice.new",
      Email = "alice.fw@example.com",
      Password = "Password123!"
    };

    await Assert.ThrowsAsync<ConflictException>(() => service.RegisterAsync(dto));
  }

  [Fact]
  public async Task LoginAsync_ReturnsAuthResponse_WhenCredentialsAreValid()
  {
    var (service, db, _) = CreateSut();
    const string password = "Password123!";
    db.Users.Add(new User
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      PasswordHash = BCrypt.Net.BCrypt.HashPassword(password)
    });
    await db.SaveChangesAsync();

    var result = await service.LoginAsync(new LoginDto
    {
      Email = "alice.fw@example.com",
      Password = password
    });

    Assert.Equal("alice.fw", result.Username);
    Assert.False(string.IsNullOrWhiteSpace(result.Token));
    Assert.False(string.IsNullOrWhiteSpace(result.RefreshToken));
  }

  [Fact]
  public async Task LoginAsync_ThrowsUnauthorized_WhenPasswordIsWrong()
  {
    var (service, db, _) = CreateSut();
    db.Users.Add(new User
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      PasswordHash = BCrypt.Net.BCrypt.HashPassword("RightPassword123!")
    });
    await db.SaveChangesAsync();

    await Assert.ThrowsAsync<UnauthorizedException>(() =>
        service.LoginAsync(new LoginDto
        {
          Email = "alice.fw@example.com",
          Password = "WrongPassword123!"
        }));
  }

  [Fact]
  public async Task RefreshAsync_RevokesOldTokenAndIssuesNewTokens_WhenTokenIsActive()
  {
    var (service, db, tokens) = CreateSut();
    var initial = await service.RegisterAsync(new RegisterDto
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      Password = "Password123!"
    });

    var refreshed = await service.RefreshAsync(initial.RefreshToken);

    Assert.NotEqual(initial.RefreshToken, refreshed.RefreshToken);
    var oldToken = await db.RefreshTokens.SingleAsync(r => r.TokenHash == tokens.Hash(initial.RefreshToken));
    Assert.NotNull(oldToken.RevokedAt);
  }

  [Fact]
  public async Task LogoutAsync_RevokesActiveRefreshToken()
  {
    var (service, db, tokens) = CreateSut();
    var registered = await service.RegisterAsync(new RegisterDto
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      Password = "Password123!"
    });

    await service.LogoutAsync(registered.RefreshToken);

    var stored = await db.RefreshTokens.SingleAsync(r => r.TokenHash == tokens.Hash(registered.RefreshToken));
    Assert.NotNull(stored.RevokedAt);
  }
}
