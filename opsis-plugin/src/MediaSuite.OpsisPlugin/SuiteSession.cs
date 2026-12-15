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
