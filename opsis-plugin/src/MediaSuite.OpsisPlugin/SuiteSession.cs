using Windows.Media.Control;
using Session = Windows.Media.Control.GlobalSystemMediaTransportControlsSession;
using Manager = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;
using System.Runtime.CompilerServices;

[assembly: InternalsVisibleTo("MediaSuite.OpsisPlugin.Tests")]

namespace MediaSuite.OpsisPlugin;

internal static class SuiteSession
{
    // Match the installed AppUserModelID in main.js. Never use the system's current player.
    internal static T? Unique<T>(IEnumerable<T> sessions, Func<T, string> identity) where T : class
    {
        T? found = null;
        foreach (var item in sessions)
        {
            if (identity(item) != "com.example.waveframe") continue;
            if (found != null) return null;
            found = item;
        }
        return found;
    }

    internal static Session? Find(Manager manager) =>
        Unique(manager.GetSessions(), s => s.SourceAppUserModelId);
}

// All cards created by one host plugin share a command gate. A UI timeout must
// not release the gate while the underlying WinRT operation is still pending.
internal sealed class SessionCommandGate
{
    private int _busy;
    internal async Task<bool> ExecuteAsync(Func<Task<bool>> command)
    {
        if (Interlocked.CompareExchange(ref _busy, 1, 0) != 0) return false;
        try { return await command().ConfigureAwait(false); }
        finally { Volatile.Write(ref _busy, 0); }
    }
}
