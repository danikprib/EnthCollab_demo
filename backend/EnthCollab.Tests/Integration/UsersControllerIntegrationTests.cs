using EnthCollab.Api;
using EnthCollab.Api.Dtos;
using Microsoft.AspNetCore.Mvc.Testing;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace EnthCollab.Tests.Integration;

public class UsersControllerIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
  private readonly HttpClient _client = factory.CreateClient();

  [Fact]
  public async Task GetUsers_ReturnsOk()
  {
    var response = await _client.GetAsync("/api/users");

    Assert.Equal(HttpStatusCode.OK, response.StatusCode);
  }

  [Fact]
  public async Task GetUser_ReturnsNotFound_WhenMissing()
  {
    var response = await _client.GetAsync("/api/users/99999999");

    Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
  }

  [Fact]
  public async Task UpdateUser_ReturnsUnauthorized_WithoutBearerToken()
  {
    var response = await _client.PutAsJsonAsync("/api/users/1", new UserProfileDto
    {
      Username = "unauthorized.user"
    });

    Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
  }

  [Fact]
  public async Task UpdateUser_UpdatesProfileAndRejectsBlankUsername_WhenAuthenticated()
  {
    var suffix = Guid.NewGuid().ToString("N")[..8];
    var registerRes = await _client.PostAsJsonAsync("/api/auth/register", new RegisterDto
    {
      Username = $"user_{suffix}",
      Email = $"user_{suffix}@example.com",
      Password = "StrongPassword123!"
    });
    registerRes.EnsureSuccessStatusCode();
    var auth = await registerRes.Content.ReadFromJsonAsync<AuthResponseDto>();
    Assert.NotNull(auth);

    _client.DefaultRequestHeaders.Authorization =
        new AuthenticationHeaderValue("Bearer", auth.Token);

    var badRes = await _client.PutAsJsonAsync($"/api/users/{auth.UserId}", new UserProfileDto
    {
      Username = "   "
    });
    Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);

    var okRes = await _client.PutAsJsonAsync($"/api/users/{auth.UserId}", new UserProfileDto
    {
      Username = $"updated_{suffix}",
      FirstName = "Test",
      LastName = "User",
      Bio = "Updated via integration test"
    });
    Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);

    var updated = await okRes.Content.ReadFromJsonAsync<UserProfileDto>();
    Assert.NotNull(updated);
    Assert.Equal($"updated_{suffix}", updated.Username);
    Assert.Equal("Test", updated.FirstName);
  }
}
