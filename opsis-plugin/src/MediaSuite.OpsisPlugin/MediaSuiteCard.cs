using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

namespace MediaSuite.OpsisPlugin;

/// <summary>Card control: name, tagline, install state and a launch button. Used for the Opsis page and the widget.</summary>
public sealed partial class MediaSuiteCard : UserControl
{
    private readonly Label _title = new() { AutoSize = true, Font = new Font("Segoe UI", 14f, FontStyle.Bold) };
    private readonly Label _tagline = new() { AutoSize = true, MaximumSize = new Size(520, 0) };
    private readonly Label _status = new() { AutoSize = true, MaximumSize = new Size(520, 0) };
    private readonly Button _launch = new() { AutoSize = true, Padding = new Padding(10, 4, 10, 4), FlatStyle = FlatStyle.Flat };
    private readonly FlowLayoutPanel _flow = new() { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, WrapContents = false, Padding = new Padding(16) };

    private readonly Func<string?> _locate;
    private readonly Func<bool> _tryLaunch;
    private readonly Func<bool> _active;
    private readonly SessionCommandGate _commands;

    public MediaSuiteCard() : this(() => MediaSuiteLocator.Find(), () => LaunchInstalled(true)) { }

    internal MediaSuiteCard(Func<string?> locate, Func<bool> tryLaunch, Func<bool>? active = null, SessionCommandGate? commands = null)
    {
        _locate = locate;
        _tryLaunch = tryLaunch;
        _active = active ?? (() => true);
        _commands = commands ?? new SessionCommandGate();
        _launch.Click += (_, _) =>
        {
            if (_tryLaunch()) return;
            Apply();
            MessageBox.Show(MediaSuitePlugin.IsGreek ? "Δεν ήταν δυνατή η εκκίνηση της εφαρμογής." : "Could not launch the application.",
                "Opsis Media Suite", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        };
        _flow.Controls.AddRange(new Control[] { _title, _tagline, _status, _launch });
        Controls.Add(_flow);
        AttachSession();
        Dock = DockStyle.Fill;
        Apply();
    }

    public void Apply()
    {
        if (IsDisposed) return;
        void Do()
        {
            var el = MediaSuitePlugin.IsGreek;
            if (IsDisposed || Disposing) return;
            var exe = _locate();
            _title.Text = "Opsis Media Suite";
            _tagline.Text = el ? "Βελτιωτής ήχου, μετατροπέας και κωδικοποιητής βίντεο" : "Audio enhancer, converter and video encoder";
            _status.Text = exe != null ? (el ? "Εγκατεστημένο" : "Installed") : (el ? "Δεν βρέθηκε εγκατεστημένο — εγκαταστήστε το από το gs-applabs/OpsisMediaSuite" : "Not installed — get it from gs-applabs/OpsisMediaSuite");
            _launch.Text = el ? "Εκκίνηση" : "Launch";
            _launch.Enabled = exe != null;
            var (bg, fg, muted, accent) = MediaSuitePlugin.Colors;
            BackColor = bg; _flow.BackColor = bg;
            _title.ForeColor = fg; _tagline.ForeColor = muted; _status.ForeColor = muted;
            _track.ForeColor = fg;
            foreach (Button button in _transport.Controls) { button.BackColor = bg; button.ForeColor = fg; button.FlatStyle = FlatStyle.Flat; button.FlatAppearance.BorderColor = accent; }
            SyncPolling();
            _launch.BackColor = accent; _launch.ForeColor = Color.White; _launch.FlatAppearance.BorderColor = accent;
        }
        if (InvokeRequired) { if (IsHandleCreated) BeginInvoke((Action)Do); } else Do();
    }

    /// <summary>Starts the installed app (existence re-checked at click time). Never starts anything that is not the located Media Suite exe.</summary>
    internal static bool LaunchInstalled(bool report = false)
    {
        var exe = MediaSuiteLocator.Find();
        if (exe == null) return false;
        return StartResolved(exe);
    }

    // Revalidate at process launch, even when called outside the normal locator.
    internal static bool StartResolved(string exe)
    {
        if (!MediaSuiteLocator.IsTrustedLocation(exe) || !File.Exists(exe)) return false;
        try { using var process = Process.Start(new ProcessStartInfo(exe) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(exe)! }); return process != null; }
        catch { return false; }
    }
}
