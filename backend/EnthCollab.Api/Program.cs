using EnthCollab.Api.Exceptions;
using EnthCollab.Api.Hubs;
using EnthCollab.Api.Middleware;
using EnthCollab.Api.Services;
using EnthCollab.Data;
using EnthCollab.Data.Entities;
using EnthCollab.Data.Helpers;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using System.Text;

namespace EnthCollab.Api;

public class Program
{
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
    builder.Services.AddScoped<IAgentService, GeminiAgentService>();
    builder.Services.AddScoped<IUserService, UserService>();
    builder.Services.AddHttpClient();
    builder.Services.AddSignalR();

    builder.Services.AddProblemDetails();
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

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
      options.AddPolicy("Angular", policy =>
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

    app.Use(async (context, next) =>
    {
      try
      {
        await next();
      }
      catch (UnauthorizedException ex)
      {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        await context.Response.WriteAsJsonAsync(new { message = ex.Message });
      }
      catch (ConflictException ex)
      {
        context.Response.StatusCode = StatusCodes.Status409Conflict;
        await context.Response.WriteAsJsonAsync(new { message = ex.Message });
      }
      catch (NotFoundException ex)
      {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        await context.Response.WriteAsJsonAsync(new { message = ex.Message });
      }
    });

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
    }

    if (app.Environment.IsDevelopment())
    {
      app.UseHttpsRedirection();
    }

    app.UseCors("Angular");

    app.UseAuthentication();
    app.UseAuthorization();

    app.MapControllers();
    app.MapHub<CollabHub>("/hubs/collab");
    await app.RunAsync();
  }
}
