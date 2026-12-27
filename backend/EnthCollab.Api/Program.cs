using EnthCollab.Api.Hubs;
using EnthCollab.Api.Middleware;
using EnthCollab.Api.Services;
using EnthCollab.Api.Services.Agent;
using EnthCollab.Data;
using EnthCollab.Data.Entities;
using EnthCollab.Data.Helpers;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;

namespace EnthCollab.Api;

public class Program
{
  private const int AgentChatPermitLimit = 15;
  private static readonly TimeSpan AgentChatWindow = TimeSpan.FromMinutes(1);

  public static async Task Main(string[] args)
  {
    var builder = WebApplication.CreateBuilder(args);

    var port = Environment.GetEnvironmentVariable("PORT");
    if (!string.IsNullOrEmpty(port))
    {
      builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
    }

    builder.Services.AddDbContext<EnthCollabDbContext>(options =>
        options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

    builder.Services.AddScoped<IAuthService, AuthService>();
    builder.Services.AddScoped<ITokenService, TokenService>();
    builder.Services.AddScoped<IProjectService, ProjectService>();
    builder.Services.AddScoped<ILikeService, LikeService>();
    builder.Services.AddScoped<IUserService, UserService>();
    builder.Services.AddScoped<ITicketService, TicketService>();

    builder.Services.AddScoped<IAgentService, AgentService>();
    builder.Services.AddSingleton<IPromptInputGuard, PromptInputGuard>();
    builder.Services.AddSingleton<ILlmClient, GeminiClient>();

    builder.Services.AddHttpClient();
    builder.Services.AddSignalR();

    builder.Services.AddProblemDetails();
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

    builder.Services.AddRateLimiter(options =>
    {
      options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
      options.AddPolicy(RateLimitPolicies.AgentChat, httpContext => RateLimitPartition.GetFixedWindowLimiter(
          httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
              ?? httpContext.Connection.RemoteIpAddress?.ToString()
              ?? "anonymous",
          _ => new FixedWindowRateLimiterOptions
          {
            PermitLimit = AgentChatPermitLimit,
            Window = AgentChatWindow,
            QueueLimit = 0
          }));
    });

    builder.Services.AddControllers()
        .AddJsonOptions(options =>
        {
          options.JsonSerializerOptions.Converters.Add(
                  new System.Text.Json.Serialization.JsonStringEnumConverter()
              );

          options.JsonSerializerOptions.ReferenceHandler =
                  System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
        });

    builder.Services.AddEndpointsApiExplorer();

    builder.Services.AddSwaggerGen(options =>
    {
      options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
      {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter your JWT token"
      });

      options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
            {
                {
                    new OpenApiSecuritySchemeReference("Bearer", document),
                    []
                }
            });
    });

    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
          options.TokenValidationParameters = new TokenValidationParameters
          {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(
                      Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"]!))
          };

          options.Events = new JwtBearerEvents
          {
            OnMessageReceived = context =>
            {
              var accessToken = context.Request.Query["access_token"];
              var path = context.HttpContext.Request.Path;
              if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs/collab"))
              {
                context.Token = accessToken;
              }
              return Task.CompletedTask;
            }
          };
        });

    builder.Services.AddAuthorization();

    var allowedOrigins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>()
        ?? ["http://localhost:4200"];

    builder.Services.AddCors(options =>
    {
      options.AddPolicy(CorsPolicies.Angular, policy =>
      {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
      });
    });

    var app = builder.Build();

    using (var scope = app.Services.CreateScope())
    {
      var services = scope.ServiceProvider;
      var db = services.GetRequiredService<EnthCollabDbContext>();

      await db.Database.MigrateAsync();

      var seedEmail = app.Configuration["SeedUser:Email"];
      var seedPassword = app.Configuration["SeedUser:Password"];
      var seedUsername = app.Configuration["SeedUser:Username"] ?? "alice_fw";

      if (!string.IsNullOrWhiteSpace(seedEmail) && !string.IsNullOrWhiteSpace(seedPassword))
      {
        var exists = await db.Users.AnyAsync(u => u.Email == seedEmail);
        if (!exists)
        {
          var user = new User
          {
            Email = seedEmail,
            Username = seedUsername,
            PasswordHash = PasswordHasher.HashPassword(seedPassword),
          };

          db.Users.Add(user);
          await db.SaveChangesAsync();
        }
      }
    }

    app.UseExceptionHandler();

    if (app.Environment.IsDevelopment())
    {
      app.UseSwagger();
      app.UseSwaggerUI();

      if (app.Configuration.GetValue<bool>("DemoSeed:PrintHashes"))
      {
        var hashCount = app.Configuration.GetValue<int?>("DemoSeed:HashCount") ?? 30;
        DemoDataGenerator.PrintDemoHashes(count: hashCount);
      }

      app.UseHttpsRedirection();
    }

    app.UseCors(CorsPolicies.Angular);

    app.UseAuthentication();
    app.UseAuthorization();
    app.UseRateLimiter();

    app.MapControllers();
    app.MapHub<CollabHub>("/hubs/collab");
    await app.RunAsync();
  }
}
