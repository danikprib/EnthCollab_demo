namespace EnthCollab.Data.Helpers;


/// <summary>
/// Generates demo data (e.g. password hashes)
/// </summary>
public static class DemoDataGenerator
{
  /// <summary>
  /// Prints out demo password hashes for selected password to use in seeding scripts
  /// </summary>
  /// <param name="count">for loop iteration count</param>
  /// <param name="password">password to generate hash from</param>
  /// <param name="workFactor">work factor for BCrypt</param>
  public static void PrintDemoHashes(int count = 30, string password = "test12!_", int workFactor = 11)
  {
    Console.WriteLine("=== Demo Password Hashes Output BEGIN ===\n");

    for (int i = 1; i <= count; i++)
    {
        var hash = BCrypt.Net.BCrypt.HashPassword(password, workFactor);
        Console.WriteLine($"HASH_{i:D3}: {hash}");
    }

    Console.WriteLine("\n=== Demo Password Hashes Output END ===\n");
  }
}
