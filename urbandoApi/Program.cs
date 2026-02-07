using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Oracle.ManagedDataAccess.Client;
using System.Data;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;


var builder = WebApplication.CreateBuilder(args);

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddCors(options =>
{
    options.AddPolicy("dashboard", p =>
    {
        p.AllowAnyOrigin()
         .AllowAnyMethod()
         .AllowAnyHeader();
    });
});

builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection("Jwt"));

var jwtCfg = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();

if (string.IsNullOrWhiteSpace(jwtCfg.Key))
    throw new Exception("Missing Jwt:Key in appsettings.json");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtCfg.Issuer,

            ValidateAudience = true,
            ValidAudience = jwtCfg.Audience,

            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtCfg.Key)),

            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(2)
        };
    });

builder.Services.AddAuthorization();

var app = builder.Build();

app.UseCors("dashboard");
app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/api/auth/login", async (IConfiguration config, IOptions<JwtOptions> jwtOpt, LoginRequest req) =>
{
    var connString = config.GetConnectionString("Oracle");
    if (string.IsNullOrWhiteSpace(connString))
        return Results.Problem("Missing ConnectionStrings:Oracle");

    var username = (req.Username ?? "").Trim();
    var password = (req.Password ?? "").Trim();

    if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
        return Results.BadRequest("Username and password are required.");

    await using var conn = new OracleConnection(connString);
    await conn.OpenAsync();

    await using var cmd = conn.CreateCommand();
    cmd.BindByName = true;

    cmd.CommandText = """
        SELECT U.ID_USUARIO,
               U.USUARIO,
               U.CONTRASENA,
               U.PERFIL_ACCES
        FROM USERS U
        WHERE LOWER(U.USUARIO) = LOWER(:p_user)
    """;

    cmd.Parameters.Add(new OracleParameter("p_user", OracleDbType.Varchar2) { Value = username });

    await using var r = await cmd.ExecuteReaderAsync(CommandBehavior.SingleRow);

    if (!await r.ReadAsync())
        return Results.Unauthorized();

    var dbUser = r["USUARIO"]?.ToString() ?? "";
    var dbPass = r["CONTRASENA"]?.ToString() ?? "";
    var perfilAcces = r["PERFIL_ACCES"]?.ToString() ?? "";

    if (!string.Equals(dbPass, password, StringComparison.Ordinal))
        return Results.Unauthorized();

    var role = string.Equals(perfilAcces, "1", StringComparison.OrdinalIgnoreCase)
        ? "Admin"
        : "User";

    var jwt = jwtOpt.Value;

    if (string.IsNullOrWhiteSpace(jwt.Key))
        return Results.Problem("Missing Jwt:Key in appsettings.json");

    var claims = new List<Claim>
    {
        new(JwtRegisteredClaimNames.Sub, dbUser),
        new(ClaimTypes.Name, dbUser),
        new(ClaimTypes.Role, role),
        new("perfil", perfilAcces)
    };

    var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key));
    var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

    var token = new JwtSecurityToken(
        issuer: jwt.Issuer,
        audience: jwt.Audience,
        claims: claims,
        expires: DateTime.UtcNow.AddMinutes(jwt.ExpiresMinutes),
        signingCredentials: creds
    );

    var jwtStr = new JwtSecurityTokenHandler().WriteToken(token);

    return Results.Ok(new
    {
        token = jwtStr,
        username = dbUser,
        role,
        perfil = perfilAcces
    });
});

app.MapGet("/api/artists", async (
    HttpContext http,
    IConfiguration config,
    string? artist,
    DateOnly? from,
    DateOnly? to) =>
{
    var connString = config.GetConnectionString("Oracle");
    if (string.IsNullOrWhiteSpace(connString))
        return Results.Problem("Missing ConnectionStrings:Oracle");

    var role = http.User.FindFirstValue(ClaimTypes.Role) ?? "User";
    var perfil = http.User.FindFirstValue("perfil") ?? "";

    if (!string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
    {
        if (string.IsNullOrWhiteSpace(perfil))
            return Results.Forbid();
    }

    var rows = new List<Dictionary<string, object?>>();

    await using var conn = new OracleConnection(connString);
    await conn.OpenAsync();

    await using var cmd = conn.CreateCommand();
    cmd.BindByName = true;

    var sql = """
        SELECT
          FECHA,
          LAST_FM_ACCOUNT,
          ARTIST,
          TRACK,
          PLAY_COUNT,
          ASIGNADA,
          STORE,
          COUNTRY_STORE,
          CPM,
          GANANCIAS_ESTIMADAS,
          ACTIVATION_DATE,
          END_ACTIVATION,
          DIAS_PENDIENTES,
          NOMBRE_MANAGER,
          PERFIL_ASIGNADO
        FROM VIEW_STRIMING_DETAILS_MAIN
        WHERE 1=1
    """;

    if (!string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
    {
        sql += " AND REGEXP_LIKE(PERFIL_ASIGNADO, '(^|,)\\s*' || :p_perfil || '(\\s*,|$)')";
        cmd.Parameters.Add(new OracleParameter("p_perfil", OracleDbType.Varchar2) { Value = perfil.Trim() });
    }

    if (!string.IsNullOrWhiteSpace(artist))
    {
        sql += " AND LOWER(ARTIST) = LOWER(:p_artist)";
        cmd.Parameters.Add(new OracleParameter("p_artist", OracleDbType.Varchar2) { Value = artist.Trim() });
    }

    if (from is not null)
    {
        var fromDate = from.Value.ToDateTime(TimeOnly.MinValue);
        sql += " AND FECHA >= :p_from";
        cmd.Parameters.Add(new OracleParameter("p_from", OracleDbType.Date) { Value = fromDate });
    }

    if (to is not null)
    {
        var toDate = to.Value.ToDateTime(TimeOnly.MinValue);
        sql += " AND FECHA <= :p_to";
        cmd.Parameters.Add(new OracleParameter("p_to", OracleDbType.Date) { Value = toDate });
    }

    cmd.CommandText = sql;

    await using var reader = await cmd.ExecuteReaderAsync(CommandBehavior.CloseConnection);

    while (await reader.ReadAsync())
    {
        var row = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
        for (int i = 0; i < reader.FieldCount; i++)
        {
            var col = reader.GetName(i);
            var val = await reader.IsDBNullAsync(i) ? null : reader.GetValue(i);
            row[col] = val;
        }
        rows.Add(row);
    }

    return Results.Ok(rows);
}).RequireAuthorization();

app.Run();


