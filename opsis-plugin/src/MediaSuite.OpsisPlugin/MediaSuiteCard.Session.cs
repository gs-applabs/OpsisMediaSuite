using Windows.Media.Control;
using Manager = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;
using Session = Windows.Media.Control.GlobalSystemMediaTransportControlsSession;
using State = Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus;

namespace MediaSuite.OpsisPlugin;

public sealed partial class MediaSuiteCard
{
    private readonly System.Windows.Forms.Timer _poll = new() { Interval = 2000 };
    private readonly FlowLayoutPanel _transport = new() { AutoSize = true, Visible = false };
    private readonly Label _track = new() { AutoSize = true, Visible = false, UseMnemonic = false };
    private readonly Button _previous = new() { Text = "⏮", Width = 48, Height = 34 };
    private readonly Button _toggle = new() { Width = 48, Height = 34 };
    private readonly Button _next = new() { Text = "⏭", Width = 48, Height = 34 };
    private Manager? _manager;
    private Session? _shown;
    private bool _busy;
    private int _generation;

    private void AttachSession()
    {
        _flow.AutoScroll = true;
        _transport.Controls.AddRange(new Control[] { _previous, _toggle, _next });
        _flow.Controls.AddRange(new Control[] { _track, _transport });
        _poll.Tick += (_, _) => RefreshSession();
        _previous.Click += (_, _) => RefreshSession(_previous);
        _toggle.Click += (_, _) => RefreshSession(_toggle);
        _next.Click += (_, _) => RefreshSession(_next);
        VisibleChanged += (_, _) => SyncPolling();
        HandleCreated += (_, _) => SyncPolling();
        HandleDestroyed += (_, _) => { if (!Disposing && !IsDisposed) ClearSession(); };
        Resize += (_, _) => _track.MaximumSize = new Size(Math.Max(100, ClientSize.Width - 56), 0);
    }

    private void ClearSession()
    {
        _generation++;
        _poll.Stop();
        _manager = null;
        _shown = null;
        _track.Text = "";
        _track.Visible = _transport.Visible = false;
    }

    private void SyncPolling()
    {
        if (Disposing || IsDisposed) return;
        if (!_active() || !Visible || !IsHandleCreated || !_launch.Enabled)
        {
            ClearSession();
            return;
        }
        // Theme/language updates must not discard an admitted live session.
        // An actual visibility/host stop transition still invalidates it.
        if (!_poll.Enabled) _poll.Start();
        RefreshSession();
    }

    private async void RefreshSession(Button? action = null)
    {
        if (!_active() || _busy || !_poll.Enabled) return;
        int generation = _generation;
        _busy = true;
        try
        {
            var manager = _manager ?? await Manager.RequestAsync().AsTask().WaitAsync(TimeSpan.FromSeconds(4));
            if (generation != _generation || !_active()) return;
            _manager = manager;
            var session = SuiteSession.Find(manager);
            if (session == null) { HideTrack(); return; }
            var info = session.GetPlaybackInfo();
            if (action != null && ReferenceEquals(session, _shown))
            {
                var controls = info.Controls;
                Func<Task<bool>>? command = action == _previous && controls.IsPreviousEnabled ? () => session.TrySkipPreviousAsync().AsTask()
                    : action == _next && controls.IsNextEnabled ? () => session.TrySkipNextAsync().AsTask()
                    : action == _toggle && controls.IsPlayPauseToggleEnabled ? () => session.TryTogglePlayPauseAsync().AsTask() : null;
                if (command != null)
                {
                    // Do not enqueue or replay a rejected click; state below is
                    // always read back from the same exact system session.
                    await _commands.ExecuteAsync(command).WaitAsync(TimeSpan.FromSeconds(3));
                }
                if (generation != _generation || !_active()) return;
            }
            var media = await session.TryGetMediaPropertiesAsync().AsTask().WaitAsync(TimeSpan.FromSeconds(3));
            if (generation != _generation || !_active()) return;
            if (!ReferenceEquals(session, SuiteSession.Find(manager))) { HideTrack(); return; }
            info = session.GetPlaybackInfo();
            if (info.PlaybackStatus is State.Closed or State.Stopped) { HideTrack(); return; }
            _shown = session;
            bool playing = info.PlaybackStatus == State.Playing;
            bool el = MediaSuitePlugin.IsGreek;
            var title = (media.Title ?? "").Replace('\n', ' ').Replace('\r', ' ').Trim();
            _track.Text = title.Length > 160 ? title[..160] + "…" : title;
            _toggle.Text = playing ? "Ⅱ" : "▶";
            _toggle.AccessibleName = playing ? (el ? "Παύση" : "Pause") : (el ? "Αναπαραγωγή" : "Play");
            _previous.AccessibleName = el ? "Προηγούμενο" : "Previous";
            _next.AccessibleName = el ? "Επόμενο" : "Next";
            _previous.Enabled = info.Controls.IsPreviousEnabled;
            _toggle.Enabled = info.Controls.IsPlayPauseToggleEnabled;
            _next.Enabled = info.Controls.IsNextEnabled;
            _track.Visible = title.Length > 0;
            _transport.Visible = true;
        }
        catch (Exception)
        {
            // Access denied, disconnected session or timeout. Launch remains available.
            if (generation == _generation) { _manager = null; HideTrack(); }
        }
        finally { _busy = false; }
    }

    private void HideTrack()
    {
        _shown = null;
        _track.Text = "";
        _transport.Visible = _track.Visible = false;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _generation++; _poll.Dispose(); _manager = null; _shown = null; }
        base.Dispose(disposing);
    }
}
