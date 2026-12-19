using Microsoft.Win32;

namespace MediaSuite.OpsisPlugin;

/// <summary>Finds the installed Opsis Media Suite exe. Same known paths as suite-apps.json ("waveframe" entry) plus the Inno Setup uninstall key. Read-only.</summary>
public static class MediaSuiteLocator
{
    public const string DisplayName = "Opsis Media Suite";
    public static readonly string[] KnownPaths =
    {
        @"%ProgramFiles%\Opsis Media Suite\Opsis Media Suite.exe",
        @"%LocalAppData%\Programs\Opsis Media Suite\Opsis Media Suite.exe",
    };

    /// <summary>Show the launcher only when its supported executable exists.
    /// Registry names and unrelated EXEs alone are not evidence of an installed player.
    /// The optional folder list supports isolated tests; production uses the same
    /// trusted path resolver as LaunchInstalled.</summary>
    public static bool IsInstalled(IEnumerable<string>? existingFolders = null, IEnumerable<string>? uninstallNames = null)
    {
        if (existingFolders == null) return Find() != null;
        return existingFolders.Any(f => {
            try { return File.Exists(Path.Combine(f, "Opsis Media Suite.exe")); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException) { return false; }
        });
    }

    public static IEnumerable<string> CandidateFolders()
    {
        var local = Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "";
        var pf = Environment.GetEnvironmentVariable("ProgramFiles") ?? "";
        var pf86 = Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "";
        foreach (var root in new[] { local.Length > 0 ? Path.Combine(local, "Programs") : "", pf, pf86 })
        {
            if (root.Length == 0) continue;
            foreach (var name in new[] { "Opsis Media Suite", "waveframe", "Waveframe" }) yield return Path.Combine(root, name);
        }
    }

    public static IEnumerable<string> UninstallNames()
    {
        var names = new List<string>();
        foreach (var (hive, view) in new[] { (RegistryHive.LocalMachine, RegistryView.Registry64), (RegistryHive.LocalMachine, RegistryView.Registry32), (RegistryHive.CurrentUser, RegistryView.Default) })
        {
            try
            {
                using var root = RegistryKey.OpenBaseKey(hive, view);
                using var un = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall");
                if (un == null) continue;
                foreach (var n in un.GetSubKeyNames()) { using var s = un.OpenSubKey(n); if (s?.GetValue("DisplayName") is string dn) names.Add(dn); }
            }
            catch { }
        }
        return names;
    }

    public static string? Find(Func<string, bool>? exists = null, Func<string?>? registryPath = null)
    {
        exists ??= File.Exists;
        foreach (var p in KnownPaths)
        {
            var full = Environment.ExpandEnvironmentVariables(p);
            if (!full.Contains('%') && IsTrustedLocation(full) && ExistsSafely(full, exists)) return full;
        }
        return FindRegistryCandidate(registryPath == null ? FromUninstallKeys() : new[] { registryPath() }, exists);
    }

    public static string? FindRegistryCandidate(IEnumerable<string?> paths, Func<string, bool> exists)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var candidate in paths)
        {
            if (string.IsNullOrWhiteSpace(candidate) || !IsTrustedLocation(candidate)) continue;
            var full = Path.GetFullPath(candidate);
            if (seen.Add(full) && ExistsSafely(full, exists)) return full;
        }
        return null;
    }

    private static bool ExistsSafely(string path, Func<string, bool> exists)
    {
        try { return exists(path); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or System.Security.SecurityException) { return false; }
    }

    /// <summary>The registry (HKCU is user-writable) must not be able to point the launcher at an arbitrary program: only the real exe name under Program Files or LocalAppData\Programs.</summary>
    public static bool IsTrustedLocation(string exePath)
    {
        try
        {
            if (!Path.IsPathFullyQualified(exePath)) return false;
            var full = Path.GetFullPath(exePath);
            if (full.StartsWith(@"\\")) return false;
            if (!string.Equals(Path.GetFileName(full), "Opsis Media Suite.exe", StringComparison.OrdinalIgnoreCase)) return false;
            var local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            var roots = new[] { Environment.GetEnvironmentVariable("ProgramFiles"), Environment.GetEnvironmentVariable("ProgramFiles(x86)"),
                string.IsNullOrWhiteSpace(local) ? null : Path.Combine(local, "Programs") }
                .Where(r => !string.IsNullOrEmpty(r) && Path.IsPathFullyQualified(r)).Select(r => Path.GetFullPath(r!).TrimEnd('\\') + "\\");
            return roots.Any(r => full.StartsWith(r, StringComparison.OrdinalIgnoreCase));
        }
        catch { return false; }
    }

    private static IEnumerable<string?> FromUninstallKeys()
    {
        var paths = new List<string?>();
        foreach (var (hive, view) in new[] { (RegistryHive.LocalMachine, RegistryView.Registry64), (RegistryHive.LocalMachine, RegistryView.Registry32), (RegistryHive.CurrentUser, RegistryView.Default) })
        {
            try
            {
                using var root = RegistryKey.OpenBaseKey(hive, view);
                using var un = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall");
                if (un == null) continue;
                foreach (var name in un.GetSubKeyNames())
                {
                    using var k = un.OpenSubKey(name);
                    if (!string.Equals(k?.GetValue("DisplayName") as string, DisplayName, StringComparison.OrdinalIgnoreCase)) continue;
                    var loc = (k!.GetValue("InstallLocation") as string)?.Trim('"', ' ');
                    if (!string.IsNullOrEmpty(loc)) paths.Add(Path.Combine(loc, "Opsis Media Suite.exe"));
                }
            }
            catch { /* unreadable key: treat as not found */ }
        }
        return paths;
    }
}
