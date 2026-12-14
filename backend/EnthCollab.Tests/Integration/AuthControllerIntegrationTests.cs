using EnthCollab.Api;
using EnthCollab.Api.Dtos;
using Microsoft.AspNetCore.Mvc.Testing;
using System.Net;
using System.Net.Http.Json;

namespace EnthCollab.Tests.Integration;

public class AuthControllerIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
  private readonly HttpClient _client = factory.CreateClient();

  [Fact]
  public async Task Login_WithInvalidCredentials_FailsWithClientError()
  {
    var response = await _client.PostAsJsonAsync("/api/auth/login", new LoginDto
    {
      Email = "nonexistent.user@example.com",
      Password = "WrongPassword123!"
    });

    Assert.True(
        response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.BadRequest,
        $"Expected 401 or 400, got {(int)response.StatusCode} ({response.StatusCode}).");
  }

  [Fact]
  public async Task Register_ThenLogin_ReturnsAuthResponseWithToken()
  {
    var suffix = Guid.NewGuid().ToString("N")[..8];
    var dto = new RegisterDto
    {
      Username = $"alice_{suffix}",
      Email = $"alice.{suffix}@example.com",
      Password = "StrongPassword123!"
    };

    var registerResponse = await _client.PostAsJsonAsync("/api/auth/register", dto);
    Assert.True(
        registerResponse.IsSuccessStatusCode,
        $"Register failed with {(int)registerResponse.StatusCode} ({registerResponse.StatusCode}).");

    var loginResponse = await _client.PostAsJsonAsync("/api/auth/login", new LoginDto
    {
      Email = dto.Email,
      Password = dto.Password
    });

    Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

    var body = await loginResponse.Content.ReadFromJsonAsync<AuthResponseDto>();
    Assert.NotNull(body);
    Assert.Equal(dto.Username, body.Username);
    Assert.False(string.IsNullOrWhiteSpace(body.Token));
    Assert.False(string.IsNullOrWhiteSpace(body.RefreshToken));
  }

  [Fact]
  public async Task RefreshAndLogout_WorkForRegisteredUser()
  {
    var suffix = Guid.NewGuid().ToString("N")[..8];
    var registerDto = new RegisterDto
    {
      Username = $"bob_{suffix}",
      Email = $"bob.{suffix}@example.com",
      Password = "StrongPassword123!"
    };

    var registerResponse = await _client.PostAsJsonAsync("/api/auth/register", registerDto);
    registerResponse.EnsureSuccessStatusCode();
    var auth = await registerResponse.Content.ReadFromJsonAsync<AuthResponseDto>();
    Assert.NotNull(auth);

    var refreshResponse = await _client.PostAsJsonAsync("/api/auth/refresh", new RefreshRequestDto
    {
      RefreshToken = auth.RefreshToken
    });
    Assert.Equal(HttpStatusCode.OK, refreshResponse.StatusCode);

    var refreshedAuth = await refreshResponse.Content.ReadFromJsonAsync<AuthResponseDto>();
    Assert.NotNull(refreshedAuth);
    Assert.False(string.IsNullOrWhiteSpace(refreshedAuth.Token));

    var logoutResponse = await _client.PostAsJsonAsync("/api/auth/logout", new RefreshRequestDto
    {
      RefreshToken = refreshedAuth.RefreshToken
    });
    Assert.Equal(HttpStatusCode.NoContent, logoutResponse.StatusCode);
  }
}
