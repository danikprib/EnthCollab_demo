FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["backend/EnthCollab.Api/EnthCollab.Api.csproj", "backend/EnthCollab.Api/"]
COPY ["backend/EnthCollab.Data/EnthCollab.Data.csproj", "backend/EnthCollab.Data/"]
RUN dotnet restore "backend/EnthCollab.Api/EnthCollab.Api.csproj"

COPY backend/ ./backend/
WORKDIR /src/backend/EnthCollab.Api
RUN dotnet publish "EnthCollab.Api.csproj" -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "EnthCollab.Api.dll"]