using Xunit;

namespace MediaSuite.OpsisPlugin.Tests;

public class SessionTests
{
    private const string Suite = "com.example.waveframe";
    [Fact]
    public void ResumeCannotReviveStoppedWidget()
    {
        var plugin = new MediaSuitePlugin(() => null, _ => false);
        plugin.Start();
        plugin.Pause();
        Assert.False(plugin.PlaybackEnabled);
        plugin.Resume();
        Assert.True(plugin.PlaybackEnabled);
        plugin.Stop();
        plugin.Resume();
        Assert.False(plugin.PlaybackEnabled);
        plugin.Start();
        Assert.True(plugin.PlaybackEnabled);
    }
    [Fact]
    public async Task SharedHostCardsCannotSendOverlappingCommands()
    {
        var gate = new SessionCommandGate();
        var pending = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var first = gate.ExecuteAsync(() => pending.Task);
        int duplicate = 0;
        Assert.False(await gate.ExecuteAsync(() => { duplicate++; return Task.FromResult(true); }));
        Assert.Equal(0, duplicate);
        pending.SetResult(true);
        Assert.True(await first);
        Assert.True(await gate.ExecuteAsync(() => Task.FromResult(true)));
    }

    [Fact]
    public async Task HostCommandGateReleasesAfterErrorButDoesNotQueueRejectedCommand()
    {
        var gate = new SessionCommandGate();
        await Assert.ThrowsAsync<InvalidOperationException>(() => gate.ExecuteAsync(() => Task.FromException<bool>(new InvalidOperationException())));
        Assert.False(await gate.ExecuteAsync(() => Task.FromResult(false)));
        Assert.True(await gate.ExecuteAsync(() => Task.FromResult(true)));
    }

    [Fact]
    public void NoSession() => Assert.Null(SuiteSession.Unique(Array.Empty<string>(), s => s));
    [Fact]
    public void NeverUseOtherPlayer() => Assert.Null(SuiteSession.Unique(
        new[] { "other", Suite + ".dev", "gs-applabs.opsis-media-suite.dev" }, s => s));
    [Fact]
    public void Ambiguous() => Assert.Null(SuiteSession.Unique(new[] { Suite, "other", Suite }, s => s));
    [Fact]
    public void ExactOwnerOnly() => Assert.Equal(Suite, SuiteSession.Unique(new[] { "other", Suite }, s => s));
}
