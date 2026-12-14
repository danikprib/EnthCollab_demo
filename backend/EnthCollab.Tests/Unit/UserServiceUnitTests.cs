using EnthCollab.Api.Dtos;
using EnthCollab.Api.Exceptions;
using EnthCollab.Api.Services;
using EnthCollab.Data;
using EnthCollab.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace EnthCollab.Tests.Unit;

public class UserServiceTests
{
  private static (UserService Service, EnthCollabDbContext Db) CreateSut()
  {
    var options = new DbContextOptionsBuilder<EnthCollabDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString())
        .Options;

    var db = new EnthCollabDbContext(options);
    return (new UserService(db), db);
  }

  [Fact]
  public async Task GetUserAsync_ReturnsNull_WhenUserDoesNotExist()
  {
    var (service, _) = CreateSut();

    var result = await service.GetUserAsync(999);

    Assert.Null(result);
  }

  [Fact]
  public async Task GetUsersAsync_IncludesProjectsCountAndTags()
  {
    var (service, db) = CreateSut();

    var tag = new Tag { Name = "C#" };
    var alice = new User
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      PasswordHash = "hash",
      Tags = [tag]
    };
    var bob = new User
    {
      Username = "bob.dev",
      Email = "bob.dev@example.com",
      PasswordHash = "hash"
    };

    db.Users.AddRange(alice, bob);
    await db.SaveChangesAsync();

    db.Projects.AddRange(
        new Project { Name = "P1", CreatedByUserId = alice.Id },
        new Project { Name = "P2", CreatedByUserId = alice.Id }
    );
    await db.SaveChangesAsync();

    var profiles = await service.GetUsersAsync();

    Assert.Equal(2, profiles.Count);
    var aliceProfile = Assert.Single(profiles, p => p.Id == alice.Id);
    Assert.Equal(2, aliceProfile.ProjectsCount);
    Assert.Contains(tag.Id, aliceProfile.TagIds);

    var bobProfile = Assert.Single(profiles, p => p.Id == bob.Id);
    Assert.Equal(0, bobProfile.ProjectsCount);
  }

  [Fact]
  public async Task UpdateUserAsync_ReturnsNull_WhenUserDoesNotExist()
  {
    var (service, _) = CreateSut();

    var result = await service.UpdateUserAsync(12345, new UserProfileDto
    {
      Username = "alice.fw"
    });

    Assert.Null(result);
  }

  [Fact]
  public async Task UpdateUserAsync_ThrowsArgumentException_WhenUsernameIsBlank()
  {
    var (service, db) = CreateSut();
    var user = new User
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      PasswordHash = "hash"
    };
    db.Users.Add(user);
    await db.SaveChangesAsync();

    await Assert.ThrowsAsync<ArgumentException>(() =>
        service.UpdateUserAsync(user.Id, new UserProfileDto
        {
          Username = "   "
        }));
  }

  [Fact]
  public async Task UpdateUserAsync_ThrowsConflictException_WhenUsernameTakenCaseInsensitive()
  {
    var (service, db) = CreateSut();
    var alice = new User { Username = "alice.fw", Email = "alice@example.com", PasswordHash = "hash" };
    var bob = new User { Username = "BobBuilder", Email = "bob@example.com", PasswordHash = "hash" };
    db.Users.AddRange(alice, bob);
    await db.SaveChangesAsync();

    await Assert.ThrowsAsync<ConflictException>(() =>
        service.UpdateUserAsync(alice.Id, new UserProfileDto
        {
          Username = "bobbuilder"
        }));
  }

  [Fact]
  public async Task UpdateUserAsync_UpdatesProfileFieldsAndReplacesTags()
  {
    var (service, db) = CreateSut();
    var oldTag = new Tag { Name = "Angular" };
    var newTag = new Tag { Name = ".NET" };
    db.Tags.AddRange(oldTag, newTag);

    var user = new User
    {
      Username = "alice.fw",
      Email = "alice.fw@example.com",
      PasswordHash = "hash",
      Tags = [oldTag]
    };
    db.Users.Add(user);
    await db.SaveChangesAsync();

    var updated = await service.UpdateUserAsync(user.Id, new UserProfileDto
    {
      Username = "  alice.updated  ",
      FirstName = "  Alice  ",
      LastName = "  Smith  ",
      Bio = "Building things",
      TagIds = [newTag.Id]
    });

    Assert.NotNull(updated);
    Assert.Equal("alice.updated", updated.Username);
    Assert.Equal("Alice", updated.FirstName);
    Assert.Equal("Smith", updated.LastName);
    Assert.Equal("Building things", updated.Bio);
    Assert.Equal([newTag.Id], updated.TagIds);
  }
}
